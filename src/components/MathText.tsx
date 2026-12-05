// 数式入りの文章を表示する。$...$(文の中)と $$...$$(1行に独立)の部分を KaTeX で本物の数式の形にする。
// 数式でない部分は普通の文字として出す(改行もそのまま)。サーバーでも画面側でも使える。
import katex from "katex";
import "katex/contrib/mhchem"; // 化学式 \\ce{H2O} などを書けるようにする
import { repairLatex } from "@/lib/latex";
import { ChemFit } from "./ChemFit";

const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g;

// 1行に独立した式も、画面の幅に収まらないときは = や + のところで折り返せるようにする
// (KaTeX の「1行に独立した式」の形は折り返さないので、文中の式の形に \displaystyle を付けて大きさだけそろえる)。
// それでも収まらない長い式(長い分数など)だけ横に動かせるようにし、端に影を出して続きがあることを分かるようにする。
/** 1行に独立した式を「=」のところでだけ折り返すように、= で区切った各部分を { } でまとめる(かっこの中の + では折り返さない) */
function groupAtEquals(tex: string) {
  if (/\\begin|\\\\/.test(tex)) return tex; // 自分で行を分けている式はそのまま
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < tex.length; i++) {
    const c = tex[i];
    if (c === "\\") i++; // \{ などは数えない
    else if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === "=" && depth === 0) {
      parts.push(tex.slice(start, i));
      start = i + 1;
    }
  }
  if (parts.length === 0) return tex;
  parts.push(tex.slice(start));
  return parts.map((p) => `{${p.trim()}}`).join(" = ");
}

// 数式の外の文章の書き方(国語):
//   __傍線部__ … 下線
//   {ク}       … 漢文の送り仮名(カタカナ)。小さく上に
//   [レ] [一] [上レ] など … 漢文の返り点。小さく下に
const RICH = /__([^_\n]+?)__|\{([ァ-ヶー]+)\}|\[((?:[一二三四上中下甲乙丙丁天地人]レ?)|レ)\]/g;

