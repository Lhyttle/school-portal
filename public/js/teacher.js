firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const $ = id => document.getElementById(id);
const say = text => $('msg').textContent = text;
let pupils = [];

function drawRoll() {
  $('roll').textContent = pupils.length ? '' : 'No students in this class yet.';
  pupils.forEach(p => {
    const label = document.createElement('label');
    const select = document.createElement('select');
    select.dataset.id = p.id;
    ['Present', 'Absent', 'Late'].forEach(v => select.add(new Option(v)));
    select.value = p.data().attendance?.[$('date').value] || 'Present';
    label.append(p.data().name, select);
    $('roll').append(label);
  });
}
async function load(classes) {
  const all = (await db.collection('students').where('className', 'in', classes).get()).docs;
  pupils = all.filter(p => p.data().className === $('classPick').value);
  $('student').textContent = '';
  pupils.forEach(p => $('student').add(new Option(p.data().name, p.id)));
  drawRoll();
}
let teacherClasses, teacherId;
$('classPick').onchange = () => load(teacherClasses);
async function save(task, done) {
  say('Saving...');
  try { await task(); await load(teacherClasses); say(done); }
  catch (error) { say('Could not save: ' + (error.code || error.message)); }
}
$('date').value = new Date().toLocaleDateString('en-CA');
$('date').onchange = drawRoll;
$('attendForm').onsubmit = e => {
  e.preventDefault();
  save(() => {
    const batch = db.batch();
    $('roll').querySelectorAll('select').forEach(s => batch.set(db.collection('students').doc(s.dataset.id),
      { attendance: { [$('date').value]: s.value } }, { merge: true }));
    return batch.commit();
  }, 'Attendance saved');
};
$('scoreForm').onsubmit = e => {
  e.preventDefault();
  save(() => db.collection('students').doc($('student').value).set(
    { results: { [$('term').value.trim()]: { [$('subject').value.trim()]: Number($('score').value) } } },
    { merge: true }), 'Score saved');
};
$('logout').onclick = async e => {
  e.preventDefault();
  await firebase.auth().signOut();
  location.href = 'index.html';
};
firebase.auth().onAuthStateChanged(async user => {
  if (!user) return location.replace('index.html');
  try {
    teacherId = user.email.endsWith('@shepherds.example') ? user.email.split('@')[0] : ((await db.collection('profiles').doc(user.uid).get()).data() || {}).id;
    const me = teacherId ? (await db.collection('teachers').doc(teacherId).get()).data() : null;
    if (!me) return say('No teacher record for this account.');
    teacherClasses = me.classes || [];
    $('title').textContent = 'Welcome, ' + me.name;
    if (!teacherClasses.length) return say('No classes assigned. Ask the admin to save your classes.');
    teacherClasses.forEach(c => $('classPick').add(new Option(c)));
    await load(teacherClasses);
  } catch (error) { say('Could not load your class: ' + (error.code || error.message)); }
});
