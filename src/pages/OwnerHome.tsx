// 管理者：教室の一覧・教室を作る（一ア当九(photo-quiz-app)の OwnerHome と同じ並び）
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { createClassroom, listClassrooms, renameClassroom, watchAllUsers } from '../lib/db';
import type { Classroom, UserDoc } from '../lib/types';

const WEEK = 7 * 864e5;

export default function OwnerHome() {
  const [rooms, setRooms] = useState<Classroom[] | null>(null);
  const [users, setUsers] = useState<UserDoc[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const load = () => listClassrooms().then(setRooms).catch((e) => setMsg(e.message));
  useEffect(() => { load(); return watchAllUsers(setUsers); }, []);

  const stats = useMemo(() => {
    const m: Record<string, { students: number; active: number; staff: number }> = {};
    for (const u of users) {
      const cid = u.classroomId || '';
      m[cid] ??= { students: 0, active: 0, staff: 0 };
      if (u.role === 'student') {
        m[cid].students++;
        if ((u.usage?.lastUsedAt ?? 0) > Date.now() - WEEK) m[cid].active++;
      } else if (u.role === 'admin' || u.role === 'teacher') m[cid].staff++;
    }
    return m;
  }, [users]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      await createClassroom(name);
      setName('');
      await load();
    } catch (err: any) {
      setMsg('作れませんでした: ' + err.message);
    } finally { setBusy(false); }
  }

  async function rename(c: Classroom) {
    const n = prompt('教室の名前', c.name);
    if (n && n.trim() && n !== c.name) { await renameClassroom(c.id, n.trim()); load(); }
  }

  return (
    <div className="stack">
      <h1>教室の一覧</h1>
      {msg && <p className="error">{msg}</p>}
      {rooms === null ? <p className="muted">読み込み中…</p> : rooms.length === 0 ? (
        <p className="notice">まだ教室がありません。下から教室を作ってください。</p>
      ) : (
        <ul className="list">
          {rooms.map((c) => {
            const s = stats[c.id] ?? { students: 0, active: 0, staff: 0 };
            return (
              <li key={c.id} className="card">
                <div className="row between">
                  <Link to={`/owner/c/${c.id}`} className="grow"><b>{c.name}</b></Link>
                  <button className="link small" onClick={() => rename(c)}>名前を変える</button>
                </div>
                <Link to={`/owner/c/${c.id}`} className="row between small">
                  <span>生徒 {s.students}人・教室/講師 {s.staff}人</span>
                  <span>この1週間に使った生徒 {s.active}人 ›</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <form className="card stack" onSubmit={create}>
        <h2>教室を作る</h2>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="例: 駅前教室" required />
        <button className="btn primary" disabled={busy}>{busy ? '作成中…' : '作る'}</button>
        <p className="small muted">作ると、教室用・講師用・生徒用のコードができます。教室を開いて「アカウント」タブで見られます。</p>
      </form>
    </div>
  );
}
