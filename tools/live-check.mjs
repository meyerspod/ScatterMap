// Checks the real Firebase project: anonymous sign-in works and the rules are the ScatterMap rules.
// Leaves behind one empty household document with no members.
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import cfg from '../js/firebase-config.js';
const step = async (label, fn) => { try { await fn(); console.log('OK   ' + label); return true; } catch (e) { console.log('FAIL ' + label + ': ' + (e.code || e.message)); return false; } };
const app = initializeApp(cfg);
const auth = getAuth(app), db = getFirestore(app);
let uid;
if (!await step('anonymous sign-in', async () => { uid = (await signInAnonymously(auth)).user.uid; })) process.exit(1);
const ref = doc(db, 'households', 'livecheck-' + Date.now());
await step('create a household (ScatterMap rules allow this)', () => setDoc(ref, { members: { [uid]: { name: 'check' } } }));
await step('read it back as a member', () => getDoc(ref));
await step('leave it (remove self)', () => updateDoc(ref, { ['members.' + uid]: deleteField() }));
const denied = await step('read it after leaving (should FAIL)', () => getDoc(ref));
console.log(denied ? 'PROBLEM: rules let a non-member read' : 'Rules block non-members as expected');
process.exit(0);
