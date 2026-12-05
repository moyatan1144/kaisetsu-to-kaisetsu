// AI の答え(簡単な Markdown)を表示する。### 見出し・箇条書き・> 赤ペンのひと言・**太字** だけを扱い、
// 文章の中の数式は MathText で表示する。HTML として読み込まないので、答えに何が書かれていても安全。
import { Fragment } from "react";
import { MathText } from "./MathText";
import { bigFractions } from "@/lib/text";

/** **太字** を分けて、残りは数式入りの文章として出す */
function Inline({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <strong key={i}>
            <MathText text={p} />
          </strong>
        ) : p ? (
          <MathText key={i} text={p} />
        ) : null,
      )}
    </>
  );
}

type Node = { kind: "h" | "q" | "p"; text: string } | { kind: "ul" | "ol"; items: string[] };

function parse(src: string): Node[] {
  const out: Node[] = [];
  let para: string[] = [];
  let inMath = false; // $$ ... $$ が複数行にわたるとき
  const flush = () => {
    if (para.length) out.push({ kind: "p", text: para.join("\n") });
    para = [];
  };
  for (const raw of src.replace(/\r/g, "").split("\n")) {
    const line = raw.trimEnd();
    if (inMath || (line.match(/\$\$/g)?.length ?? 0) % 2 === 1) {
      para.push(line);
      if ((line.match(/\$\$/g)?.length ?? 0) % 2 === 1) inMath = !inMath;
      continue;
    }
    let m;
    const last = out[out.length - 1];
    if (!line.trim()) flush();
    else if ((m = line.match(/^#{1,6}\s+(.*)/))) (flush(), out.push({ kind: "h", text: m[1] }));
    else if ((m = line.match(/^>\s?(.*)/))) (flush(), out.push({ kind: "q", text: m[1] }));
    else if ((m = line.match(/^\s*[-*・]\s+(.*)/))) {
      flush();
      if (last?.kind === "ul" && !para.length) last.items.push(m[1]);
      else out.push({ kind: "ul", items: [m[1]] });
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) {
      flush();
      if (last?.kind === "ol") last.items.push(m[1]);
      else out.push({ kind: "ol", items: [m[1]] });
    } else para.push(line);
  }
  flush();
  return out;
}

export function Markdown({ text, typing = false }: { text: string; typing?: boolean }) {
  return (
    <div className={`md [overflow-wrap:anywhere] ${typing ? "typing" : ""}`}>
      {parse(bigFractions(text)).map((n, i) => (
        <Fragment key={i}>
          {n.kind === "h" && <h3><Inline text={n.text} /></h3>}
          {n.kind === "q" && <blockquote><Inline text={n.text} /></blockquote>}
          {n.kind === "p" && <p><Inline text={n.text} /></p>}
          {n.kind === "ul" && <ul>{n.items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</ul>}
          {n.kind === "ol" && <ol>{n.items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</ol>}
        </Fragment>
      ))}
    </div>
  );
}
