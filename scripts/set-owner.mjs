// そのアカウントを「管理者」（教室を作る大元）にする。先に /owner を開いて、そのアカウントで一度ログインしておく。
// GitHub の Actions →「管理者を登録する」→ Run workflow でメールアドレスを入れると動く（コマンド不要）
// 手元：FIREBASE_SERVICE_ACCOUNT="$(cat service-account.json)" node scripts/set-owner.mjs owner@example.com
// 公開リポジトリの実行記録に出るので、メールアドレスはほかの人のものも含めて表示しない
import { getAuth } from 'firebase-admin/auth';
import { db } from './admin.mjs';

const email = (process.argv[2] || '').trim().toLowerCase();
if (!email) { console.error('メールアドレスを指定してください'); process.exit(1); }
let u;
try {
  u = await getAuth().getUserByEmail(email);
} catch (e) {
  if (e?.code !== 'auth/user-not-found') {
    console.error(`アカウントを調べられませんでした（${e?.code ?? ''} ${e?.message ?? e}）`);
    process.exit(1);
  }
  const { users } = await getAuth().listUsers(1000).catch(() => ({ users: [] }));
  const google = users.filter((x) => x.providerData.some((p) => p.providerId === 'google.com')).length;
  console.error(`入れたメールアドレスのアカウントが見つかりません。`);
  console.error(`いまログインしたことのあるアカウントは ${users.length}件（うち Google ${google}件）です。`);
  console.error(users.length
    ? '/owner でログインしたアカウントと、入れたメールアドレスが同じか確かめてください（Google の場合は、そのアカウントの Gmail アドレス）'
    : '先に /owner を開いて、管理者にするアカウントでログインしてください（「管理者として登録されていません」と出れば済んでいます）');
  process.exit(1);
}
await db.doc(`users/${u.uid}`).set(
  { uid: u.uid, role: 'owner', classroomId: '', email: u.email ?? email, displayName: u.displayName || email.split('@')[0], createdAt: Date.now(), lastActiveAt: Date.now() },
  { merge: true },
);
console.log('管理者にしました。/owner を開き直してください');
process.exit(0);
