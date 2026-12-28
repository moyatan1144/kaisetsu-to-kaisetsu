// 設定：名前の変更・ホーム画面への追加・ログアウト
import { useState } from 'react';
import { useAuth } from '../auth';
import { updateUser } from '../lib/db';
import { ROLE_LABEL } from '../lib/roles';
import { openInstallGuide } from '../components/InstallGuide';
import { isStandalone } from '../lib/pwa';

export default function Settings() {
  const { user, fbUser, role, classroomName, logout, reload } = useAuth();
  const [name, setName] = useState(user?.displayName ?? '');
  const [msg, setMsg] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await updateUser(user!.uid, { displayName: name.trim() });
      await reload();
      setMsg('変えました');
    } catch (err: any) {
      setMsg(`変えられませんでした（${err?.code ?? err?.message}）`);
    }
  }

  return (
    <div className="stack">
      <h1>設定</h1>
      <section className="card stack">
        <p className="small">{ROLE_LABEL[role ?? ''] ?? role}{classroomName && `・${classroomName}`}</p>
        <p className="small muted">ログイン中：{fbUser?.email ?? '(メールなし)'}</p>
        <form className="stack" onSubmit={save}>
          <label>名前{role === 'student' && '（先生に表示されます）'}
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <button className="btn" disabled={name.trim() === user?.displayName}>名前を変える</button>
          {msg && <p className="small muted">{msg}</p>}
        </form>
      </section>
      {!isStandalone() && <button className="btn" onClick={openInstallGuide}>ホーム画面に追加する</button>}
      <button className="btn danger" onClick={logout}>ログアウト</button>
    </div>
  );
}
