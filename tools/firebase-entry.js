// Only the Firebase pieces ScatterMap uses, bundled into one file (js/vendor/firebase.js).
export { initializeApp } from 'firebase/app';
export { getAuth, signInAnonymously, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
export {
  initializeFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot,
  increment, serverTimestamp, Timestamp, connectFirestoreEmulator, deleteField
} from 'firebase/firestore';
