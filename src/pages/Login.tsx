// 一ア当九(photo-quiz-app)の src/pages/Login.tsx と同じ流れ・見た目（体験用を外し、アプリ名と説明だけ変えた）
import { useEffect, useState } from 'react';
import {
  GoogleAuthProvider, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInWithPopup, signInWithRedirect, getRedirectResult, sendPasswordResetEmail, updateProfile,
} from 'firebase/auth';
import { auth, ENTRY, type Entry } from '../firebase';
import { ENTRY_LABEL } from '../lib/roles';
import { isStandalone } from '../lib/pwa';
import { normalizeClassCode } from '../lib/db';
import { loadPendingJoin, looksLikeJoinCode, savePendingJoin } from '../lib/pendingJoin';

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'メールアドレスかパスワードが違います',
  'auth/email-already-in-use': 'このメールアドレスは登録済みです。ログインしてください',
  'auth/weak-password': 'パスワードは6文字以上にしてください',
  'auth/invalid-email': 'メールアドレスの形式が正しくありません',
  'auth/operation-not-allowed': 'このログイン方法はまだ使えるようになっていません。先生に伝えてください（Firebase の Authentication でログイン方法を有効にする必要があります）',
  'auth/popup-closed-by-user': 'ログインの画面が閉じられました。もう一度お試しください',
  'auth/network-request-failed': '通信できませんでした。電波の良いところでもう一度お試しください',
  'auth/too-many-requests': '何度も失敗したので少し時間をおいてからお試しください',
  'auth/unauthorized-domain': 'このページからは Google でログインできない設定になっています。先生に伝えてください（unauthorized-domain）',
  'auth/popup-blocked': 'ログインの画面（ポップアップ）が開けませんでした。ブラウザのポップアップを許可するか、メールで登録してください',
  'auth/web-storage-unsupported': 'このブラウザの設定では Google でログインできません。Safari か Chrome で開くか、メールで登録してください',
  'auth/cancelled-popup-request': 'ログインの画面が重なって開かれました。もう一度ボタンを押してください',
  'auth/internal-error': 'Google でのログインに失敗しました。アプリの中のブラウザ（LINE など）で開いているときは、Safari か Chrome で開き直してください',
};
/** Google でログインして戻ってきたのにログインできていないとき（ホーム画面アプリで起きやすい） */
const REDIRECT_KEY = 'kk-google-redirect';

const HEAD: Record<Entry, React.ReactNode> = {
  student: <p className="muted">解説の「行間」を、AIが埋めます。</p>,
  classroom: <p className="notice">🏫 <b>教室用のページ</b>（教室・講師）</p>,
  owner: <p className="notice owner">🔑 <b>管理者用のページ</b>（教室の管理）</p>,
};

/**
 * 入口（生徒用・教室用・管理者用）ごとのログイン。どこもメールと Google が使える
 * はじめての人（生徒用・教室用）：① コードと名前 → ② Google かメールで登録 → ログインが終わると自動でそのコードで登録
 *   最初に開くのは ①（コードの入力）。登録済みの人は「ログイン」に切り替える（一ア当九はログインが先。利用者の希望で変えた）
 * 管理者用はコードが無いのでログインだけ
 * 管理者用のページへのリンクはどこにも出さない（生徒用・教室用からたどれないように）
 */
