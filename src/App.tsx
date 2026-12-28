// 画面の振り分け。一ア当九(photo-quiz-app)の src/App.tsx と同じ流れ：
// 入口（/ 生徒、/classroom 教室・講師、/owner 管理者）ごとにログインも別 → コードで登録 → 立場に合った画面
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, NavLink, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { ENTRY, firebaseConfigured } from './firebase';
import { ENTRY_LABEL, ENTRY_ROLES, ROLE_LABEL, entryOfRole } from './lib/roles';
import Login from './pages/Login';
import JoinClass from './pages/JoinClass';
import InstallGuide from './components/InstallGuide';
const Kaisetsu = lazy(() => import('./pages/Kaisetsu'));
const History = lazy(() => import('./pages/History'));
const Settings = lazy(() => import('./pages/Settings'));
const Classroom = lazy(() => import('./pages/Classroom'));
const StudentView = lazy(() => import('./pages/StudentView'));
const OwnerHome = lazy(() => import('./pages/OwnerHome'));

/** 管理者が1つの教室を開いたとき */
function OwnerClassroom() {
  const { cid = '' } = useParams();
  return <Classroom cid={cid} base={`/owner/c/${cid}`} />;
}
function OwnerStudent() {
  const { cid = '' } = useParams();
  return <StudentView base={`/owner/c/${cid}`} />;
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  const { logout } = useAuth();
  return (
    <div className="page stack">
      <h1>{title}</h1>
      {children}
      <button className="btn" onClick={logout}>ログアウトして別のアカウントで入る</button>
    </div>
  );
}

const Loading = () => <div className="center muted">読み込み中…</div>;

function Shell() {
  const { user, fbUser, loading, needsJoin, role, classroomName, loadError, reload } = useAuth();
  if (!firebaseConfigured)
    return (
      <div className="page">
        <h1>セットアップが必要です</h1>
        <p>.env.production（手元では .env）に Firebase の設定を入れてください（docs/SETUP.md 参照）。</p>
      </div>
    );
  if (loading) return <Loading />;
  if (!fbUser) return <Login />;
  if (!user && needsJoin) return <JoinClass />;
  if (!user && loadError)
    return (
      <Message title="ユーザー情報を読み込めませんでした">
        <p>電波の良いところで「もう一度読み込む」を押してください。続くときは、下の文を先生に伝えてください。</p>
        <p className="small muted">ログイン中：{fbUser.email ?? '(メールなし)'}／{loadError}</p>
        <button className="btn primary" onClick={() => reload()}>もう一度読み込む</button>
      </Message>
    );
  if (!user || !role) return <div className="center muted">ユーザー情報を準備中…</div>;

  if (role === 'disabled')
    return <Message title="このアカウントは停止中です"><p>教室の管理者に連絡してください。</p></Message>;
  // 入口とアカウントが合わないとき
  if (!ENTRY_ROLES[ENTRY].includes(role)) {
    const right = entryOfRole(role);
    return (
      <Message title={ENTRY_LABEL[ENTRY].title}>
        <p>「{user.displayName}」は<b>{ROLE_LABEL[role]}</b>のアカウントです。
          {right && <> <a href={ENTRY_LABEL[right].path}>{ENTRY_LABEL[right].title}</a> を使ってください。</>}</p>
        <p className="small muted">このページでは別のアカウントでログインし直せます。</p>
      </Message>
    );
  }
  if (ENTRY === 'classroom' && !user.classroomId)
    return <Message title="教室用のページ"><p>このアカウントはまだどの教室にも入っていません。管理者に連絡してください。</p></Message>;

  const bar = (
    <div className={`rolebar role-${role}`}>
      <span>{ROLE_LABEL[role] ?? role}{classroomName && `・${classroomName}`}</span>
      <span className="muted">{user.displayName}</span>
    </div>
  );

  if (ENTRY === 'owner')
    return (
      <>
        <InstallGuide />
        {bar}
        <main className="page">
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/owner" element={<OwnerHome />} />
              <Route path="/owner/c/:cid" element={<OwnerClassroom />} />
              <Route path="/owner/c/:cid/student/:uid" element={<OwnerStudent />} />
              <Route path="/owner/c/:cid/student/:uid/s/:sid" element={<OwnerStudent />} />
              <Route path="/owner/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/owner" />} />
            </Routes>
          </Suspense>
        </main>
        <nav className="tabbar">
          <NavLink to="/owner">教室一覧</NavLink>
          <NavLink to="/owner/settings">設定</NavLink>
        </nav>
      </>
    );

  if (ENTRY === 'classroom') {
    const cid = user.classroomId!;
    return (
      <>
        <InstallGuide />
        {bar}
        <main className="page">
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/classroom" element={<Classroom cid={cid} base="/classroom" />} />
              <Route path="/classroom/student/:uid" element={<StudentView base="/classroom" />} />
              <Route path="/classroom/student/:uid/s/:sid" element={<StudentView base="/classroom" />} />
              <Route path="/classroom/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/classroom" />} />
            </Routes>
          </Suspense>
        </main>
        <nav className="tabbar">
          <NavLink to="/classroom" end>教室</NavLink>
          <NavLink to="/classroom/settings">設定</NavLink>
        </nav>
      </>
    );
  }

  return (
    <>
      <InstallGuide />
      {bar}
      <main className="page">
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Kaisetsu />} />
            <Route path="/s/:id" element={<Kaisetsu />} />
            <Route path="/history" element={<History />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
      </main>
      <nav className="tabbar">
        <NavLink to="/" end>解説</NavLink>
        <NavLink to="/history">履歴</NavLink>
        <NavLink to="/settings">設定</NavLink>
      </nav>
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
