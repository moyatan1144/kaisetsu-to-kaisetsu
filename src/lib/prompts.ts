// AI に渡す依頼文。チューニングはここを直す。
import type { Block, SplitResult } from "./ai/types";

export const LEVELS = ["中学生", "高校1・2年", "高校3年・受験生"] as const;
export const DEPTHS = { "1": "要点だけを短く(300字程度)", "2": "ふつうの詳しさで", "3": "1行ずつ、とことん丁寧に" } as const;

export function splitPrompt(nq: number, na: number) {
  const what = !nq
    ? `${na}枚の写真です。解説・解答が写っています(問題文も一緒に写っていることがあります)。複数枚のときは続きものとして順に読んでください。`
    : `${nq}枚の「問題」${na ? `と、続く${na}枚の「解説」` : "(解説も同じ画像に含まれている可能性あり)"}の写真です。`;
  return `あなたは日本の中高生向けの学習支援者です。添付画像は${what}
1. 画像内の文字をすべて正確に読み取ってください。数式は $...$ の LaTeX で書きます。図やグラフは［図：内容の説明］と書きます。
2. 問題と解説を、次の2通りでブロックに分けてください。
 - semantic: 意味のまとまりごと。**細かく分ける**。1ブロックは「1つの式変形」「1つの判断・場合分け」「1つの言い換え」「1つの結論」のどれか1つだけ。
   解説の1行・1文に式変形や理由が2つ以上あれば、別々のブロックにする。小問 (1)(2)… があるときは、小問ごとに、その中をさらに細かく分ける。
   目安は小問1つにつき3〜10個(全体で40個まで)。
 - paragraph: 紙面の段落・行のまとまりごと(原文の見た目どおり)。
各ブロックの text は原文どおり(要約しない)。label は12字以内の見出し、role は「問題」「解説」「答え」「図」のどれか。
part は、そのブロックが属する小問の番号を「(1)」「(2)」の形で(小問がない・問題全体に関わるものは空文字)。

text の書き方:
- 紙面の折り返しで改行しない。改行は「文の終わり」「式の切れ目」「(i)(ii) などの番号の前」でだけ入れる。
- 1行で収まらない式変形(A=B=C=… が続くもの)は、= ごとに改行し、それぞれを $$...$$ にする。
- 分数は必ず \\frac{分子}{分母} で書く。1/2 や a/b のような斜め書きにしない。
subject は科目・単元、summary は問題の一行要約、problem は問題文全文(写っていなければ解説から分かる範囲で一行、分からなければ空)。`;
}

const BLOCK = {
  type: "object",
  properties: { part: { type: "string" }, label: { type: "string" }, role: { type: "string" }, text: { type: "string" } },
  required: ["part", "label", "role", "text"],
};
export const SPLIT_SCHEMA = {
  type: "object",
  properties: {
    subject: { type: "string" },
    summary: { type: "string" },
    problem: { type: "string" },
    semantic: { type: "array", items: BLOCK },
    paragraph: { type: "array", items: BLOCK },
  },
  required: ["subject", "summary", "problem", "semantic", "paragraph"],
};

/**
 * 解説の解説の、すべての答え(追い質問への答えも)に効く決まりごと。
 * 2026-12-07 利用者の指示: 挨拶などは一切入れず、出力は解説のみ(学年・詳しさに関係なく)
 */
export const EXPLAIN_SYSTEM = `出力は解説の本文だけにする。
- 挨拶・自己紹介・前置き(「いい質問ですね」「一緒に見ていきましょう」「〜について説明します」など)を書かない。
- 励まし・ほめ言葉・締めの言葉(「頑張ってください」「分からなければまた聞いてね」など)を書かない。
- 生徒への呼びかけ・感想・この依頼文についての言及をしない。
- 学年や詳しさの指定は、説明の言葉選びと長さだけに使う。口調をくだけさせたり、話しかける文を足したりしない。
- 最初の行から解説の中身(見出しまたは説明)を書き始め、説明が終わったらそこで終える。`;

/** 生徒の選んだ内容(画面から届く) */
export type ExplainRequest = {
  doc: SplitResult;
  picked: { index: number; block: Block }[];
  question: string;
  level: string;
  depth: keyof typeof DEPTHS;
};

export function explainPrompt(r: ExplainRequest) {
  const level = (LEVELS as readonly string[]).includes(r.level) ? r.level : "高校1・2年";
  const all = r.doc.semantic.map((b, i) => `[${i + 1}]${b.part ? ` 小問${b.part}` : ""} (${b.role}) ${b.label}: ${b.text}`).join("\n");
  const picked = r.picked
    .map((p) => `ブロック${p.index + 1}${p.block.part ? `(小問${p.block.part})` : ""}「${p.block.label}」: ${p.block.text}`)
    .join("\n");
  return `${level}の生徒が、解説を読んでも分からなかった部分があります。その部分の「解説の解説」を書いてください。

【科目】${r.doc.subject}
【問題】${r.doc.problem || r.doc.summary}
【問題と解説の全文(意味ブロック)】
${all}

【生徒が具体的にしてほしい部分】
${picked || "(指定なし)"}
【生徒の疑問】${r.question || "(特になし。選んだ部分の行間を埋めてほしい)"}

書き方:
- 挨拶・前置き・締めの言葉は書かず、1行目は必ず「### この解説が飛ばしていること」にする。
- 最初に「### この解説が飛ばしていること」で、解説が省略している行間・暗黙に使っている知識や公式・式変形を短く指摘する。
- 次に、選ばれた部分を、省略なしの途中式と「なぜそうするのか」の理由つきで説明する。見出しは ### を使う。
- 一番大事な気づきを1つ、行頭に「> 」をつけて赤ペンのひと言として書く。
- 最後に「### 確認」で、理解できたか確かめる短い問いか具体例を1つ。
- 数式は $...$(独立した式は $$...$$)の LaTeX。分数は \\frac{分子}{分母}(斜め書きの 1/2 は使わない)。強調は **太字**。表は使わない。
- 1文は短く。1つの段落は3行程度まで。式変形は1行に1つずつ $$...$$ で書く。
- 詳しさ: ${DEPTHS[r.depth] ?? DEPTHS["2"]}。${level}が知らない用語は使わないか、使うなら一言説明する。
- 解説そのものが誤っていると思ったら、遠慮なくそう指摘する。`;
}
