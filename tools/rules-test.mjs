import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, getDocs, collection, Timestamp, deleteField } from 'firebase/firestore';
const HID = process.argv[2] || 'no-such-household';
async function client(name) {
  const app = initializeApp({ apiKey: 'demo-key', projectId: 'demo-scattermap', appId: 'demo' }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app); connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const u = await signInAnonymously(auth);
  return { db, uid: u.user.uid };
}
let pass = 0, fail = 0;
async function expect(label, allowed, fn) {
  let ok;
  try { await fn(); ok = true; } catch (e) { ok = false; if (!/permission|PERMISSION/.test(e.code + e.message)) console.log('   (other error: ' + e.message + ')'); }
  const good = ok === allowed;
  good ? pass++ : fail++;
  console.log((good ? 'PASS ' : 'FAIL ') + label + ' -> ' + (ok ? 'allowed' : 'denied'));
}
const A = await client('a'), B = await client('b'), C = await client('c');
await expect('stranger reads the real household from the browser test', false, () => getDoc(doc(B.db, 'households', HID)));
await expect('stranger lists all households', false, () => getDocs(collection(B.db, 'households')));
await expect('stranger lists pairing codes', false, () => getDocs(collection(B.db, 'pairing')));
await expect('stranger joins real household with a guessed code', false, () => updateDoc(doc(B.db, 'households', HID), { ['members.' + B.uid]: { role: 'parent' }, joinCode: 'AAAAAA' }));
await expect('stranger makes a pairing code for real household', false, () => setDoc(doc(B.db, 'pairing', 'HACK22'), { hid: HID, expires: Timestamp.fromMillis(Date.now() + 60000) }));
const H = 'testhouse' + Date.now();
const ref = (c) => doc(c.db, 'households', H);
await expect('A creates its own household', true, () => setDoc(ref(A), { members: { [A.uid]: { role: 'kid' } }, pairCode: 'ABC234', pairExpires: Timestamp.fromMillis(Date.now() - 1000), config: { pin: '1234' }, stars: 0 }));
await expect('A creates household listing someone else too', false, () => setDoc(doc(A.db, 'households', H + 'x'), { members: { [A.uid]: {}, [B.uid]: {} } }));
await expect('B joins with right code after it expired', false, () => updateDoc(ref(B), { ['members.' + B.uid]: { role: 'parent' }, joinCode: 'ABC234' }));
await updateDoc(ref(A), { pairExpires: Timestamp.fromMillis(Date.now() + 10 * 60000) });
await expect('B joins with wrong code', false, () => updateDoc(ref(B), { ['members.' + B.uid]: { role: 'parent' }, joinCode: 'XYZ999' }));
await expect('B joins with right code but also changes the PIN', false, () => updateDoc(ref(B), { ['members.' + B.uid]: { role: 'parent' }, joinCode: 'ABC234', 'config.pin': '0000' }));
await expect('B joins with right code but adds C instead', false, () => updateDoc(ref(B), { ['members.' + C.uid]: { role: 'parent' }, joinCode: 'ABC234' }));
await expect('B reads before joining', false, () => getDoc(ref(B)));
await expect('B joins with right code, in time', true, () => updateDoc(ref(B), { ['members.' + B.uid]: { role: 'parent' }, joinCode: 'ABC234' }));
await expect('B reads after joining', true, () => getDoc(ref(B)));
await expect('B changes settings after joining', true, () => updateDoc(ref(B), { 'config.pin': '4321' }));
await expect('B makes a pairing code', true, () => setDoc(doc(B.db, 'pairing', 'QWE789'), { hid: H, expires: Timestamp.fromMillis(Date.now() + 15 * 60000) }));
await expect('B makes a pairing code lasting a day', false, () => setDoc(doc(B.db, 'pairing', 'QWE780'), { hid: H, expires: Timestamp.fromMillis(Date.now() + 86400000) }));
await expect('C looks up that pairing code', true, () => getDoc(doc(C.db, 'pairing', 'QWE789')));
await expect('C rewrites the pairing code to point elsewhere', false, () => setDoc(doc(C.db, 'pairing', 'QWE789'), { hid: 'other', expires: Timestamp.fromMillis(Date.now() + 60000) }));
await expect('A removes B', true, () => updateDoc(ref(A), { ['members.' + B.uid]: deleteField() }));
await expect('B reads after being removed', false, () => getDoc(ref(B)));
await expect('anyone deletes the household', false, async () => { const { deleteDoc } = await import('firebase/firestore'); await deleteDoc(ref(A)); });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