export default function Login() {
  const canJoin = ENTRY !== 'owner';
  const pending = canJoin ? loadPendingJoin() : null;
  const [tab, setTab] = useState<'join' | 'login'>(canJoin ? 'join' : 'login');
  const [step, setStep] = useState<1 | 2>(pending ? 2 : 1);
  const [code, setCode] = useState(pending?.code ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(pending?.name ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const joining = canJoin && tab === 'join';

  // ホーム画面アプリの Google ログイン（リダイレクト）の結果。失敗しても以前は何も出なかった
  useEffect(() => {
    const tried = sessionStorage.getItem(REDIRECT_KEY);
    sessionStorage.removeItem(REDIRECT_KEY);
    getRedirectResult(auth)
      .then((r) => {
        if (!r && tried) setErr('Google でのログインが完了しませんでした。ホーム画面のアプリでは端末の設定で失敗することがあります。Safari（または Chrome）で開いてやり直すか、メールアドレスで登録してください。');
      })
      .catch((e: any) => setErr(`${MESSAGES[e.code] ?? 'Google でのログインに失敗しました'}（${e.code ?? e.message}）`));
  }, []);

  async function run(fn: () => Promise<unknown>) {
    setErr('');
    setBusy(true);
    try {
      await fn();
    } catch (e: any) {
      setErr(e.code === 'auth/email-already-in-use' && joining
        ? 'このメールアドレスは登録済みです。上の「ログイン」からログインしてください（入れたコードはそのまま使われます）'
        : MESSAGES[e.code] ? `${MESSAGES[e.code]}（${e.code}）` : `ログインできませんでした（${e.code ?? e.message}）`);
    } finally {
      setBusy(false);
    }
  }

  const codeLabel = ENTRY === 'student' ? '生徒用コード' : '教室用・講師用コード';

  // ① コードと名前
  const next = (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!looksLikeJoinCode(code)) return setErr(`${codeLabel}は英数字6文字です（例: AB12CD）。先生に確認してください`);
    if (!name.trim()) return setErr('名前を入れてください');
    savePendingJoin(code, name);
    setCode(normalizeClassCode(code));
    setStep(2);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (joining) {
        const c = await createUserWithEmailAndPassword(auth, email, password);
        if (name) await updateProfile(c.user, { displayName: name });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    });
  };

  // Google のログイン画面（ポップアップ）を閉じたり、戻ってきたりしても結果が返らないことがある（スマホ）。
  // そのときにボタンが押せないままにならないよう、この画面に戻ってきたら少し待って押せるように戻す
  useEffect(() => {
    if (!busy) return;
    const back = () => { if (document.visibilityState === 'visible') setTimeout(() => setBusy(false), 1500); };
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
    return () => { window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); };
  }, [busy]);

  const google = () =>
    run(async () => {
      const p = new GoogleAuthProvider();
      // 毎回どの Google アカウントでログインするか選べるようにする（同じ端末で別のアカウントに切り替えられるように）
      p.setCustomParameters({ prompt: 'select_account' });
      // ホーム画面アプリではポップアップが開けない端末があるためリダイレクト
      if (isStandalone()) { sessionStorage.setItem(REDIRECT_KEY, '1'); await signInWithRedirect(auth, p); }
      else await signInWithPopup(auth, p);
    });

  const switchTab = (t: 'join' | 'login') => { setTab(t); setErr(''); };

  return (
    <div className="page login">
      <img src="/icon.svg" width={72} height={72} alt="" />
      <h1>解説の解説</h1>
      {HEAD[ENTRY]}

      {canJoin && (
        <div className="seg login-tabs">
          <button type="button" className={joining ? 'on' : ''} onClick={() => switchTab('join')}>はじめての人（登録）</button>
          <button type="button" className={!joining ? 'on' : ''} onClick={() => switchTab('login')}>ログイン</button>
        </div>
      )}

      {joining && step === 1 && (
        <form onSubmit={next} className="stack">
          <p className="small muted">① まず{ENTRY === 'student' ? '教室で聞いた' : '受け取った'}<b>{codeLabel}</b>と名前を入れます。コードはパスワードではありません。</p>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder={`${codeLabel}（例: AB12CD）`}
            autoCapitalize="characters" autoComplete="off" required />
          <input placeholder={ENTRY === 'student' ? '名前（先生に表示されます）' : '名前（教室名や先生の名前）'} value={name} onChange={(e) => setName(e.target.value)} required />
          {err && <p className="error">{err}</p>}
          <button className="btn primary">次へ</button>
        </form>
      )}

      {joining && step === 2 && (
        <>
          <div className="card stack small join-summary">
            <span>{codeLabel}：<b>{code}</b>　名前：<b>{name}</b></span>
            <button type="button" className="link small" onClick={() => { setStep(1); setErr(''); }}>コード・名前を直す</button>
          </div>
          <p className="small muted">② Google のアカウントか、メールアドレスと<b>自分で決めたパスワード</b>で登録します。次からはこれでログインします。</p>
          <button className="btn google" onClick={google} disabled={busy}>Googleで登録</button>
          <div className="divider">または</div>
          <form onSubmit={submit} className="stack">
            <input type="email" placeholder="メールアドレス" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            <input type="password" placeholder="パスワード（6文字以上・自分で決める）" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
            {err && <p className="error">{err}</p>}
            <button className="btn primary" disabled={busy}>メールアドレスで登録</button>
          </form>
        </>
      )}

      {!joining && (
        <>
          {canJoin && <p className="small muted">登録したときと同じ方法（Google かメールアドレス）でログインしてください。</p>}
          <button className="btn google" onClick={google} disabled={busy}>Googleでログイン</button>
          <div className="divider">または</div>
          <form onSubmit={submit} className="stack">
            <input type="email" placeholder="メールアドレス" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            <input type="password" placeholder="パスワード" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
            {err && <p className="error">{err}</p>}
            <button className="btn primary" disabled={busy}>ログイン</button>
          </form>
          {email && (
            <button className="link small" onClick={() => run(async () => { await sendPasswordResetEmail(auth, email); setErr('再設定メールを送りました'); })}>
              パスワードを忘れた
            </button>
          )}
        </>
      )}

      <div className="row center small entry-links">
        {(['student', 'classroom'] as Entry[]).filter((e) => e !== ENTRY && !(ENTRY === 'student' && e === 'classroom')).map((e) => (
          <a key={e} className="link small muted" href={ENTRY_LABEL[e].path}>{ENTRY_LABEL[e].title}へ</a>
        ))}
      </div>
    </div>
  );
}
