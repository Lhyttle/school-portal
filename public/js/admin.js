firebase.initializeApp(firebaseConfig);
// Second connection, so adding a student does not sign the admin out
const creator = firebase.initializeApp(firebaseConfig, 'creator').auth();
const db = firebase.firestore();
const $ = id => document.getElementById(id);
const { FieldPath, FieldValue } = firebase.firestore;
let students = {}, noticesCache = [];
const say = text => $('msg').textContent = text;
const classRef = () => {
  const name = $('className').value.trim().toLowerCase();
  if (!name) throw new Error('Type the class first.');
  return db.collection('classes').doc(name);
};
const remove = (ref, ...path) => ref.update(new FieldPath(...path), FieldValue.delete());

// Draws a table with one button per row
function list(target, head, rows, label, action, del) {
  target.textContent = rows.length ? '' : 'Nothing here yet.';
  if (!rows.length) return;
  const table = document.createElement('table');
  const top = table.insertRow();
  [...head, ...(label ? [''] : [])].forEach(h => top.append(Object.assign(document.createElement('th'), { textContent: h })));
  rows.forEach(({ cells, key }) => {
    const tr = table.insertRow();
    cells.forEach(v => { const td = tr.insertCell(); if (v instanceof Node) td.append(v); else td.textContent = v ?? ''; });
    if (!label) return;
    const b = Object.assign(document.createElement('button'), { textContent: label, type: 'button', className: label === 'Edit' ? 'btn-edit' : 'btn-del' });
    b.onclick = () => run(async () => {
      if (label === 'Remove' && b.textContent === 'Remove') return b.textContent = 'Click again to remove';
      await action(key);
    });
    const cell = tr.insertCell();
    cell.append(b);
    if (del) {
      const d = Object.assign(document.createElement('button'), { textContent: 'Delete', type: 'button', className: 'btn-del' });
      d.onclick = () => run(async () => {
        if (d.textContent === 'Delete') return d.textContent = 'Click again to delete';
        await del(key);
      });
      cell.append(' ', d);
    }
  });
  const box = Object.assign(document.createElement('div'), { className: 'scroll' });
  box.append(table);
  target.append(box);
}
async function run(task) {
  try { await task(); } catch (error) {
    say(error.code === 'auth/email-already-in-use'
      ? 'That ID still has a login in Firebase. Open Authentication > Users, delete that login, then save again.'
      : 'Problem: ' + (error.code || error.message));
  }
}

