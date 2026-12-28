// Firebase の接続。一ア当九(photo-quiz-app)の src/firebase.ts と同じ作り。
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from 'firebase/app-check';

const env = import.meta.env;

export const firebaseConfigured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID);

/**
 * Google ログインの戻り先。ホーム画面アプリ（iPhone など）は、別のアドレスとのログイン情報のやり取りを
 * 端末が止めるため、アプリと同じアドレス（*.web.app など本番のホスティング）を戻り先にする。
 */
function authDomain(): string | undefined {
  const standalone = typeof window !== 'undefined'
    && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);
  const host = typeof location !== 'undefined' ? location.hostname : '';
  const pid = env.VITE_FIREBASE_PROJECT_ID;
  if (standalone && pid && (host === `${pid}.web.app` || host === `${pid}.firebaseapp.com`)) return host;
  return env.VITE_FIREBASE_AUTH_DOMAIN;
}

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'missing',
  authDomain: authDomain(),
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'missing',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

/**
 * 入口：/owner=管理者用、/classroom=教室・講師用、それ以外=生徒用。
 * 入口ごとに別の名前のアプリ枠にするので、ログイン状態も別々に保存される
 * （同じスマホで、生徒用と教室用に別のアカウントでログインしておける）
 */
export type Entry = 'student' | 'classroom' | 'owner';
const path = typeof location !== 'undefined' ? location.pathname : '/';
export const ENTRY: Entry = path.startsWith('/owner') ? 'owner' : path.startsWith('/classroom') ? 'classroom' : 'student';
export const app = ENTRY === 'owner' ? initializeApp(config, 'owner')
  : ENTRY === 'classroom' ? initializeApp(config, 'staff') : initializeApp(config);

export const auth = getAuth(app);
export const db = getFirestore(app);

// ローカル検証用：VITE_EMULATOR=1 でエミュレーターにつなぐ
if (env.VITE_EMULATOR === '1') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

// App Check：このアプリからの AI の呼び出しだけを通す（家計アプリと同じ）。サイトキーが無いあいだは何もしない
if (env.VITE_RECAPTCHA_SITE_KEY && env.VITE_EMULATOR !== '1') {
  try {
    const key = env.VITE_RECAPTCHA_SITE_KEY;
    initializeAppCheck(app, {
      provider: env.VITE_RECAPTCHA_PROVIDER === 'v3' ? new ReCaptchaV3Provider(key) : new ReCaptchaEnterpriseProvider(key),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (e) {
    console.error('App Check を始められませんでした', e);
  }
}
