"use client";
// 解説の解説: 写真を入れる → ブロックに分ける → 分からないブロックを選ぶ → 解説の解説(追い質問もできる)
// 写真はサーバーに保存しない。分けた結果と解説は、このブラウザ(localStorage)にだけ残す。
import { Fragment, useEffect, useRef, useState } from "react";
import type { Block, SplitResult } from "@/lib/ai/types";
import { DEPTHS, LEVELS } from "@/lib/prompts";
import { FEATURES, MAX_PHOTOS } from "@/lib/features";
import { MathText } from "./MathText";
import { readable } from "@/lib/text";
import { Markdown } from "./Markdown";
import { SAMPLE_ANSWER, SAMPLE_DOC } from "./sample";

type Photo = { blob: Blob; url: string };
type Doc = SplitResult & { sample?: boolean };
type Mode = "semantic" | "paragraph";
/** 解説1回分。ask は追い質問のときに AI へ送った文 */
type Entry = { label: string; ask?: string; text: string; sample?: boolean; error?: string; request?: object };

const STORE = "kk2";
const ERROR_MARK = "\u0000ERROR:";
const QUICK = [
  ["もっと噛み砕いて", "もっと噛み砕いて、中学生にも分かる言葉で説明し直して。"],
  ["図でイメージ", "この部分を図やイメージで説明して(文章で図の描き方を指示して)。"],
  ["類題を1問", "今の理解を確かめる類題を1問出して。答えは最後に「### 解答」見出しの下に書いて。"],
  ["どう気づけばいい？", "この行間に自分で気づくには、問題のどこに注目すればよかった？着眼点を教えて。"],
] as const;

/** 写真を長い辺 1800px の JPEG に縮める(送る量を減らす) */
function shrink(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1800 / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("写真を読み込めませんでした"))), "image/jpeg", 0.85);
    };
    im.onerror = () => reject(new Error("写真を読み込めませんでした"));
    im.src = url;
  });
}

async function errorOf(r: Response) {
  try {
    return (await r.json()).error || `エラー(${r.status})`;
  } catch {
    return `エラー(${r.status})`;
  }
}

