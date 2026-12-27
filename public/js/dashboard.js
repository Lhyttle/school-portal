firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const view = document.getElementById('view');
const nav = document.getElementById('nav');
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
// Stops saved text from running as code
const safe = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => 'GH₵ ' + Number(n || 0).toLocaleString();
const table = (head, rows) => rows.length ? `<div class="scroll"><table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>
  ${rows.map(r => `<tr>${r.map(c => `<td>${safe(c)}</td>`).join('')}</tr>`).join('')}</table></div>` : '<p>Nothing added yet.</p>';
let s, c, notices, studentNo;

const owing = () => (s.tuition || 0) + (s.feeding || 0) + (s.ict || 0) - (s.paid || 0);
const pages = {
  home: () => `<h1>Welcome, ${safe(s.name)}</h1><div class="stats">
    <a href="#profile">Class<b>${safe(s.className)}</b></a><a href="#fees">Fees owing<b>${money(owing())}</b></a></div>
    <h2>Notices and activities</h2>${table(['Date', 'Title', 'Details'], notices.map(n => [n.date, n.title, n.details]))}`,
  profile: () => '<h1>My profile</h1>' + photo() + table(['Detail', 'Information'],
    [['Name', s.name], ['Class', s.className], ['Guardian', s.guardian], ['Phone', s.phone]]),
  subjects: () => '<h1>My subjects</h1>' + table(['Subject', 'Teacher'], Object.entries(c.subjects || {})),
  results: () => '<h1>Results</h1>' + (Object.entries(s.results || {}).map(([term, list]) =>
    `<h2>${safe(term)}</h2>${table(['Subject', 'Score', 'Grade'], Object.entries(list).map(([n, v]) => [n, v, grade(v)]))}
     <button data-report="${safe(term)}">Print report card</button>`).join('') || '<p>Nothing added yet.</p>'),
  fees: () => '<h1>Fees</h1>' + table(['Item', 'Amount'], [['Tuition', money(s.tuition)], ['Feeding', money(s.feeding)],
    ['Uniform', money(s.ict)], ['Paid', money(s.paid)], ['Balance', money(owing())]]) + '<h2>Payments and receipts</h2>' +
    (Object.entries(s.payments || {}).sort().map(([no, p]) =>
      `<p>${safe(p.date)}: ${money(p.amount)} <button data-receipt="${safe(no)}">Print receipt</button></p>`).join('')
      || '<p>No receipts yet.</p>'),
  attendance: () => '<h1>Attendance</h1>' + table(['Date', 'Status'], Object.entries(s.attendance || {}).sort().reverse()),
  timetable: () => '<h1>Timetable</h1>' + table(['Day', 'Time', 'Subject'],
    Object.entries(c.timetable || {}).map(([slot, sub]) => [...slot.split(' '), sub])
      .sort((a, b) => days.indexOf(a[0]) - days.indexOf(b[0]) || a[1].localeCompare(b[1])))
};
// Change the grading scale here
const grade = v => v >= 80 ? 'A' : v >= 70 ? 'B' : v >= 60 ? 'C' : v >= 50 ? 'D' : 'F';

const sheet = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print' }));
function printSheet(title, body, signer) {
  sheet.innerHTML = `<div class="sheet-head"><img src="images/logo.jpg" alt=""><h1>THE CENTRAL SHEPHERDS ACADEMY</h1>
    <p>Guided by wisdom, growing in purpose</p><h2>${title}</h2></div>
    ${photo()}<p><b>Name:</b> ${safe(s.name)}<br><b>Class:</b> ${safe(s.className)}<br><b>Student number:</b> ${safe(studentNo)}</p>
    ${body}<p class="sign">${signer}: ______________________</p>`;
  const img = sheet.querySelector('img');
  img.decode ? img.decode().finally(() => window.print()) : window.print();
}
view.addEventListener('click', e => {
  const term = e.target.dataset.report, no = e.target.dataset.receipt;
  if (term) {
    const rows = Object.entries(s.results[term]);
    const average = (rows.reduce((sum, r) => sum + r[1], 0) / rows.length).toFixed(1);
    printSheet('Report card: ' + safe(term), table(['Subject', 'Score', 'Grade'],
      rows.map(([n, v]) => [n, v, grade(v)])) + `<p><b>Average:</b> ${average}</p>`, "Head teacher's signature");
  }
  if (no) {
    const p = s.payments[no];
    printSheet('Fee receipt', table(['Receipt number', 'Date', 'Amount received', 'Paid by'],
      [[no, p.date, money(p.amount), p.method]]), "Bursar's signature");
  }
});
const photo = () => s.photo ? `<img class="passport" src="${safe(s.photo)}" alt="Passport picture">` : '';

function route() {
  const key = pages[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
  view.innerHTML = pages[key]();
  nav.querySelectorAll('a').forEach(a => a.classList.toggle('active', a.hash === '#' + key));
  nav.classList.remove('open');
}
document.getElementById('menuBtn').onclick = () => nav.classList.toggle('open');
document.getElementById('logout').onclick = async e => {
  e.preventDefault();
  await firebase.auth().signOut();
  location.href = 'index.html';
};
firebase.auth().onAuthStateChanged(async user => {
  if (!user) return location.replace('index.html');
  try {
    const sid = user.email.endsWith('@shepherds.example') ? user.email.split('@')[0] : ((await db.collection('profiles').doc(user.uid).get()).data() || {}).id;
    if (!sid) return view.textContent = 'No student record is linked to this account.';
    const record = await db.collection('students').doc(sid).get();
    if (!record.exists) return view.textContent = 'No student record for this account.';
    s = record.data();
    studentNo = record.id.toUpperCase();
    c = (await db.collection('classes').doc(s.className.trim().toLowerCase()).get()).data() || {};
    notices = (await db.collection('notices').orderBy('date', 'desc').get()).docs.map(d => d.data());
    window.onhashchange = route;
    route();
  } catch (error) {
    view.textContent = 'Could not load your record: ' + (error.code || error.message);
  }
});
