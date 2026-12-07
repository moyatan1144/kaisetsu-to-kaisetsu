// 仮の AI。GEMINI_API_KEY がないときに使う(画面の動きを確かめるため)。
import type { KaisetsuAI } from "./types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const mockAI: KaisetsuAI = {
  async split(images, nq) {
    await sleep(500);
    return {
      subject: "(仮のAI)数学",
      summary: `写真${images.length}枚(問題${nq}枚)を受け取りました`,
      problem: "仮の問題文: $x^2-5x+6=0$ を解け。",
      semantic: [
        { part: "", label: "問題の条件", role: "問題", text: "(1) $x^2-5x+6=0$ を解け。\n(2) $\\frac{x}{2}+\\frac{1}{3}=1$ を解け。" },
        { part: "(1)", label: "2数を探す", role: "解説", text: "かけて $6$、足して $-5$ になる2数は\n$-2$ と $-3$ なので" },
        { part: "(1)", label: "因数分解", role: "解説", text: "$$(x-2)(x-3)=0$$" },
        { part: "(1)", label: "答え", role: "答え", text: "$x=2,3$" },
        { part: "(2)", label: "分母を払う", role: "解説", text: "両辺に $6$ をかけると $3x+2=6$。分数 $1/3$ も消える" },
        { part: "(2)", label: "答え", role: "答え", text: "$x=4/3$" },
      ],
      paragraph: [
        { label: "問題文", role: "問題", text: "$x^2-5x+6=0$ を解け。" },
        { label: "解説", role: "解説", text: "$(x-2)(x-3)=0$ より $x=2,3$" },
      ],
    };
  },
  async *explain(_first, turns) {
    // 本物の AI がときどき付ける挨拶をまねる(dropPreamble で落ちることを確かめるため)
    const text = `${turns.length ? "" : "いい質問ですね!一緒に見ていきましょう。\n\n"}### この解説が飛ばしていること
(仮のAIの答えです。${turns.length ? "追い質問を受け取りました。" : ""}本物は .env に GEMINI_API_KEY を書くと動きます)
「足して $-5$、かけて $6$ になる2数」を探す手順が省略されています。

### 1行ずつ
- かけて $6$:$1\\times6$, $2\\times3$
- 足して $-5$ にするには **両方マイナス**:$(-2)+(-3)=-5$

> 行間:符号はかけ算の答え(＋)と足し算の答え(−)から決まる!

### 確認
$x^2-7x+12=0$ も同じように解いてみよう。`;
    for (let i = 0; i < text.length; i += 24) {
      await sleep(30);
      yield text.slice(i, i + 24);
    }
  },
};
