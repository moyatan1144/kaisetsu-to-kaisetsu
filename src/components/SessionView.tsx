// 記録1回分を読むだけで表示する（教室・講師が生徒の記録を見るとき）
import { readable } from '../lib/text';
import type { Session } from '../lib/types';
import { MathText } from './MathText';
import { Markdown } from './Markdown';

export function SessionView({ s }: { s: Session }) {
  const blocks = s.doc[s.mode] || [];
  const picked = new Set(s.request?.picked.map((p) => p.index) ?? s.sel ?? []);
  return (
    <div className="stack">
      <section className="card stack">
        <h2>{s.doc.subject || '（科目なし）'}</h2>
        <p className="small muted">{s.doc.summary}</p>
        <p className="small muted">{new Date(s.createdAt).toLocaleString('ja-JP')}・写真{s.photoCount}枚・{s.level}・{s.mode === 'paragraph' ? '段落ごと' : '意味のまとまり'}</p>
        {s.request?.question && <p className="notice small">生徒の疑問：{s.request.question}</p>}
        <details>
          <summary className="small">ブロック（{blocks.length}個。選んだもの {picked.size}個）</summary>
          <ul className="blocks">
            {blocks.map((b, i) => (
              <li key={i} className={`bk ${picked.has(i) ? 'on' : ''}`}>
                <span className="bk-num">{i + 1}</span>
                <div className="grow">
                  <div className="bk-head">{b.part && <span className="tag gray">{b.part}</span>}{b.label}<span className="small muted">{b.role}</span></div>
                  <MathText text={readable(b.text)} compact className="bk-text" />
                </div>
              </li>
            ))}
          </ul>
        </details>
      </section>
      <section className="card stack">
        <h2>解説の解説（{s.thread.length}回）</h2>
        {s.thread.length === 0 && <p className="small muted">まだ解説を作っていません（ブロックに分けたところまで）。</p>}
        {s.thread.map((t, i) => (
          <div key={i} className="entry">
            <div className="entry-label hand pen">{i > 0 && '追い質問：'}{t.label}</div>
            <Markdown text={t.text} />
            {t.error && <p className="error small">{t.error}</p>}
          </div>
        ))}
      </section>
    </div>
  );
}

/** 一覧に出す見出し */
export const sessionTitle = (s: Session) => s.doc.summary || s.doc.subject || '（題名なし）';
