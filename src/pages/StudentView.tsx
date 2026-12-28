// 教室・講師・管理者：1人の生徒の記録（解説の解説）を見る。見るだけ
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { getSession, listSessions } from '../lib/db';
import type { Session, UserDoc } from '../lib/types';
import { SessionView, sessionTitle } from '../components/SessionView';
import { when } from './Classroom';

export default function StudentView({ base }: { base: string }) {
  const { uid = '', sid = '' } = useParams();
  const [u, setU] = useState<UserDoc | null>(null);
  const [list, setList] = useState<Session[] | null>(null);
  const [one, setOne] = useState<Session | null>(null);
  const [msg, setMsg] = useState('');
  const fail = (e: any) => setMsg(`読み込めませんでした（${e?.code ?? e?.message}）`);
  useEffect(() => { getDoc(doc(db, 'users', uid)).then((s) => setU(s.exists() ? ({ ...(s.data() as UserDoc), uid }) : null)).catch(fail); }, [uid]);
  useEffect(() => {
    setOne(null);
    if (sid) getSession(uid, sid).then(setOne).catch(fail);
    else listSessions(uid).then(setList).catch(fail);
  }, [uid, sid]);

  return (
    <div className="stack">
      <Link to={sid ? `${base}/student/${uid}` : base} className="link small">‹ {sid ? '記録の一覧' : '生徒の一覧'}</Link>
      <h1>{u?.displayName ?? '…'}</h1>
      {u && <p className="small muted">写真 {u.usage?.sessions ?? 0}回・解説 {u.usage?.explains ?? 0}回・最後に使った日時：{when(u.usage?.lastUsedAt)}</p>}
      {msg && <p className="error">{msg}</p>}
      {sid ? (one ? <SessionView s={one} /> : !msg && <p className="muted">読み込み中…</p>) : list === null ? (!msg && <p className="muted">読み込み中…</p>) : list.length === 0 ? (
        <p className="notice">まだ記録がありません。</p>
      ) : (
        <ul className="list">
          {list.map((s) => (
            <li key={s.id}>
              <Link to={`${base}/student/${uid}/s/${s.id}`} className="row between">
                <span className="grow"><b>{sessionTitle(s)}</b><br /><span className="small muted">{when(s.updatedAt)}・{s.doc.subject}</span></span>
                <span className="small nowrap">解説 {s.thread.length}回 ›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
