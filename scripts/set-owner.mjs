// そのアカウントを「管理者」（教室を作る大元）にする。先に /owner を開いて、そのアカウントで一度ログインしておく。
// GitHub の Actions →「管理者を登録する」→ Run workflow でメールアドレスを入れると動く（コマンド不要）
// 手元：FIREBASE_SERVICE_ACCOUNT="$(cat service-account.json)" node scripts/set-owner.mjs owner@example.com
import { getAuth } from 'firebase-admin/auth';
import { db } from './admin.mjs';

const email = (process.argv[2] || '').trim();
if (!email) { console.error('メールアドレスを指定してください'); process.exit(1); }
let u;
try { u = await getAuth().getUserByEmail(email); }
catch { console.error(`「${email}」のアカウントが見つかりません。先に /owner を開いて、そのアカウント（Google かメール）で一度ログインしてください`); process.exit(1); }
await db.doc(`users/${u.uid}`).set(
  { uid: u.uid, role: 'owner', classroomId: '', email, displayName: u.displayName || email.split('@')[0], createdAt: Date.now(), lastActiveAt: Date.now() },
  { merge: true },
);
console.log(`${email} を管理者にしました。/owner を開き直してください`);
process.exit(0);
