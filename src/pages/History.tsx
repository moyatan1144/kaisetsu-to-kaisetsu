// 生徒：これまでの「解説の解説」の一覧。開くと続きから（追い質問もできる）
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { deleteSession, listSessions } from '../lib/db';
import type { Session } from '../lib/types';
import { sessionTitle } from '../components/SessionView';

export default function History() {
  const { user } = useAuth();
  const [list, setList] = useState<Session[] | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { listSessions(user!.uid).then(setList).catch((e) => setMsg(`読み込めませんでした（${e?.code ?? e?.message}）`)); }, []);

  async function remove(s: Session) {
    if (!confirm(`「${sessionTitle(s)}」の記録を消しますか？\n元に戻せません。`)) return;
    try {
      await deleteSession(user!.uid, s.id);
      setList((l) => l?.filter((x) => x.id !== s.id) ?? null);
    } catch (e: any) {
      setMsg(`消せませんでした（${e?.code ?? e?.message}）`);
    }
  }

  return (
    <div className="stack">
      <h1>履歴</h1>
      {msg && <p className="error">{msg}</p>}
      {list === null ? <p className="muted">読み込み中…</p> : list.length === 0 ? (
        <p className="notice">まだありません。「解説」で写真を入れてブロックに分けると、ここに残ります。</p>
      ) : (
        <ul className="list">
          {list.map((s) => (
            <li key={s.id} className="row between">
              <Link to={`/s/${s.id}`} className="grow">
                <b>{sessionTitle(s)}</b>
                <br />
                <span className="small muted">{new Date(s.updatedAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}・{s.doc.subject}・解説{s.thread.length}回</span>
              </Link>
              <button className="link small muted" onClick={() => remove(s)}>消す</button>
            </li>
          ))}
        </ul>
      )}
      <p className="small muted">新しい順に50件まで表示します。写真は残りません（文字だけ）。</p>
    </div>
  );
}
