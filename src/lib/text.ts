// 写真から読み取った文章を、画面で読みやすくする。
// - 紙面の折り返しでできた改行をつなぐ(文の終わり・式の切れ目・小問番号の前の改行は残す)
// - 分数を大きく(文中の \frac は小さく潰れるので \dfrac に。1/2 のような斜め書きも縦の分数に)

const MATH = /\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g;
// この文字で終わる行は、そこで改行してよい(文の終わり・式だけの行)
const LINE_END = /[。．！？!?:：」』】]$|\$\$$/;
// この形で始まる行は、前の行につなげない(小問番号・箇条・式だけの行・接続の言葉)
const LINE_START = /^(\$\$|[（(][0-9０-９a-zA-Zⅰ-ⅻ]{1,4}[)）]|[①-⑳]|【|[・\-*]\s|答|よって|ゆえに|したがって|∴|∵)/;

export function joinWrapped(text: string) {
  const out: string[] = [];
  let inDisplay = false; // $$ が行をまたいでいる途中
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    const prev = out.length ? out[out.length - 1] : "";
    if (out.length && prev && line && !inDisplay && !LINE_END.test(prev) && !LINE_START.test(line)) {
      // 英数字どうしがくっつくときだけ空白を入れる
      out[out.length - 1] = prev + (/[A-Za-z0-9]$/.test(prev) && /^[A-Za-z0-9]/.test(line) ? " " : "") + line;
    } else out.push(line);
    if ((line.match(/\$\$/g)?.length ?? 0) % 2) inDisplay = !inDisplay;
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}

/** 数式の中の分数を大きく(縦に積んだ形)にする */
export function bigFractions(text: string) {
  return text.replace(MATH, (m) =>
    m
      .replace(/\\[td]?frac(?![a-zA-Z])/g, "\\dfrac")
      // 1/2・a/b・(x+1)/3 のような斜め書き(かっこ1組まで)
      .replace(/(\([^()$]+\)|[0-9]+|[a-zA-Z])\s*\/\s*(\([^()$]+\)|[0-9]+|[a-zA-Z])/g, (_, a: string, b: string) => {
        const strip = (s: string) => (s.startsWith("(") ? s.slice(1, -1) : s);
        return `\\dfrac{${strip(a)}}{${strip(b)}}`;
      }),
  );
}

/**
 * AI の答えの、最初の見出し(### …)より前に書かれた挨拶・前置きを落とす。
 * 見出しが出てくるまでためておき、400字たっても見出しがなければ(決まりどおりでない答え)そのまま流す。
 */
export async function* dropPreamble(stream: AsyncIterable<string>): AsyncIterable<string> {
  let buf = "";
  let passing = false;
  for await (const t of stream) {
    if (passing) {
      yield t;
      continue;
    }
    buf += t;
    const at = buf.search(/^#{1,6}\s/m);
    if (at >= 0 || buf.length > 400) {
      passing = true;
      yield at >= 0 ? buf.slice(at) : buf;
    }
  }
  if (!passing && buf) yield buf;
}

/** ブロックの文章用 */
export const readable = (text: string) => bigFractions(joinWrapped(text));
