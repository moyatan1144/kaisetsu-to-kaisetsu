// セキュリティルール（firestore.rules）の確認。Firestore エミュレーター（練習用の偽物）で、
// 「見てよい人だけが見られる・書いてよい人だけが書ける」かを1つずつ試す。
// 道具（@firebase/rules-unit-testing）は firebase の版がこのアプリと合わないため、プロジェクトの外の作業フォルダに入れて使う：
//   mkdir ../rules-tools && cd ../rules-tools && npm init -y && npm i @firebase/rules-unit-testing firebase@12 firebase-tools@14
//   （firebase-tools の新しい版は Java 25 以上が要る。Java 21 なら @14 を使う）
//   cp ../kaisetsu-to-kaisetsu/scripts/rules-check.mjs . && RULES=../kaisetsu-to-kaisetsu/firestore.rules \
//     npx firebase emulators:exec --only firestore --project demo-rules "node rules-check.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, getDocs, addDoc, deleteDoc, collection, query, where } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { rules: readFileSync(process.env.RULES || 'firestore.rules', 'utf8') } });
await env.withSecurityRulesDisabled(async (c) => {
  const f = c.firestore();
  const put = (p, d) => setDoc(doc(f, p), d);
  await put('users/own', { role: 'owner', classroomId: '', displayName: '管理者' });
  await put('users/roomA', { role: 'admin', classroomId: 'A', displayName: '教室A' });
  await put('users/teaA', { role: 'teacher', classroomId: 'A', displayName: '講師A' });
  await put('users/offA', { role: 'disabled', classroomId: 'A', displayName: '停止した講師A' });
  await put('users/stuA', { role: 'student', classroomId: 'A', displayName: '生徒A' });
  await put('users/stuA/sessions/s1', { createdAt: 1, updatedAt: 1, thread: [] });
  await put('users/stuA2', { role: 'student', classroomId: 'A', displayName: '生徒A2' });
  await put('users/stuA2/sessions/s1', { createdAt: 1, updatedAt: 1, thread: [] });
  await put('users/stuOff', { role: 'disabled', classroomId: 'A', displayName: '停止した生徒' });
  await put('users/roomB', { role: 'admin', classroomId: 'B', displayName: '教室B' });
  await put('users/stuB', { role: 'student', classroomId: 'B', displayName: '生徒B' });
  await put('users/stuB/sessions/s1', { createdAt: 1, updatedAt: 1, thread: [] });
  await put('classrooms/A', { name: '教室A' });
  await put('classrooms/B', { name: '教室B' });
  await put('classroomCodes/A', { admin: 'ADMAAA', teacher: 'TEAAAA', student: 'STUAAA' });
  await put('classroomCodes/B', { admin: 'ADMBBB', teacher: 'TEABBB', student: 'STUBBB' });
  await put('joinCodes/ADMAAA', { classroomId: 'A', role: 'admin' });
  await put('joinCodes/TEAAAA', { classroomId: 'A', role: 'teacher' });
  await put('joinCodes/STUAAA', { classroomId: 'A', role: 'student' });
});
const as = (uid) => env.authenticatedContext(uid).firestore();
const [own, roomA, teaA, offA, stuA, stuOff] = ['own', 'roomA', 'teaA', 'offA', 'stuA', 'stuOff'].map(as);
const anon = env.unauthenticatedContext().firestore();
const usersOf = (f, cid) => getDocs(query(collection(f, 'users'), where('classroomId', '==', cid)));
const join = (uid, d) => setDoc(doc(as(uid), `users/${uid}`), { displayName: uid, ...d });

