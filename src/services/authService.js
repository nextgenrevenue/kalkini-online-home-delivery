import { auth, db, googleProvider } from '../config/firebase.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  verifyBeforeUpdateEmail,
  updatePassword,
  linkWithCredential,
  EmailAuthProvider,
  reauthenticateWithCredential
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';

const USERS_COL = 'users';

export function normalizePhone(phone = '') {
  return String(phone).replace(/[^0-9+]/g, '').trim();
}

export function observeAuthAndProfile(onChange) {
  let profileUnsub = null;

  const authUnsub = onAuthStateChanged(auth, async (user) => {
    if (profileUnsub) {
      profileUnsub();
      profileUnsub = null;
    }

    if (!user) {
      onChange(null, null);
      return;
    }

    const userRef = doc(db, USERS_COL, user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        name: user.displayName || '',
        email: (user.email || '').toLowerCase(),
        phone: user.phoneNumber || '',
        address: '',
        role: 'user',
        provider: user.providerData?.[0]?.providerId || 'password',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });
    }

    profileUnsub = onSnapshot(userRef, (docSnap) => {
      onChange(user, docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } : null);
    });
  });

  return () => {
    authUnsub();
    if (profileUnsub) profileUnsub();
  };
}

export async function signUpWithEmail({ name, email, password, phone, address, role = 'user' }) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const cleanPhone = normalizePhone(phone);
  await setDoc(doc(db, USERS_COL, cred.user.uid), {
    uid: cred.user.uid,
    name: String(name || '').trim(),
    email: String(email || '').trim().toLowerCase(),
    phone: cleanPhone,
    address: String(address || '').trim(),
    role: role === 'admin' ? 'admin' : 'user',
    provider: 'password',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return cred.user;
}

export async function signInWithEmail(email, password) {
  const cred = await signInWithEmailAndPassword(auth, String(email || '').trim(), password);
  return cred.user;
}

export async function handleAuthFormSubmit({ mode, values = {} }) {
  if (mode === 'signup') {
    return signUpWithEmail({
      name: values.name || '',
      email: values.email || '',
      password: values.password || '',
      phone: values.phone || '',
      address: values.address || '',
      role: 'user'
    });
  }
  return signInWithEmail(values.email || '', values.password || '');
}

export async function signInWithGoogle({ phone = '', address = '', name = '' } = {}) {
  const res = await signInWithPopup(auth, googleProvider);
  const u = res.user;
  const userRef = doc(db, USERS_COL, u.uid);
  const snap = await getDoc(userRef);
  const existing = snap.exists() ? snap.data() : {};

  await setDoc(userRef, {
    uid: u.uid,
    name: String(name || '').trim() || existing.name || u.displayName || '',
    email: (u.email || existing.email || '').toLowerCase(),
    phone: normalizePhone(phone) || existing.phone || '',
    address: String(address || '').trim() || existing.address || '',
    role: existing.role || 'user',
    provider: 'google.com',
    createdAt: existing.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp()
  }, { merge: true });

  return u;
}

export async function updateUserProfile(uid, patch) {
  const payload = {
    ...patch,
    updatedAt: serverTimestamp()
  };
  if (typeof payload.phone === 'string') {
    payload.phone = normalizePhone(payload.phone);
  }
  await updateDoc(doc(db, USERS_COL, uid), payload);
}

async function reauthIfNeeded(user, currentPassword = '') {
  const hasPasswordProvider = user.providerData?.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    throw new Error('এই অ্যাকাউন্টে ইমেইল-পাসওয়ার্ড সেট করা নেই (শুধু Google লগইন সক্রিয়)।');
  }
  if (currentPassword) {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
  }
}

export async function changeUserEmail(newEmail, currentPassword = '') {
  const user = auth.currentUser;
  if (!user) throw new Error('লগইন করা ইউজার পাওয়া যায়নি।');

  const cleanEmail = String(newEmail || '').trim().toLowerCase();
  if (!cleanEmail) throw new Error('নতুন ইমেইল দিন।');

  if (cleanEmail === (user.email || '').toLowerCase()) {
    await updateDoc(doc(db, USERS_COL, user.uid), {
      email: cleanEmail,
      updatedAt: serverTimestamp()
    });
    return { verificationSent: false };
  }

  try {
    await verifyBeforeUpdateEmail(user, cleanEmail);
  } catch (err) {
    if (err.code === 'auth/requires-recent-login') {
      if (!currentPassword) {
        throw new Error('ইমেইল বদলাতে বর্তমান পাসওয়ার্ড দিন।');
      }
      await reauthIfNeeded(user, currentPassword);
      await verifyBeforeUpdateEmail(user, cleanEmail);
    } else {
      throw err;
    }
  }

  await updateDoc(doc(db, USERS_COL, user.uid), {
    pendingEmail: cleanEmail,
    updatedAt: serverTimestamp()
  });

  return { verificationSent: true };
}

export async function changeUserPassword(newPassword, currentPassword = '') {
  const user = auth.currentUser;
  if (!user) throw new Error('লগইন করা ইউজার পাওয়া যায়নি।');

  if (!newPassword || newPassword.length < 6) {
    throw new Error('নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
  }

  const email = user.email;
  if (!email) {
    throw new Error('অ্যাকাউন্টে কোনো ইমেইল অ্যাড্রেস নেই, তাই পাসওয়ার্ড সেট করা যাচ্ছে না।');
  }

  const hasPasswordProvider = user.providerData?.some((p) => p.providerId === 'password');

  if (!hasPasswordProvider) {
    const credential = EmailAuthProvider.credential(email, newPassword);
    await linkWithCredential(user, credential);
    await updateDoc(doc(db, USERS_COL, user.uid), {
      provider: 'password_and_google',
      hasPassword: true,
      updatedAt: serverTimestamp()
    });
    return { mode: 'linked' };
  }

  try {
    await updatePassword(user, newPassword);
  } catch (err) {
    if (err.code === 'auth/requires-recent-login') {
      if (!currentPassword) {
        throw new Error('পাসওয়ার্ড বদলাতে বর্তমান পাসওয়ার্ড দিন।');
      }
      const cred = EmailAuthProvider.credential(email, currentPassword);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPassword);
    } else {
      throw err;
    }
  }

  await updateDoc(doc(db, USERS_COL, user.uid), {
    hasPassword: true,
    updatedAt: serverTimestamp()
  });

  return { mode: 'updated' };
}

export async function findUserByPhone(phone) {
  const clean = normalizePhone(phone);
  if (!clean) return null;

  const q = query(collection(db, USERS_COL), where('phone', '==', clean));
  const snap = await getDocs(q);
  if (!snap.empty) {
    const d = snap.docs[0];
    return { id: d.id, ...d.data() };
  }

  const qRaw = query(collection(db, USERS_COL), where('phone', '==', String(phone || '').trim()));
  const snapRaw = await getDocs(qRaw);
  if (!snapRaw.empty) {
    const d = snapRaw.docs[0];
    return { id: d.id, ...d.data() };
  }
  return null;
}

export async function logoutAccount() {
  await signOut(auth);
}
