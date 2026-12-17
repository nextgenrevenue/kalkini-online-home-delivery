import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getAnalytics, isSupported } from 'firebase/analytics';

export const firebaseConfig = {
  apiKey: 'AIzaSyAFHT_nKcAdvqvjq7HleSYZCCLhyxIarDA',
  authDomain: 'kalkini-online-home-delivery.firebaseapp.com',
  projectId: 'kalkini-online-home-delivery',
  storageBucket: 'kalkini-online-home-delivery.firebasestorage.app',
  messagingSenderId: '772275687403',
  appId: '1:772275687403:web:79797af83f5504f79c93ae',
  measurementId: 'G-G4BWB286MC'
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export let analytics = null;
isSupported().then((ok) => {
  if (ok) analytics = getAnalytics(app);
}).catch(() => {});
