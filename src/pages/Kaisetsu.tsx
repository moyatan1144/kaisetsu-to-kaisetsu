// 解説の解説（生徒のメイン画面）: 写真を入れる → ブロックに分ける → 分からないブロックを選ぶ → 解説の解説（追い質問もできる）
// 写真はどこにも保存しない（AI に送るだけ）。分けた結果・解説・追い質問は、ログインしたアカウントに保存する（users/{uid}/sessions）
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { getAI, aiMode, type Block, type Image, type Turn } from '../lib/ai';
import { DEPTHS, LEVELS, explainPrompt, type ExplainRequest } from '../lib/prompts';
import { FEATURES, MAX_PHOTOS } from '../lib/features';
import { createSession, getSession, saveSession } from '../lib/db';
import { shrink, toBase64 } from '../lib/image';
import { normalizeDoc } from '../lib/split';
import { dropPreamble, readable } from '../lib/text';
import type { Entry, Mode } from '../lib/types';
import type { SplitResult } from '../lib/ai/types';
import { MathText } from '../components/MathText';
import { Markdown } from '../components/Markdown';
import { SAMPLE_ANSWER, SAMPLE_DOC } from '../components/sample';

type Photo = { blob: Blob; url: string };
type Doc = SplitResult & { sample?: boolean };

const QUICK = [
  ['もっと噛み砕いて', 'もっと噛み砕いて、中学生にも分かる言葉で説明し直して。'],
  ['図でイメージ', 'この部分を図やイメージで説明して(文章で図の描き方を指示して)。'],
  ['類題を1問', '今の理解を確かめる類題を1問出して。答えは最後に「### 解答」見出しの下に書いて。'],
  ['どう気づけばいい？', 'この行間に自分で気づくには、問題のどこに注目すればよかった？着眼点を教えて。'],
] as const;

const SAMPLE_THREAD: Entry[] = [{ label: '[3]3つの条件「なぜ軸と f(0) の条件も要るの？」', text: SAMPLE_ANSWER }];
// 学年・詳しさは次も同じものを使うことが多いので、この端末に覚えておく
const PREF = 'kk-pref';