/** 数式でない部分の文章を、傍線・送り仮名・返り点の形にする */
function plainText(text: string, keyBase: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(RICH)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = `${keyBase}-${i++}`;
    if (m[1] !== undefined) out.push(<u key={key} className="bousen">{plainText(m[1], key)}</u>);
    else if (m[2] !== undefined) out.push(<span key={key} className="okuri">{m[2]}</span>);
    else out.push(<span key={key} className="kaeri">{m[3]}</span>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** 化学式の外(\ce{} を使っていない式)で書かれた -> や <=> を、矢印の記号にする */
function arrows(tex: string) {
  const fix = (s: string) => s.replace(/<=>|<->/g, "\\rightleftharpoons ").replace(/(?<![<\\-])->/g, "\\rightarrow ");
  // \ce{...} の中は化学式の書き方で矢印になるので、その外だけを直す
  let out = "";
  let i = 0;
  while (i < tex.length) {
    const start = tex.indexOf("\\ce{", i);
    if (start < 0) break;
    out += fix(tex.slice(i, start));
    let depth = 0;
    let j = start + 3;
    for (; j < tex.length; j++) {
      if (tex[j] === "{") depth++;
      else if (tex[j] === "}" && --depth === 0) break;
    }
    out += tex.slice(start, j + 1);
    i = j + 1;
  }
  return out + fix(tex.slice(i));
}

// mhchem の矢印(長いものから順に調べる)
const CHEM_ARROW = /^(<=>>|<<=>|<-->|<=>|<->|->|<-)/;

/** { } や [ ] の対応を見て、start の開きかっこに対応する閉じかっこの位置 */
function closing(s: string, start: number) {
  const open = s[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === open) depth++;
    else if (s[i] === close && --depth === 0) return i;
  }
  return s.length - 1;
}

/**
 * 化学式を含む式を、改行してよいところで「かたまり」に分ける。
 * \ce{A + B -> C + D} は「\ce{A + B}」「\ce{->}\ce{C + D}」に(矢印は右辺と一緒に次の行へ)。
 * \quad のあと(反応式のあとの ΔH など)でも分ける。化学式がなければ null
 */
function chemPieces(tex: string): string[] | null {
  if (!tex.includes("\\ce{")) return null;
  const pieces: string[] = [];
  let cur = "";
  const push = () => {
    if (cur.trim()) pieces.push(cur.trim());
    cur = "";
  };
  for (let i = 0; i < tex.length; ) {
    if (tex.startsWith("\\ce{", i)) {
      const end = closing(tex, i + 3);
      const inner = tex.slice(i + 4, end);
      // 中身を、いちばん外側にある矢印のところで分ける
      let body = "";
      let depth = 0;
      for (let k = 0; k < inner.length; k++) {
        const c = inner[k];
        if (c === "{" || c === "[") depth++;
        else if (c === "}" || c === "]") depth--;
        const arrow = depth === 0 ? inner.slice(k).match(CHEM_ARROW)?.[0] : undefined;
        if (!arrow) {
          body += c;
          continue;
        }
        if (body.trim()) cur += `\\ce{${body.trim()}}`;
        push();
        // 矢印の上下に書く条件 ->[触媒][加熱] も矢印と一緒にする
        let j = k + arrow.length;
        while (inner[j] === "[") j = closing(inner, j) + 1;
        cur = `\\ce{${inner.slice(k, j)}}\\;`; // 矢印のあとに少しすき間
        body = "";
        k = j - 1;
      }
      if (body.trim()) cur += `\\ce{${body.trim()}}`;
      i = end + 1;
    } else if (/^\\q?quad(?![a-zA-Z])/.test(tex.slice(i))) {
      push();
      i += tex.startsWith("\\qquad", i) ? 6 : 5;
    } else if (tex[i] === "\\") {
      cur += tex.slice(i, i + 2);
      i += 2;
    } else {
      cur += tex[i++];
    }
  }
  push();
  return pieces.length ? pieces : null;
}

function render(raw: string, display: boolean) {
  const tex = arrows(raw);
  return katex.renderToString(display ? `\\displaystyle ${groupAtEquals(tex)}` : tex, {
    displayMode: false,
    throwOnError: false,
    strict: "ignore",
    output: "html",
  });
}

// 小問の番号((1) ① など)の前で改行する。「(1)で求めた」のように文の中で使うときは改行しない
// 「傍線部①」「「①」のように、すぐ前が 部・線・かぎかっこのときも改行しない
const SUBQUESTION = /([^\n部線「『])[ 　]*((?:\(|（)[1-9０-９](?:\)|）)|[①-⑳])(?![でのとよかをはがにもへ])/g;
// 「問1」「問 2」「第1問」などの設問の番号の前でも改行する(「問1で求めた」のような文中では改行しない)
const QUESTION_NO = /([^\n])[ 　]*((?:第[0-9０-９一二三四五]+問|問[ 　]?[0-9０-９一二三四五六七八九十]+))(?![でのとよかをはがにもへ0-9０-９])/g;
const ANSWER_LINE = /([^\n])[ 　]*(答え(?=[ 　:：\n]|$)|【答え】)/g;
// 【図・グラフの読み取り】などの見出しの前でも改行する
const HEADING = /([^\n])[ 　]*(【[^】\n]{1,20}】)/g;

/** 数式の外の文章だけを整える(数式の中の (1) などは触らない)。数式はいったん印に置き換えてから全体を整える */
function tidyOutsideMath(text: string, fn: (plain: string) => string) {
  const saved: string[] = [];
  const masked = text.replace(MATH, (m) => `\u0000${saved.push(m) - 1}\u0000`);
  return fn(masked).replace(/\u0000(\d+)\u0000/g, (_, i) => saved[Number(i)]);
}

/**
 * compact: 問題文・類題など短い文章向け。空行をなくし、小問(1)(2)・「答え」の前で改行する
 */
export function MathText({ text: raw, className = "", compact = false }: { text: string; className?: string; compact?: boolean }) {
  // 前に壊れて保存された数式(\frac が「(改ページ)rac」になったもの など)も直して表示する
  let text = repairLatex(raw)
    .replace(/[ \t]+\n/g, "\n")
    .replace(compact ? /\n{2,}/g : /\n{3,}/g, compact ? "\n" : "\n\n")
    .trim();
  if (compact) {
    text = tidyOutsideMath(text, (plain) =>
      plain
        .replace(HEADING, "$1\n$2")
        .replace(ANSWER_LINE, "$1\n$2")
        .replace(QUESTION_NO, "$1\n$2")
        .replace(SUBQUESTION, "$1\n$2"),
    );
  }
  const parts: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(MATH)) {
    const display = m[1] !== undefined || m[2] !== undefined;
    // 1行に独立した式は前後に余白が付くので、その前後の改行を1つずつ減らす
    let before = text.slice(last, m.index);
    if (display) before = before.replace(/\n[ \t]*$/, "");
    if (before) parts.push(...plainText(before.replace(/\$\$/g, ""), `t${key++}`));
    const tex = (m[1] ?? m[2] ?? m[3] ?? m[4]).trim();
    const chem = chemPieces(tex);
    if (chem) {
      // 化学反応式は、矢印の前でだけ改行し、収まらなければ小さくして枠に収める
      parts.push(<ChemFit key={key++} display={display} pieces={chem.map((p) => render(p, display))} />);
    } else parts.push(
      <span
        key={key++}
        className={display ? "math-block my-1 block text-center" : ""}
        dangerouslySetInnerHTML={{ __html: render(tex, display) }}
      />,
    );
    last = m.index + m[0].length;
    if (display && text[last] === "\n") last += 1;
  }
  if (last < text.length) parts.push(...plainText(text.slice(last).replace(/\$\$/g, ""), `t${key++}`));
  return <span className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${className}`}>{parts}</span>;
}