async function loadStudents() {
  students = {};
  (await db.collection('students').get()).forEach(d => students[d.id] = d.data());
  const select = $('resultForm').elements.student;
  const chosen = select.value;
  select.textContent = '';
  Object.entries(students).forEach(([id, s]) => select.add(new Option(`${s.name} (${id.toUpperCase()})`, id)));
  if (students[chosen]) select.value = chosen;
  const payer = $('paymentForm').elements.student;
  const current = payer.value;
  payer.innerHTML = select.innerHTML;
  if (students[current]) payer.value = current;
  showPayments();
  $('classList').textContent = '';
  new Set(Object.values(students).map(s => s.className)).forEach(n => $('classList').append(new Option(n)));
  const thumb = s => s.photo ? Object.assign(document.createElement('img'), { src: s.photo, className: 'thumb', alt: '' })
    : Object.assign(document.createElement('span'), { className: 'thumb', textContent: (s.name || '?')[0] });
  const classes = [...new Set(Object.values(students).map(s => s.className))].sort();
  const keep = $('classFilter').value;
  $('classFilter').replaceChildren(new Option('All classes', ''), ...classes.map(c => new Option(c)));
  $('classFilter').value = classes.includes(keep) ? keep : '';
  list($('studentList'), ['Photo', 'ID', 'Name', 'Class'],
    Object.entries(students).map(([id, s]) => ({ key: id, cells: [thumb(s), id.toUpperCase(), s.name, s.className] })),
    'Edit', id => {
      const form = $('studentForm');
      form.reset();
      [...form.elements].forEach(f => { if (students[id][f.name] !== undefined) f.value = students[id][f.name]; });
      form.elements.number.value = id;
      form.elements.number.readOnly = true;
      form.scrollIntoView();
    },
    async id => {
      const s = students[id];
      await db.collection('students').doc(id).delete();
      if (s.uid) await db.collection('profiles').doc(s.uid).delete().catch(() => {});
      await loadStudents();
      say(`${s.name} was deleted. Their login still exists. For a clean removal, also delete it under Authentication > Users in Firebase.`);
    });
  showResults();
  filterList();
  feeReport();
  drawDashboard();
  fillAttendanceClasses();
}
function filterList() {
  const q = $('search').value.toLowerCase(), c = $('classFilter').value;
  $('studentList').querySelectorAll('tr').forEach((tr, i) => {
    tr.hidden = i > 0 && !(tr.textContent.toLowerCase().includes(q) && (!c || tr.cells[3].textContent === c));
  });
}
$('search').oninput = $('classFilter').onchange = filterList;
function feeReport() {
  const today = new Date().toLocaleDateString('en-CA');
  let billed = 0, paid = 0, todays = 0;
  const table = document.createElement('table');
  const row = (cells) => { const tr = table.insertRow(); cells.forEach(v => tr.insertCell().textContent = v); };
  row(['Owing: number', 'Name', 'Class', 'Balance (GH₵)']);
  Object.entries(students).forEach(([id, s]) => {
    const total = (s.tuition || 0) + (s.feeding || 0) + (s.ict || 0);
    billed += total; paid += s.paid || 0;
    Object.values(s.payments || {}).forEach(p => { if (p.date === today) todays += p.amount; });
    if (total > (s.paid || 0)) row([id.toUpperCase(), s.name, s.className, (total - (s.paid || 0)).toFixed(2)]);
  });
  const summary = document.createElement('p');
  summary.textContent = `Billed: GH₵ ${billed.toFixed(2)} | Collected: GH₵ ${paid.toFixed(2)} | Payments dated today: GH₵ ${todays.toFixed(2)}`;
  $('feeReport').replaceChildren(summary, table);
}
function showPayments() {
  const id = $('paymentForm').elements.student.value;
  const rows = Object.entries(students[id]?.payments || {}).sort().map(([no, p]) =>
    ({ key: [no, p.amount], cells: [no, p.date, 'GH₵ ' + p.amount, p.method] }));
  list($('paymentList'), ['Receipt', 'Date', 'Amount', 'Paid by'], rows, 'Remove', async ([no, amount]) => {
    await db.collection('students').doc(id).update('paid', FieldValue.increment(-amount),
      new FieldPath('payments', no), FieldValue.delete());
    await loadStudents();
    say('Payment removed');
  });
}
function showResults() {
  const id = $('resultForm').elements.student.value;
  const rows = Object.entries(students[id]?.results || {}).flatMap(([t, subs]) =>
    Object.entries(subs).map(([n, v]) => ({ key: [t, n], cells: [t, n, v] })));
  list($('resultList'), ['Assessment', 'Subject', 'Score'], rows, 'Remove', async ([t, n]) => {
    await remove(db.collection('students').doc(id), 'results', t, n);
    await loadStudents();
    say('Result removed');
  });
}
async function showClass() {
  const c = $('className').value.trim() ? (await classRef().get()).data() || {} : {};
  const table = (target, head, data, field, cells) => list($(target), head,
    Object.entries(data || {}).sort().map(([k, v]) => ({ key: k, cells: cells(k, v) })), 'Remove',
    async k => { await remove(classRef(), field, k); await showClass(); say('Removed'); });
  table('subjectList', ['Subject', 'Teacher'], c.subjects, 'subjects', (k, v) => [k, v]);
  table('lessonList', ['Day and time', 'Subject'], c.timetable, 'timetable', (k, v) => [k, v]);
}
async function showNotices() {
  const all = await db.collection('notices').orderBy('date', 'desc').get();
  noticesCache = all.docs.map(d => d.data());
  drawDashboard();
  list($('noticeList'), ['Date', 'Title'], all.docs.map(d => ({ key: d.id, cells: [d.data().date, d.data().title] })),
    'Remove', async id => { await db.collection('notices').doc(id).delete(); await showNotices(); say('Removed'); });
}

