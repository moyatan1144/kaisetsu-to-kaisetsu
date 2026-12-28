// firebase-admin の初期化（サービスアカウントJSONを環境変数 FIREBASE_SERVICE_ACCOUNT に入れる）
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (process.env.FIRESTORE_EMULATOR_HOST) {
  // ローカル検証用（エミュレーター）
  initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-kaisetsu' });
} else if (!raw) {
  console.error('FIREBASE_SERVICE_ACCOUNT が未設定です（GitHub の Settings → Secrets and variables → Actions に登録する）');
  process.exit(1);
} else {
  initializeApp({ credential: cert(JSON.parse(raw)) });
}
export const db = getFirestore();
