firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(), db = firebase.firestore();
const msg = document.getElementById('msg');
const ADMINS = ['admin@shepherds.example', 'effuatejulius100@gmail.com'];
const FAKE = '@shepherds.example';

// Works out which page a signed-in person belongs on
async function homePage(user) {
  if (ADMINS.includes(user.email)) return 'admin.html';
  if (user.email.endsWith(FAKE)) return user.email.startsWith('tch') ? 'teacher.html' : 'dashboard.html';
  const profile = await db.collection('profiles').doc(user.uid).get();
  return profile.exists && profile.data().role === 'teacher' ? 'teacher.html' : 'dashboard.html';
}

document.getElementById('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const id = document.getElementById('studentId').value.trim().toLowerCase();
  const email = id.includes('@') ? id : id + FAKE;
  msg.textContent = 'Signing in...';
  try {
    await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
    const result = await auth.signInWithEmailAndPassword(email, document.getElementById('password').value);
    location.href = await homePage(result.user);
  } catch (error) {
    const messages = {
      'auth/user-not-found': 'User not found. Check your ID.',
      'auth/wrong-password': 'Incorrect password.',
      'auth/invalid-credential': 'Incorrect ID or password.',
      'auth/invalid-email': 'User not found. Check your ID.',
      'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
      'auth/network-request-failed': 'No internet connection.'
    };
    msg.textContent = messages[error.code] || 'Sign-in failed. Please try again.';
  }
});

// Forgot password: the person types the email they linked to their account
document.getElementById('forgot').addEventListener('click', async e => {
  e.preventDefault();
  const email = document.getElementById('studentId').value.trim().toLowerCase();
  if (!email.includes('@') || email.endsWith(FAKE)) {
    return msg.textContent = 'Type the email address you linked to your account in the first box, then click this link again. If you have not linked an email yet, please ask the school office.';
  }
  try {
    await auth.sendPasswordResetEmail(email);
    msg.textContent = 'If that email is linked to an account, a reset link has been sent. Please check your inbox and your spam folder.';
  } catch (error) {
    msg.textContent = error.code === 'auth/network-request-failed' ? 'No internet connection.' : 'Could not send the email. Please check the address and try again.';
  }
});
