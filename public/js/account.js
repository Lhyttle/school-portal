firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(), db = firebase.firestore();
const $ = id => document.getElementById(id);
const FAKE = '@shepherds.example', ADMINS = ['admin@shepherds.example', 'effuatejulius100@gmail.com'];
let role, id;

$('logout').onclick = async e => { e.preventDefault(); await auth.signOut(); location.href = 'index.html'; };

auth.onAuthStateChanged(async user => {
  if (!user) return location.replace('index.html');
  if (ADMINS.includes(user.email)) role = 'admin';
  else if (user.email.endsWith(FAKE)) { id = user.email.split('@')[0]; role = id.startsWith('tch') ? 'teacher' : 'student'; }
  else { const p = (await db.collection('profiles').doc(user.uid).get()).data() || {}; role = p.role; id = p.id; }
  $('back').href = role === 'admin' ? 'admin.html' : role === 'teacher' ? 'teacher.html' : 'dashboard.html';
  $('who').textContent = role === 'admin' || !id ? 'Signed in as ' + user.email : 'Signed in as ' + id.toUpperCase();
  const linked = !user.email.endsWith(FAKE);
  $('emailForm').style.display = role === 'admin' || linked ? 'none' : '';
  $('emailDone').style.display = role === 'admin' || !linked ? 'none' : '';
  $('emailDone').textContent = 'Your linked email is ' + user.email + '. Use it to sign in and to reset your password.';
});

$('passwordForm').onsubmit = async e => {
  e.preventDefault();
  const msg = $('passMsg');
  if ($('newPass').value !== $('again').value) return msg.textContent = 'The new passwords do not match.';
  msg.textContent = 'Changing...';
  try {
    const user = auth.currentUser;
    await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, $('oldPass').value));
    await user.updatePassword($('newPass').value);
    e.target.reset();
    msg.textContent = 'Password changed. Use the new one next time you sign in.';
  } catch (error) {
    msg.textContent = ['auth/wrong-password', 'auth/invalid-credential'].includes(error.code)
      ? 'The current password is wrong.' : 'Could not change password: ' + error.code;
  }
};

// Links a real email address to the account, so Forgot password can reach the person
$('emailForm').onsubmit = async e => {
  e.preventDefault();
  const msg = $('emailMsg'), user = auth.currentUser, email = $('newEmail').value.trim().toLowerCase();
  msg.textContent = 'Sending...';
  try {
    await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, $('emailPass').value));
    if (user.email.endsWith(FAKE)) {
      const ref = db.collection('profiles').doc(user.uid);
      if (!(await ref.get()).exists) await ref.set({ role, id: id.toLowerCase() });
    }
    await user.verifyBeforeUpdateEmail(email);
    msg.textContent = 'A confirmation link has been sent to ' + email + '. Open it (check your spam folder too). After you confirm, sign in with that email address.';
  } catch (error) {
    msg.textContent = ['auth/wrong-password', 'auth/invalid-credential'].includes(error.code) ? 'The current password is wrong.'
      : error.code === 'auth/email-already-in-use' ? 'That email is already used by another account.'
      : error.code === 'auth/invalid-email' ? 'That email address is not valid.' : 'Could not send the link: ' + error.code;
  }
};
