// 1つの教室の画面。教室・講師は自分の教室、管理者はどの教室も開ける（base は生徒のページへのリンクの頭）
// 一ア当九(photo-quiz-app)の src/pages/Admin.tsx と同じ並び（上にタブ、生徒の一覧、「アカウント」タブにコード）
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getClassroom, watchStudents } from '../lib/db';
import type { UserDoc } from '../lib/types';
import { useAuth } from '../auth';
import ClassroomMembers from '../components/ClassroomMembers';

type Tab = 'recent' | 'students' | 'staff';
const WEEK = 7 * 864e5;
export const when = (t?: number) => (t ? new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '－');

export default function Classroom({ cid, base }: { cid: string; base: string }) {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<Tab>('recent');
  const [students, setStudents] = useState<UserDoc[]>([]);
  const [name, setName] = useState('');
  useEffect(() => { getClassroom(cid).then((c) => setName(c?.name ?? '')).catch(() => {}); }, [cid]);
  useEffect(() => watchStudents(cid, setStudents), [cid]);

  const recent = useMemo(
    () => students.filter((u) => (u.usage?.lastUsedAt ?? 0) > Date.now() - WEEK).sort((a, b) => (b.usage?.lastUsedAt ?? 0) - (a.usage?.lastUsedAt ?? 0)),
    [students],
  );
  const row = (u: UserDoc) => (
    <li key={u.uid}>
      <Link to={`${base}/student/${u.uid}`} className="row between">
        <span><b>{u.displayName}</b><br /><span className="small muted">最後に使った日時：{when(u.usage?.lastUsedAt)}</span></span>
        <span className="small nowrap">写真 {u.usage?.sessions ?? 0}回・解説 {u.usage?.explains ?? 0}回 ›</span>
      </Link>
    </li>
  );

  return (
    <div className="stack">
      <h1>{name || '教室'}</h1>
      <div className="seg tabs">
        <button className={tab === 'recent' ? 'on' : ''} onClick={() => setTab('recent')}>この1週間{recent.length ? `(${recent.length})` : ''}</button>
        <button className={tab === 'students' ? 'on' : ''} onClick={() => setTab('students')}>全生徒({students.length})</button>
        {isAdmin && <button className={tab === 'staff' ? 'on' : ''} onClick={() => setTab('staff')}>アカウント</button>}
      </div>

      {tab === 'recent' && (
        recent.length ? <ul className="list">{recent.map(row)}</ul>
          : <p className="notice">この1週間に使った生徒はいません。</p>
      )}
      {tab === 'students' && (
        students.length ? <ul className="list">{students.map(row)}</ul>
          : <p className="notice">まだ生徒がいません。{isAdmin ? '「アカウント」タブの生徒用コードを生徒に伝えてください。' : '教室の方に生徒用コードを聞いてください。'}</p>
      )}
      {tab === 'staff' && isAdmin && <ClassroomMembers cid={cid} />}
    </div>
  );
}