function onSave(id, save) {
  $(id).addEventListener('submit', e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    Object.keys(data).forEach(k => data[k] = data[k].trim());
    say('Saving...');
    run(() => save(data, e.target));
  });
}
// Crops to passport shape and shrinks so it fits in the database
async function shrink(file) {
  const img = await createImageBitmap(file);
  const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 400 });
  const scale = Math.max(300 / img.width, 400 / img.height);
  const w = img.width * scale, h = img.height * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 300, 400);
  ctx.drawImage(img, (300 - w) / 2, (400 - h) / 2, w, h);
  return canvas.toDataURL('image/jpeg', 0.8);
}
onSave('studentForm', async ({ number, password, ...record }, form) => {
  const id = number.toLowerCase();
  ['tuition', 'feeding', 'ict'].forEach(f => record[f] = Number(record[f]));
  const file = $('photo').files[0];
  if (file) record.photo = await shrink(file);
  if (!form.elements.number.readOnly) {
    if (id === 'admin' || id.startsWith('tch') || students[id]) return say('That number is taken. Use Edit instead.');
    if (password.length < 6) return say('Enter a password of at least 6 characters.');
    await creator.setPersistence(firebase.auth.Auth.Persistence.NONE);
    record.uid = (await creator.createUserWithEmailAndPassword(id + '@shepherds.example', password)).user.uid;
    await creator.signOut();
  }
  await db.collection('students').doc(id).set(record, { merge: true });
  form.reset();
  await loadStudents();
  say('Student saved');
});
$('studentForm').addEventListener('reset', () => $('studentForm').elements.number.readOnly = false);
onSave('resultForm', async d => {
  if (!d.student) return say('Add a student first.');
  await db.collection('students').doc(d.student).set(
    { results: { [d.term]: { [d.subject]: Number(d.score) } } }, { merge: true });
  await loadStudents();
  say('Result saved');
});
let paying = false;
onSave('paymentForm', async (d, form) => {
  if (paying) return;
  if (!d.student) return say('Add a student first.');
  paying = true;
  try {
    const no = 'R' + Date.now();
    const amount = Number(d.amount);
    await db.collection('students').doc(d.student).update('paid', FieldValue.increment(amount),
      new FieldPath('payments', no), { date: d.date, amount, method: d.method });
    form.elements.amount.value = '';
    await loadStudents();
    say('Payment saved. Receipt ' + no);
  } finally { paying = false; }
});
$('paymentForm').elements.student.onchange = showPayments;
let teachers = {};
async function loadTeachers() {
  teachers = {};
  (await db.collection('teachers').get()).forEach(d => teachers[d.id] = d.data());
  list($('teacherList'), ['ID', 'Name', 'Classes'],
    Object.entries(teachers).map(([id, t]) => ({ key: id, cells: [id.toUpperCase(), t.name, (t.classes || []).join(', ')] })),
    'Edit', id => {
      const form = $('teacherForm');
      form.reset();
      form.elements.number.value = id;
      form.elements.number.readOnly = true;
      form.elements.name.value = teachers[id].name || '';
      form.elements.classes.value = (teachers[id].classes || []).join(', ');
      form.scrollIntoView();
    },
    async id => {
      const t = teachers[id];
      await db.collection('teachers').doc(id).delete();
      if (t.uid) await db.collection('profiles').doc(t.uid).delete().catch(() => {});
      await loadTeachers();
      say(`${t.name} was deleted. Their login still exists. For a clean removal, also delete it under Authentication > Users in Firebase.`);
    });
  drawDashboard();
}
$('teacherForm').addEventListener('reset', () => $('teacherForm').elements.number.readOnly = false);
onSave('teacherForm', async ({ number, password, name, classes }, form) => {
  const id = number.toLowerCase();
  const ref = db.collection('teachers').doc(id);
  const record = { name, classes: classes.split(',').map(c => c.trim()).filter(Boolean) };
  if (!(await ref.get()).exists) {
    if (password.length < 8) return say('Enter a password of at least 8 characters.');
    await creator.setPersistence(firebase.auth.Auth.Persistence.NONE);
    record.uid = (await creator.createUserWithEmailAndPassword(id + '@shepherds.example', password)).user.uid;
    await creator.signOut();
  }
  await ref.set(record, { merge: true });
  form.reset();
  await loadTeachers();
  say('Teacher saved');
});
onSave('subjectForm', async (d, form) => {
  await classRef().set({ subjects: { [d.subject]: d.teacher } }, { merge: true });
  form.reset(); await showClass(); say('Subject saved');
});
onSave('lessonForm', async (d, form) => {
  await classRef().set({ timetable: { [d.day + ' ' + d.time]: d.subject } }, { merge: true });
  form.reset(); await showClass(); say('Lesson saved');
});
onSave('noticeForm', async (d, form) => {
  await db.collection('notices').add(d);
  form.reset(); await showNotices(); say('Notice posted');
});