export function KaisetsuApp() {
  const [photos, setPhotos] = useState<{ q: Photo[]; a: Photo[] }>({ q: [], a: [] });
  const [status, setStatus] = useState<{ needCode: boolean; ai: string } | null>(null);
  const [code, setCode] = useState("");
  const [editCode, setEditCode] = useState(false);
  const [doc, setDoc] = useState<Doc>(SAMPLE_DOC);
  const [mode, setMode] = useState<Mode>("semantic");
  const [sel, setSel] = useState<number[]>([2]);
  const [question, setQuestion] = useState("");
  const [level, setLevel] = useState<string>(LEVELS[1]);
  const [depth, setDepth] = useState<keyof typeof DEPTHS>("2");
  const [thread, setThread] = useState<Entry[]>([{ label: "[3]3つの条件「なぜ軸と f(0) の条件も要るの？」", text: SAMPLE_ANSWER, sample: true }]);
  const [splitMsg, setSplitMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState<"" | "split" | "explain">("");
  const [follow, setFollow] = useState("");
  const [copied, setCopied] = useState("");
  const abort = useRef<AbortController | null>(null);
  const loaded = useRef(false);
  const outRef = useRef<HTMLElement>(null);

  // 前回の続き(このブラウザに残したもの)を読み込む
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || "null");
      if (s?.doc) {
        setDoc(s.doc);
        setMode(s.mode || "semantic");
        setSel(s.sel || []);
        setThread(s.thread || []);
      }
      if (s) {
        setQuestion(s.question || "");
        setCode(s.code || "");
        if (s.level) setLevel(s.level);
        if (s.depth) setDepth(s.depth);
      }
    } catch {}
    // 先生が配るリンク(…/?k=合言葉)から開いたら、合言葉を覚えてアドレスからは消す
    const k = new URLSearchParams(location.search).get("k");
    if (k) {
      setCode(k);
      history.replaceState(null, "", location.pathname);
    }
    loaded.current = true;
    fetch("/api/status", { cache: "no-store" })
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ needCode: false, ai: "none" }));
  }, []);
  useEffect(() => {
    if (!loaded.current || busy) return;
    try {
      localStorage.setItem(STORE, JSON.stringify({ doc, mode, sel, thread, question, code, level, depth }));
    } catch {}
  }, [doc, mode, sel, thread, question, code, level, depth, busy]);

  const all = [...photos.q, ...photos.a];
  const blocks: Block[] = doc[mode] || [];
  const aiReady = status && status.ai !== "none";

  const [photoMsg, setPhotoMsg] = useState("");
  async function addFiles(k: "q" | "a", files: FileList | null) {
    const added: Photo[] = [];
    const room = MAX_PHOTOS - all.length;
    const list = Array.from(files || []).filter((f) => f.type.startsWith("image/"));
    setPhotoMsg(list.length > room ? `写真は${MAX_PHOTOS}枚までです。${room > 0 ? `先の${room}枚だけ入れました。` : "いらない写真を×で消してください。"}` : "");
    for (const f of list.slice(0, Math.max(room, 0))) {
      try {
        const blob = await shrink(f);
        added.push({ blob, url: URL.createObjectURL(blob) });
      } catch {}
    }
    setPhotos((p) => ({ ...p, [k]: [...p[k], ...added] }));
  }
  function removePhoto(k: "q" | "a", i: number) {
    setPhotos((p) => {
      URL.revokeObjectURL(p[k][i].url);
      return { ...p, [k]: p[k].filter((_, j) => j !== i) };
    });
  }
  const formWith = (fd: FormData) => {
    fd.append("code", code.trim());
    all.forEach((p, i) => fd.append("photos", p.blob, `photo${i + 1}.jpg`));
    return fd;
  };

  async function split() {
    if (busy || !all.length) return;
    setBusy("split");
    setSplitMsg({ text: "写真を読み取ってブロックに分けています…" });
    try {
      const fd = formWith(new FormData());
      fd.append("nq", String(photos.q.length)); // 問題の写真の枚数(欄を分けていないときは 0)
      const r = await fetch("/api/split", { method: "POST", body: fd });
      if (r.status === 401) setEditCode(true);
      if (!r.ok) throw new Error(await errorOf(r));
      const { doc: d } = await r.json();
      setDoc(d);
      setMode("semantic");
      setSel([]);
      setThread([]);
      setSplitMsg({ text: "分けました。分からないブロックを選んでください。" });
    } catch (e) {
      setSplitMsg({ text: e instanceof Error ? e.message : String(e), error: true });
    }
    setBusy("");
  }

  /** AI に解説を頼む。prev はこれまでの解説、ask は追い質問(最初の1回は無し) */
  async function explain(prev: Entry[], entry: Entry) {
    if (busy) return;
    setBusy("explain");
    // 最初の依頼文はサーバーで作る。ここで送るのは、そのあとのやり取り
    const turns = prev.flatMap((t, i) => [
      ...(i > 0 ? [{ role: "user", text: t.ask || t.label }] : []),
      { role: "model", text: t.text },
    ]);
    if (entry.ask) turns.push({ role: "user", text: entry.ask });
    const fd = formWith(new FormData());
    // 追い質問でも、最初に選んだブロック・疑問・学年をそのまま使う
    fd.append("request", JSON.stringify((prev[0] ?? entry).request));
    fd.append("turns", JSON.stringify(turns));
    let text = "";
    const show = (patch: Partial<Entry>) => setThread([...prev, { ...entry, text, ...patch }]);
    show({});
    abort.current = new AbortController();
    try {
      const r = await fetch("/api/explain", { method: "POST", body: fd, signal: abort.current.signal });
      if (!r.ok || !r.body) throw new Error(await errorOf(r));
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let last = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        if (Date.now() - last > 120) {
          last = Date.now();
          show({});
        }
      }
      const at = text.indexOf(ERROR_MARK);
      if (at >= 0) show({ text: text.slice(0, at), error: text.slice(at + ERROR_MARK.length) });
      else show({});
    } catch (e) {
      show({ error: abort.current?.signal.aborted ? "止めました。" : e instanceof Error ? e.message : String(e) });
    }
    setBusy("");
  }

  function start() {
    const picked = [...sel].sort((a, b) => a - b).filter((i) => blocks[i]);
    if (!picked.length && !question.trim()) return;
    const label = picked.map((i) => `[${i + 1}]${blocks[i].label}`).join("・") + (question.trim() ? `「${question.trim()}」` : "");
    const request = {
      doc,
      picked: picked.map((index) => ({ index, block: blocks[index] })),
      question: question.trim(),
      level,
      depth,
    };
    explain([], { label, text: "", request });
    if (window.matchMedia("(max-width: 900px)").matches) outRef.current?.scrollIntoView({ behavior: "smooth" });
  }
  function ask(label: string, text: string) {
    const prev = thread.filter((t) => t.text);
    if (!prev.length || prev[0].sample || !prev[0].request) return;
    explain(prev, { label, ask: text, text: "" });
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(thread.map((t) => `■ ${t.label}\n${t.text}`).join("\n\n"));
      setCopied("コピーしました");
    } catch {
      setCopied("コピーできませんでした");
    }
    setTimeout(() => setCopied(""), 1500);
  }
  const toggle = (i: number) => setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));
  const canFollow = thread.length > 0 && !thread[0].sample && !!thread[0].text && !!thread[0].request;

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-10 sm:px-[4vw]">
      <header className="pt-8 pb-4">
        <h1 className="text-[clamp(32px,5vw,48px)] leading-none font-bold">
          解説の<span className="font-hand text-pen">解説</span>
        </h1>
        <p className="mt-2 max-w-[60ch] text-sub">解説の「行間」を埋めます。{FEATURES.problemPhotos ? "問題と解説" : "解説"}の写真を撮る → ブロックに分ける → 分からないところを選ぶ、の3ステップ。</p>
      </header>

      <section className="card">
        <Step n={1}>写真を入れる</Step>
        <div className={`grid grid-cols-1 gap-3.5 ${FEATURES.problemPhotos ? "sm:grid-cols-2" : ""}`}>
          {(FEATURES.problemPhotos ? (["q", "a"] as const) : (["a"] as const)).map((k) => {
            const name = !FEATURES.problemPhotos ? "写真" : k === "q" ? "問題" : "解説";
            const full = all.length >= MAX_PHOTOS;
            return (
              <div
                key={k}
                className="flex min-h-36 flex-col gap-2.5 rounded-xl border-2 border-dashed border-line p-3.5"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  addFiles(k, e.dataTransfer.files);
                }}
              >
                <h3 className="font-bold">
                  {name}
                  <span className="ml-2 text-sm font-medium text-sub">
                    {all.length}/{MAX_PHOTOS}枚
                  </span>
                </h3>
                <p className="text-sm text-sub">
                  {!FEATURES.problemPhotos
                    ? `解説・解答の写真を入れてください(${MAX_PHOTOS}枚まで。続きものは順番に)`
                    : k === "q"
                      ? "問題文の写真"
                      : "解説・解答の写真(問題と同じ写真ならこちらは空でOK)"}
                </p>
                <div className="flex flex-wrap gap-2">
                  {photos[k].map((p, i) => (
                    <div key={p.url} className="relative size-21 overflow-hidden rounded-lg border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt={`${name}${i + 1}`} className="size-full object-cover" />
                      <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1.5 text-xs text-white">{i + 1}</span>
                      <button aria-label="削除" onClick={() => removePhoto(k, i)} className="absolute top-0.5 right-0.5 size-6.5 rounded-full bg-black/60 text-sm text-white">
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {/* スマホでは capture を付けるとカメラが直接開く(1枚ずつ)。アルバムからはまとめて選べるよう別のボタンにする */}
                  {[
                    ["📷 撮る", true],
                    ["🖼 アルバムから選ぶ", false],
                  ].map(([label, camera]) => (
                    <label key={String(label)} className={`btn text-[15px] ${full ? "pointer-events-none opacity-50" : ""}`} aria-disabled={full}>
                      {label}
                      <input
                        type="file"
                        accept="image/*"
                        {...(camera ? { capture: "environment" as const } : { multiple: true })}
                        disabled={full}
                        className="sr-only"
                        onChange={(e) => {
                          addFiles(k, e.target.files);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        {photoMsg && <p className="mt-2 text-sm text-pen">{photoMsg}</p>}
        {status?.needCode &&
          (code && !editCode ? (
            <p className="mt-3.5 text-sm text-sub">
              合言葉はこの端末に保存済みです。
              <button className="ml-1 underline" onClick={() => setEditCode(true)}>
                変更
              </button>
            </p>
          ) : (
            <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
              <label htmlFor="code" className="font-bold">
                合言葉
              </label>
              <input id="code" className="field max-w-60" autoComplete="off" placeholder="先生から聞いた合言葉" value={code} onChange={(e) => setCode(e.target.value)} onBlur={() => code && setEditCode(false)} />
              <span className="text-sm text-sub">一度入れれば、次からは要りません</span>
            </div>
          ))}
        <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
          <button className="btn btn-pen" disabled={!all.length || !!busy || !aiReady} onClick={split}>
            ブロックに分ける
          </button>
          <span className={`text-sm ${splitMsg?.error ? "text-pen" : "text-sub"} ${busy === "split" ? "typing" : ""}`}>
            {splitMsg?.text ??
              (!status ? "" : !aiReady ? "AIに接続できません。時間をおいて開き直してください。" : all.length ? `${all.length}枚の写真。AIが文字を読み取ってブロックに分けます。` : "写真を1枚以上入れてください。")}
            {status?.ai === "mock" && "(いまは仮のAIで動いています)"}
          </span>
        </div>
      </section>

      <main className="mt-5 grid grid-cols-1 items-start gap-5 min-[901px]:grid-cols-[5fr_6fr]">
        <section className="card">
          <Step n={2}>分からないブロックを選ぶ</Step>
          <p className="-mt-1 mb-2.5 text-sm text-sub">
            {doc.sample && <span className="mr-1 rounded-full bg-yellow-100 px-2 py-0.5 text-xs">サンプル</span>}
            {[doc.subject, doc.summary].filter(Boolean).join("|")}
          </p>
          <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="分け方">
            {(
              [
                ["semantic", "意味のまとまり"],
                ["paragraph", "段落ごと"],
              ] as const
            ).map(([m, name]) => (
              <button
                key={m}
                aria-pressed={mode === m}
                className={`btn rounded-full text-[15px] ${mode === m ? "border-ink bg-ink text-white" : ""}`}
                onClick={() => {
                  if (mode !== m) {
                    setMode(m);
                    setSel([]);
                  }
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <ul className="grid gap-2.5">
            {blocks.length === 0 && <li className="py-8 text-center text-sub">ブロックがありません</li>}
            {blocks.map((b, i) => {
              const on = sel.includes(i);
              // 小問が変わるところに見出しを出す
              const head = b.part && b.part !== blocks[i - 1]?.part ? b.part : "";
              return (
                <Fragment key={i}>
                {head && (
                  <li role="presentation" className="mt-2 flex items-center gap-2 text-[15px] font-bold first:mt-0">
                    <span className="rounded-md bg-ink px-2 py-0.5 text-white">{head}</span>
                    <span className="h-px flex-1 bg-line" />
                  </li>
                )}
                <li
                  role="checkbox"
                  aria-checked={on}
                  tabIndex={0}
                  onClick={() => toggle(i)}
                  onKeyDown={(e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      toggle(i);
                    }
                  }}
                  className={`grid cursor-pointer grid-cols-[34px_minmax(0,1fr)] gap-2.5 rounded-xl border p-3 ${on ? "border-pen bg-pen-soft" : "border-line bg-white hover:border-sub"}`}
                >
                  <span className={`grid size-7.5 place-items-center rounded-md border-2 text-sm font-bold ${on ? "border-pen bg-pen text-white" : "border-line"}`}>{i + 1}</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2 text-[15px] font-bold">
                      {b.label}
                      <span className="text-[13px] font-medium text-sub">{b.role}</span>
                    </div>
                    <MathText text={readable(b.text)} compact className="mt-1 block text-[15px] leading-[1.9]" />
                  </div>
                </li>
                </Fragment>
              );
            })}
          </ul>
          <label htmlFor="q" className="mt-4 mb-1.5 block text-[15px] font-bold">
            どこが・なぜ分からない？(任意)
          </label>
          <textarea
            id="q"
            className="field min-h-19 resize-y"
            placeholder="例:2行目から3行目で、なぜ判別式 D>0 だけでなく軸の条件も要るのか分からない"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="lv" className="mt-3.5 mb-1.5 block text-[15px] font-bold">学年</label>
              <select id="lv" className="field" value={level} onChange={(e) => setLevel(e.target.value)}>
                {LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dp" className="mt-3.5 mb-1.5 block text-[15px] font-bold">詳しさ</label>
              <select id="dp" className="field" value={depth} onChange={(e) => setDepth(e.target.value as keyof typeof DEPTHS)}>
                <option value="1">要点だけ</option>
                <option value="2">ふつう</option>
                <option value="3">とことん</option>
              </select>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button className="btn btn-pen" disabled={!!busy || !aiReady || (!sel.length && !question.trim()) || !!doc.sample} onClick={start}>
              解説の解説を作る
            </button>
            <span className="text-sm text-sub">
              {doc.sample ? "サンプルです。写真を入れて分けると使えます" : sel.length ? `${sel.length}個選択中` : "ブロックを選ぶか、質問を書いてください"}
            </span>
          </div>
        </section>

        <section ref={outRef} className="card min-[901px]:sticky min-[901px]:top-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <Step n={3} flat>解説の解説</Step>
            <div className="flex gap-2">
              {busy === "explain" ? (
                <button className="btn" onClick={() => abort.current?.abort()}>止める</button>
              ) : (
                <>
                  <button className="btn" disabled={!thread.length} onClick={copy}>{copied || "コピー"}</button>
                  <button className="btn" disabled={!thread.length} onClick={() => setThread([])}>消す</button>
                </>
              )}
            </div>
          </div>
          {thread.length === 0 && <p className="py-8 text-center text-sub">左でブロックを選んで「解説の解説を作る」を押すと、ここに赤ペン解説が出ます。</p>}
          {thread.map((t, i) => (
            <div key={i} className="border-t border-dashed border-line py-3.5 first:border-0 first:pt-0">
              <div className="mb-1.5 font-hand text-pen">
                {t.label}
                {t.sample && <span className="ml-1 rounded-full bg-yellow-100 px-2 py-0.5 font-sans text-xs text-ink">サンプル</span>}
              </div>
              <Markdown text={t.text || (busy === "explain" && i === thread.length - 1 ? "考えています" : "")} typing={busy === "explain" && i === thread.length - 1} />
              {t.error && <p className="mt-2 text-sm text-pen">{t.error}</p>}
            </div>
          ))}
          {canFollow && (
            <div>
              <div className="mt-3 flex flex-wrap gap-2">
                {QUICK.map(([label, text]) => (
                  <button key={label} className="btn min-h-10 rounded-full text-sm font-medium" disabled={!!busy} onClick={() => ask(label, text)}>
                    {label}
                  </button>
                ))}
              </div>
              <form
                className="mt-2.5 flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = follow.trim();
                  if (!v) return;
                  setFollow("");
                  ask(v, v);
                }}
              >
                <input className="field flex-[1_1_220px]" placeholder="さらに質問する…" value={follow} onChange={(e) => setFollow(e.target.value)} />
                <button className="btn btn-pen" disabled={!!busy}>送る</button>
              </form>
            </div>
          )}
        </section>
      </main>
      <p className="mt-5 text-sm text-sub">
        写真はAIで読み取るために送信されますが、保存はしません。名前など個人が分かるものは写さないでください。結果はこのブラウザにだけ残ります。AIの説明は誤ることがあります。気になったら先生に確認しよう。
      </p>
    </div>
  );
}

function Step({ n, children, flat = false }: { n: number; children: React.ReactNode; flat?: boolean }) {
  return (
    <h2 className={`flex items-center gap-2.5 text-xl font-bold ${flat ? "" : "mb-3"}`}>
      <b className="grid size-7 flex-none place-items-center rounded-full bg-ink text-sm text-white">{n}</b>
      {children}
    </h2>
  );
}