export default function Kaisetsu() {
  const { user } = useAuth();
  const uid = user!.uid;
  const { id = '' } = useParams();
  const nav = useNavigate();
  const pref = (() => { try { return JSON.parse(localStorage.getItem(PREF) || '{}'); } catch { return {}; } })();

  const [photos, setPhotos] = useState<{ q: Photo[]; a: Photo[] }>({ q: [], a: [] });
  const [photoMsg, setPhotoMsg] = useState('');
  const [sid, setSid] = useState('');
  const [loadMsg, setLoadMsg] = useState('');
  const [doc, setDoc] = useState<Doc>(SAMPLE_DOC);
  const [mode, setMode] = useState<Mode>('semantic');
  const [sel, setSel] = useState<number[]>([2]);
  const [question, setQuestion] = useState('');
  const [level, setLevel] = useState<string>(pref.level || LEVELS[1]);
  const [depth, setDepth] = useState<keyof typeof DEPTHS>(pref.depth || '2');
  const [request, setRequest] = useState<ExplainRequest | null>(null);
  const [thread, setThread] = useState<Entry[]>(SAMPLE_THREAD);
  const [splitMsg, setSplitMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState<'' | 'split' | 'explain'>('');
  const [follow, setFollow] = useState('');
  const [copied, setCopied] = useState('');
  const abort = useRef<AbortController | null>(null);
  const outRef = useRef<HTMLElement>(null);

  // 記録を開いた（/s/記録の番号）とき：保存してある内容を読み込む。「新しく」（/）に戻ったら最初の状態にする
  useEffect(() => {
    if (id === sid) return;
    abort.current?.abort();
    setPhotos({ q: [], a: [] });
    setSplitMsg(null);
    setFollow('');
    if (!id) {
      setSid(''); setDoc(SAMPLE_DOC); setMode('semantic'); setSel([2]); setQuestion(''); setRequest(null); setThread(SAMPLE_THREAD);
      return;
    }
    setLoadMsg('読み込み中…');
    getSession(uid, id)
      .then((s) => {
        if (!s) return setLoadMsg('この記録は見つかりませんでした（消した可能性があります）。');
        setSid(id); setDoc(s.doc); setMode(s.mode || 'semantic'); setSel(s.sel || []); setQuestion(s.question || '');
        if (s.level) setLevel(s.level);
        if (s.depth) setDepth(s.depth as keyof typeof DEPTHS);
        setRequest(s.request ?? null); setThread(s.thread || []);
        setLoadMsg('');
      })
      .catch((e) => setLoadMsg(`読み込めませんでした（${e?.code ?? e?.message}）。電波の良いところでもう一度開いてください。`));
  }, [id]);

  useEffect(() => { localStorage.setItem(PREF, JSON.stringify({ level, depth })); }, [level, depth]);

  const all = [...photos.q, ...photos.a];
  const blocks: Block[] = doc[mode] || [];
  const isSample = !!doc.sample;

  async function addFiles(k: 'q' | 'a', files: FileList | null) {
    const added: Photo[] = [];
    const room = MAX_PHOTOS - all.length;
    const list = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
    setPhotoMsg(list.length > room ? `写真は${MAX_PHOTOS}枚までです。${room > 0 ? `先の${room}枚だけ入れました。` : 'いらない写真を×で消してください。'}` : '');
    for (const f of list.slice(0, Math.max(room, 0))) {
      try {
        const blob = await shrink(f);
        added.push({ blob, url: URL.createObjectURL(blob) });
      } catch {}
    }
    setPhotos((p) => ({ ...p, [k]: [...p[k], ...added] }));
  }
  function removePhoto(k: 'q' | 'a', i: number) {
    setPhotos((p) => {
      URL.revokeObjectURL(p[k][i].url);
      return { ...p, [k]: p[k].filter((_, j) => j !== i) };
    });
  }
  const images = async (): Promise<Image[]> =>
    Promise.all(all.map(async (p) => ({ type: 'image/jpeg', data: await toBase64(p.blob) })));

  async function split() {
    if (busy || !all.length) return;
    setBusy('split');
    setSplitMsg({ text: '写真を読み取ってブロックに分けています…' });
    try {
      const d = normalizeDoc(await (await getAI()).split(await images(), photos.q.length));
      if (!d.semantic.length && !d.paragraph.length) throw new Error('写真から文字を読み取れませんでした。明るいところで、紙全体が入るように撮り直してください。');
      setDoc(d); setMode('semantic'); setSel([]); setRequest(null); setThread([]);
      setSplitMsg({ text: '分けました。分からないブロックを選んでください。' });
      // 記録を作って、アドレスをその記録にする（読み込み直しても続きから）
      try {
        const nid = await createSession(uid, { photoCount: all.length, doc: d, mode: 'semantic', sel: [], question, level, depth, request: null, thread: [] });
        setSid(nid);
        nav(`/s/${nid}`, { replace: true });
      } catch (e: any) {
        setSplitMsg({ text: `分けましたが、記録を保存できませんでした（${e?.code ?? e?.message}）。このまま使えます。`, error: true });
      }
    } catch (e) {
      setSplitMsg({ text: e instanceof Error ? e.message : String(e), error: true });
    }
    setBusy('');
  }

  /** AI に解説を頼む。prev はこれまでの解説、entry は今回の分（ask は追い質問。最初の1回は無し） */
  async function explain(prev: Entry[], entry: Entry, req: ExplainRequest) {
    if (busy) return;
    setBusy('explain');
    const turns: Turn[] = prev.flatMap((t, i) => [
      ...(i > 0 ? [{ role: 'user' as const, text: t.ask || t.label }] : []),
      { role: 'model' as const, text: t.text },
    ]);
    if (entry.ask) turns.push({ role: 'user', text: entry.ask });
    let text = '';
    let error = '';
    const show = (patch: Partial<Entry> = {}) => setThread([...prev, { ...entry, text, ...patch }]);
    show();
    const ctrl = (abort.current = new AbortController());
    try {
      // 写真は、この画面で入れたものがあるときだけ一緒に送る（履歴から開いたときは文字だけで続ける）
      const stream = (await getAI()).explain(explainPrompt(req), turns.slice(-20), await images(), ctrl.signal);
      let last = 0;
      // 最初の答えは「### この解説が飛ばしていること」から始まる決まり。その前に挨拶などが付いたら落とす
      for await (const t of turns.length ? stream : dropPreamble(stream)) {
        text += t;
        if (Date.now() - last > 120) { last = Date.now(); show(); }
      }
    } catch (e) {
      error = ctrl.signal.aborted ? '止めました。' : e instanceof Error ? e.message : String(e);
    }
    const done: Entry = { ...entry, text, at: Date.now(), ...(error ? { error } : {}) };
    const next = [...prev, done];
    setThread(next);
    setBusy('');
    if (sid && text) {
      saveSession(uid, sid, { thread: next, sel, question, level, depth, mode, request: req }, true)
        .catch((e) => setThread([...prev, { ...done, error: `${done.error ? done.error + ' ' : ''}（記録に保存できませんでした: ${e?.code ?? e?.message}）` }]));
    }
  }

  function start() {
    const picked = [...sel].sort((a, b) => a - b).filter((i) => blocks[i]);
    if (!picked.length && !question.trim()) return;
    const label = picked.map((i) => `[${i + 1}]${blocks[i].label}`).join('・') + (question.trim() ? `「${question.trim()}」` : '');
    const req: ExplainRequest = { doc, picked: picked.map((index) => ({ index, block: blocks[index] })), question: question.trim(), level, depth };
    setRequest(req);
    explain([], { label, text: '' }, req);
    outRef.current?.scrollIntoView({ behavior: 'smooth' });
  }
  function ask(label: string, text: string) {
    const prev = thread.filter((t) => t.text);
    if (!prev.length || !request) return;
    explain(prev, { label, ask: text, text: '' }, request);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(thread.map((t) => `■ ${t.label}\n${t.text}`).join('\n\n'));
      setCopied('コピーしました');
    } catch {
      setCopied('コピーできませんでした');
    }
    setTimeout(() => setCopied(''), 1500);
  }
  const toggle = (i: number) => {
    const next = sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i];
    setSel(next);
  };
  const canFollow = !isSample && thread.length > 0 && !!thread[0].text && !!request;

  if (loadMsg) return <p className="center muted">{loadMsg}</p>;

  return (
    <div className="stack kaisetsu">
      <div className="row between">
        <h1>解説の<span className="pen hand">解説</span></h1>
        {sid && <Link className="btn small-btn" to="/">＋ 新しく</Link>}
      </div>
      {!sid && <p className="small muted">解説の「行間」を埋めます。{FEATURES.problemPhotos ? '問題と解説' : '解説'}の写真を撮る → ブロックに分ける → 分からないところを選ぶ、の3ステップ。</p>}

      {!sid && (
        <section className="card stack">
          <Step n={1}>写真を入れる</Step>
          {(FEATURES.problemPhotos ? (['q', 'a'] as const) : (['a'] as const)).map((k) => {
            const name = !FEATURES.problemPhotos ? '写真' : k === 'q' ? '問題' : '解説';
            const full = all.length >= MAX_PHOTOS;
            return (
              <div key={k} className="stack photo-zone" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(k, e.dataTransfer.files); }}>
                <div className="row between">
                  <b>{name}</b>
                  <span className="small muted">{all.length}/{MAX_PHOTOS}枚</span>
                </div>
                <p className="small muted">
                  {!FEATURES.problemPhotos ? `解説・解答の写真を入れてください（${MAX_PHOTOS}枚まで。続きものは順番に）` : k === 'q' ? '問題文の写真' : '解説・解答の写真（問題と同じ写真ならこちらは空でOK）'}
                </p>
                {photos[k].length > 0 && (
                  <div className="thumbs">
                    {photos[k].map((p, i) => (
                      <div key={p.url} className="thumb">
                        <img src={p.url} alt={`${name}${i + 1}`} />
                        <span className="num">{i + 1}</span>
                        <button aria-label="削除" onClick={() => removePhoto(k, i)}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                {/* スマホでは capture を付けるとカメラが直接開く（1枚ずつ）。アルバムからはまとめて選べるよう別のボタンにする */}
                <div className="pick-btns">
                  {([['📷 撮る', true], ['🖼 アルバムから選ぶ', false]] as const).map(([label, camera]) => (
                    <label key={label} className={`btn ${full ? 'disabled' : ''}`} aria-disabled={full}>
                      {label}
                      <input type="file" accept="image/*" {...(camera ? { capture: 'environment' as const } : { multiple: true })}
                        disabled={full} className="sr-only" onChange={(e) => { addFiles(k, e.target.files); e.target.value = ''; }} />
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
          {photoMsg && <p className="error small">{photoMsg}</p>}
          <button className="btn primary" disabled={!all.length || !!busy} onClick={split}>ブロックに分ける</button>
          <p className={`small ${splitMsg?.error ? 'error' : 'muted'} ${busy === 'split' ? 'typing' : ''}`}>
            {splitMsg?.text ?? (all.length ? `${all.length}枚の写真。AIが文字を読み取ってブロックに分けます。` : '写真を1枚以上入れてください。')}
            {aiMode() === 'mock' && '（いまは仮のAIで動いています）'}
          </p>
        </section>
      )}

      <section className="card stack">
        <Step n={sid ? 1 : 2}>分からないブロックを選ぶ</Step>
        <p className="small muted">
          {isSample && <span className="tag sample">サンプル</span>}
          {[doc.subject, doc.summary].filter(Boolean).join('｜')}
        </p>
        <div className="seg" role="group" aria-label="分け方">
          {([['semantic', '意味のまとまり'], ['paragraph', '段落ごと']] as const).map(([m, name]) => (
            <button key={m} aria-pressed={mode === m} className={mode === m ? 'on' : ''} onClick={() => { if (mode !== m) { setMode(m); setSel([]); } }}>{name}</button>
          ))}
        </div>
        <ul className="blocks">
          {blocks.length === 0 && <li className="center muted">ブロックがありません</li>}
          {blocks.map((b, i) => {
            const on = sel.includes(i);
            // 小問が変わるところに見出しを出す
            const head = b.part && b.part !== blocks[i - 1]?.part ? b.part : '';
            return (
              <Fragment key={i}>
                {head && <li role="presentation" className="part-head"><span>{head}</span><i /></li>}
                <li role="checkbox" aria-checked={on} tabIndex={0} className={`bk ${on ? 'on' : ''}`} onClick={() => toggle(i)}
                  onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(i); } }}>
                  <span className="bk-num">{i + 1}</span>
                  <div className="grow">
                    <div className="bk-head">{b.label}<span className="small muted">{b.role}</span></div>
                    <MathText text={readable(b.text)} compact className="bk-text" />
                  </div>
                </li>
              </Fragment>
            );
          })}
        </ul>
        <label>どこが・なぜ分からない？（任意）
          <textarea rows={3} placeholder="例：2行目から3行目で、なぜ判別式 D>0 だけでなく軸の条件も要るのか分からない" value={question} onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <div className="grid2">
          <label>学年
            <select value={level} onChange={(e) => setLevel(e.target.value)}>
              {LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          <label>詳しさ
            <select value={depth} onChange={(e) => setDepth(e.target.value as keyof typeof DEPTHS)}>
              <option value="1">要点だけ</option>
              <option value="2">ふつう</option>
              <option value="3">とことん</option>
            </select>
          </label>
        </div>
        <button className="btn primary" disabled={!!busy || (!sel.length && !question.trim()) || isSample} onClick={start}>解説の解説を作る</button>
        <p className="small muted">{isSample ? 'サンプルです。写真を入れて分けると使えます' : sel.length ? `${sel.length}個選択中` : 'ブロックを選ぶか、質問を書いてください'}</p>
      </section>

      <section ref={outRef} className="card stack">
        <div className="row between">
          <Step n={sid ? 2 : 3} flat>解説の解説</Step>
          <div className="row">
            {busy === 'explain' ? (
              <button className="btn small-btn" onClick={() => abort.current?.abort()}>止める</button>
            ) : (
              <button className="btn small-btn" disabled={!thread.length || isSample} onClick={copy}>{copied || 'コピー'}</button>
            )}
          </div>
        </div>
        {thread.length === 0 && <p className="center muted small">上でブロックを選んで「解説の解説を作る」を押すと、ここに赤ペン解説が出ます。</p>}
        {thread.map((t, i) => (
          <div key={i} className="entry">
            <div className="entry-label hand pen">{t.label}{isSample && <span className="tag sample">サンプル</span>}</div>
            <Markdown text={t.text || (busy === 'explain' && i === thread.length - 1 ? '考えています' : '')} typing={busy === 'explain' && i === thread.length - 1} />
            {t.error && <p className="error small">{t.error}</p>}
          </div>
        ))}
        {canFollow && (
          <div className="stack">
            <div className="chips">
              {QUICK.map(([label, text]) => <button key={label} disabled={!!busy} onClick={() => ask(label, text)}>{label}</button>)}
            </div>
            <form className="row" onSubmit={(e) => { e.preventDefault(); const v = follow.trim(); if (!v) return; setFollow(''); ask(v, v); }}>
              <input className="grow" placeholder="さらに質問する…" value={follow} onChange={(e) => setFollow(e.target.value)} />
              <button className="btn primary small-btn" disabled={!!busy}>送る</button>
            </form>
          </div>
        )}
      </section>
      <p className="small muted">
        写真はAIで読み取るために送信されますが、保存はしません。名前など個人が分かるものは写さないでください。
        分けた結果と解説は、あなたのアカウントに保存され、「履歴」から見返せます（先生も見られます）。AIの説明は誤ることがあります。気になったら先生に確認しよう。
      </p>
    </div>
  );
}

function Step({ n, children, flat = false }: { n: number; children: React.ReactNode; flat?: boolean }) {
  return (
    <h2 className={`step ${flat ? 'flat' : ''}`}><b>{n}</b>{children}</h2>
  );
}