$('resultForm').elements.student.onchange = showResults;
$('className').onchange = () => run(showClass);
function goTab(name) {
  document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('active', x.dataset.tab === name));
  document.querySelectorAll('.content section').forEach(x => x.hidden = x.id !== name);
  $('side').classList.remove('open');
  say('');
}
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => goTab(b.dataset.tab));
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => goTab(b.dataset.go));
$('logout').onclick = async e => {
  e.preventDefault();
  await firebase.auth().signOut();
  location.href = 'index.html';
};
firebase.auth().onAuthStateChanged(user => {
  if (!user || !['admin@shepherds.example', 'effuatejulius100@gmail.com'].includes(user.email)) return location.replace('index.html');
  run(async () => { await loadStudents(); await loadTeachers(); await showClass(); await showNotices(); });
});

// ---- Dashboard ----
function drawDashboard() {
  const list = Object.values(students), count = typeof teachers === 'object' ? Object.keys(teachers).length : 0;
  const perClass = {};
  list.forEach(s => perClass[s.className] = (perClass[s.className] || 0) + 1);
  const marks = list.flatMap(s => Object.values(s.attendance || {}));
  const here = marks.filter(m => m === 'Present' || m === 'Late').length;
  $('sStudents').textContent = list.length;
  $('sTeachers').textContent = count;
  $('sClasses').textContent = Object.keys(perClass).length;
  $('sAttendance').textContent = marks.length ? Math.round(here / marks.length * 100) + '%' : '-';
  const top = Math.max(1, ...Object.values(perClass));
  $('classBars').replaceChildren(...(Object.keys(perClass).length ? Object.entries(perClass).sort().map(([name, n]) => {
    const row = document.createElement('div'); row.className = 'barrow';
    const label = Object.assign(document.createElement('span'), { textContent: name });
    const bar = document.createElement('div'); bar.className = 'bar';
    const fill = document.createElement('i'); fill.style.width = (n / top * 100) + '%'; bar.append(fill);
    row.append(label, bar, Object.assign(document.createElement('b'), { textContent: n }));
    return row;
  }) : [Object.assign(document.createElement('p'), { className: 'meta', textContent: 'Add students to see this chart.' })]));
  const items = [];
  list.forEach(s => Object.values(s.payments || {}).forEach(p => items.push({ at: p.date, text: `Fee payment of GH₵ ${p.amount} received from ${s.name}` })));
  noticesCache.forEach(n => items.push({ at: n.date, text: 'Notice posted: ' + n.title }));
  items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  $('activity').replaceChildren(...(items.length ? items.slice(0, 6).map(i => {
    const row = document.createElement('div'); row.className = 'act';
    row.append(Object.assign(document.createElement('span'), { textContent: i.text }), Object.assign(document.createElement('span'), { className: 'meta', textContent: i.at }));
    return row;
  }) : [Object.assign(document.createElement('p'), { className: 'meta', textContent: 'No activity yet.' })]));
}

// ---- Attendance view ----
function fillAttendanceClasses() {
  const keep = $('attClass').value, classes = [...new Set(Object.values(students).map(s => s.className))].sort();
  $('attClass').replaceChildren(...classes.map(c => new Option(c)));
  if (classes.includes(keep)) $('attClass').value = keep;
  if (!$('attDate').value) $('attDate').value = new Date().toLocaleDateString('en-CA');
  drawAttendance();
}
function drawAttendance() {
  const cls = $('attClass').value, date = $('attDate').value;
  const rows = Object.entries(students).filter(([, s]) => s.className === cls).map(([id, s]) => ({ key: id, cells: [id.toUpperCase(), s.name, (s.attendance || {})[date] || 'Not marked'] }));
  const n = word => rows.filter(r => r.cells[2] === word).length;
  $('attSummary').textContent = rows.length ? `Present: ${n('Present')}. Late: ${n('Late')}. Absent: ${n('Absent')}. Not marked: ${n('Not marked')}.` : '';
  list($('attList'), ['ID', 'Name', 'Status'], rows, null);
}
$('attClass').onchange = $('attDate').onchange = drawAttendance;