const checks = [
  // ログインしていない人
  ['ログインしていない人は誰の記録も見られない', () => assertFails(getDoc(doc(anon, 'users/stuA/sessions/s1')))],
  ['ログインしていない人はコードを調べられない', () => assertFails(getDoc(doc(anon, 'joinCodes/STUAAA')))],
  // 生徒
  ['生徒は自分の記録を作れる', () => assertSucceeds(addDoc(collection(stuA, 'users/stuA/sessions'), { createdAt: 2, updatedAt: 2, thread: [] }))],
  ['生徒は自分の記録を書き足せる', () => assertSucceeds(updateDoc(doc(stuA, 'users/stuA/sessions/s1'), { thread: [{ label: 'a', text: 'b' }] }))],
  ['生徒は自分の記録を読める', () => assertSucceeds(getDoc(doc(stuA, 'users/stuA/sessions/s1')))],
  ['生徒は自分の記録を消せる', () => assertSucceeds(deleteDoc(doc(stuA, 'users/stuA/sessions/s1')))],
  ['生徒は同じ教室のほかの生徒の記録を見られない', () => assertFails(getDoc(doc(stuA, 'users/stuA2/sessions/s1')))],
  ['生徒はほかの生徒の記録を書けない', () => assertFails(setDoc(doc(stuA, 'users/stuA2/sessions/x'), { thread: [] }))],
  ['生徒はほかの生徒の記録を消せない', () => assertFails(deleteDoc(doc(stuA, 'users/stuA2/sessions/s1')))],
  ['生徒はほかの生徒を見られない', () => assertFails(getDoc(doc(stuA, 'users/stuA2')))],
  ['生徒は名前・使った回数を変えられる', () => assertSucceeds(updateDoc(doc(stuA, 'users/stuA'), { displayName: '生徒A改', 'usage.sessions': 3 }))],
  ['生徒は立場を変えられない', () => assertFails(updateDoc(doc(stuA, 'users/stuA'), { role: 'admin' }))],
  ['生徒は所属の教室を変えられない', () => assertFails(updateDoc(doc(stuA, 'users/stuA'), { classroomId: 'B' }))],
  ['生徒はコードの一覧を見られない', () => assertFails(getDoc(doc(stuA, 'classroomCodes/A')))],
  ['joinCodes は一覧できない', () => assertFails(getDocs(collection(stuA, 'joinCodes')))],
  ['停止中の生徒は記録を作れない', () => assertFails(addDoc(collection(stuOff, 'users/stuOff/sessions'), { thread: [] }))],
  // 登録
  ['生徒用コードで生徒として登録できる', () => assertSucceeds(join('n1', { role: 'student', classroomId: 'A', joinCode: 'STUAAA' }))],
  ['生徒用コードで教室にはなれない', () => assertFails(join('n2', { role: 'admin', classroomId: 'A', joinCode: 'STUAAA' }))],
  ['コードと違う教室には入れない', () => assertFails(join('n3', { role: 'student', classroomId: 'B', joinCode: 'STUAAA' }))],
  ['教室用コードで教室として登録できる', () => assertSucceeds(join('n4', { role: 'admin', classroomId: 'A', joinCode: 'ADMAAA' }))],
  ['講師用コードで講師として登録できる', () => assertSucceeds(join('n5', { role: 'teacher', classroomId: 'A', joinCode: 'TEAAAA' }))],
  ['ないコードでは登録できない', () => assertFails(join('n6', { role: 'student', classroomId: 'A', joinCode: 'NOPE00' }))],
  ['自分で管理者にはなれない', () => assertFails(join('n7', { role: 'owner', classroomId: '', joinCode: 'ADMAAA' }))],
  ['コードなしでは登録できない', () => assertFails(join('n8', { role: 'student', classroomId: 'A' }))],
  // 講師A
  ['講師は自分の教室の生徒を見られる', () => assertSucceeds(getDoc(doc(teaA, 'users/stuA')))],
  ['講師は自分の教室の生徒の記録を見られる', () => assertSucceeds(getDoc(doc(teaA, 'users/stuA2/sessions/s1')))],
  ['講師は生徒の記録を書けない', () => assertFails(updateDoc(doc(teaA, 'users/stuA2/sessions/s1'), { thread: [] }))],
  ['講師は生徒の記録を消せない', () => assertFails(deleteDoc(doc(teaA, 'users/stuA2/sessions/s1')))],
  ['講師はコードを見られない', () => assertFails(getDoc(doc(teaA, 'classroomCodes/A')))],
  ['講師はほかの教室を見られない', () => assertFails(getDoc(doc(teaA, 'users/stuB')))],
  ['講師はほかの教室の記録を見られない', () => assertFails(getDoc(doc(teaA, 'users/stuB/sessions/s1')))],
  // 教室A
  ['教室は自分の教室の生徒の記録を見られる', () => assertSucceeds(getDoc(doc(roomA, 'users/stuA2/sessions/s1')))],
  ['教室は自分の教室の生徒の記録の一覧を読める', () => assertSucceeds(getDocs(collection(roomA, 'users/stuA2/sessions')))],
  ['教室はほかの教室の生徒を見られない', () => assertFails(getDoc(doc(roomA, 'users/stuB')))],
  ['教室はほかの教室の生徒の記録を見られない', () => assertFails(getDoc(doc(roomA, 'users/stuB/sessions/s1')))],
  ['教室は生徒の記録を書けない', () => assertFails(updateDoc(doc(roomA, 'users/stuA2/sessions/s1'), { thread: [] }))],
  ['教室は生徒をほかの教室に移せない', () => assertFails(updateDoc(doc(roomA, 'users/stuA2'), { classroomId: 'B' }))],
  ['教室は生徒を教室にできない', () => assertFails(updateDoc(doc(roomA, 'users/stuA2'), { role: 'admin' }))],
  ['教室は講師を停止できる', () => assertSucceeds(updateDoc(doc(roomA, 'users/teaA'), { role: 'disabled' }))],
  ['教室は講師を再開できる', () => assertSucceeds(updateDoc(doc(roomA, 'users/offA'), { role: 'teacher' }))],
  ['教室は自分の教室の一覧を読める', () => assertSucceeds(usersOf(roomA, 'A'))],
  ['教室は全員の一覧は読めない', () => assertFails(getDocs(collection(roomA, 'users')))],
  ['教室はほかの教室の一覧を読めない', () => assertFails(usersOf(roomA, 'B'))],
  ['教室は自分の教室のコードを見られる', () => assertSucceeds(getDoc(doc(roomA, 'classroomCodes/A')))],
  ['教室はほかの教室のコードを見られない', () => assertFails(getDoc(doc(roomA, 'classroomCodes/B')))],
  ['教室は生徒用コードを作り直せる', () => assertSucceeds(updateDoc(doc(roomA, 'classroomCodes/A'), { student: 'STUA22' }))],
  ['教室は教室用コードを変えられない', () => assertFails(updateDoc(doc(roomA, 'classroomCodes/A'), { admin: 'HACK00' }))],
  ['教室は生徒用の新しいコードを作れる', () => assertSucceeds(setDoc(doc(roomA, 'joinCodes/STUA22'), { classroomId: 'A', role: 'student' }))],
  ['教室は教室用のコードを作れない', () => assertFails(setDoc(doc(roomA, 'joinCodes/ADM999'), { classroomId: 'A', role: 'admin' }))],
  ['教室はほかの教室のコードを作れない', () => assertFails(setDoc(doc(roomA, 'joinCodes/STUB99'), { classroomId: 'B', role: 'student' }))],
  ['既存のコードは上書きできない', () => assertFails(setDoc(doc(roomA, 'joinCodes/TEAAAA'), { classroomId: 'A', role: 'student' }))],
  ['教室は教室を作れない', () => assertFails(setDoc(doc(roomA, 'classrooms/C'), { name: 'C' }))],
  // 停止・再開（上で teaA を停止、offA を再開している）
  ['停止した講師は生徒の記録を見られない', () => assertFails(getDoc(doc(teaA, 'users/stuA2/sessions/s1')))],
  ['再開した講師は生徒の記録を見られる', () => assertSucceeds(getDoc(doc(offA, 'users/stuA2/sessions/s1')))],
  // 管理者
  ['管理者はどの教室の生徒の記録も見られる', () => assertSucceeds(getDoc(doc(own, 'users/stuB/sessions/s1')))],
  ['管理者は全員の一覧を読める', () => assertSucceeds(getDocs(collection(own, 'users')))],
  ['管理者は教室を作れる', () => assertSucceeds(setDoc(doc(own, 'classrooms/C'), { name: '教室C' }))],
  ['管理者はどの教室のコードも見られる', () => assertSucceeds(getDoc(doc(own, 'classroomCodes/B')))],
  ['管理者は教室用コードを作れる', () => assertSucceeds(setDoc(doc(own, 'joinCodes/ADMCCC'), { classroomId: 'C', role: 'admin' }))],
  ['管理者は生徒の記録を書けない（見るだけ）', () => assertFails(updateDoc(doc(own, 'users/stuB/sessions/s1'), { thread: [] }))],
];

let ng = 0;
for (const [name, fn] of checks) {
  try { await fn(); console.log('OK  ', name); }
  catch (e) { ng++; console.log('NG  ', name, '-', e.message.split('\n')[0]); }
}
await env.cleanup();
console.log(ng ? `\n${ng}件 NG` : `\nすべて OK（${checks.length}件）`);
process.exit(ng ? 1 : 0);
