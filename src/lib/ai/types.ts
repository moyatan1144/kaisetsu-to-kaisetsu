// AI の差し込み口の型。本物(Firebase AI Logic 経由の Gemini)と mock(仮)が同じ形で動く。

/** 写真1枚(JPEG を base64 にしたもの) */
export type Image = { type: string; data: string };

/** 1つのブロック(意味のまとまり、または段落) */
/** part は小問の番号((1) など。小問がなければ空) */
export type Block = { label: string; role: string; text: string; part?: string };

/** 写真を読み取って分けた結果 */
export type SplitResult = {
  subject: string;
  summary: string;
  problem: string;
  semantic: Block[];
  paragraph: Block[];
};

/** 会話の1回分(最初の依頼文のあとに続くもの) */
export type Turn = { role: "user" | "model"; text: string };

export interface KaisetsuAI {
  /** 写真(問題 nq 枚 + 解説)を読み取り、2通りのブロックに分ける */
  split(images: Image[], nq: number): Promise<SplitResult>;
  /** 解説の解説を少しずつ返す。first は最初の依頼文、turns はそのあとの追い質問と答え。images は無くてもよい(履歴から続けるとき) */
  explain(first: string, turns: Turn[], images: Image[], signal?: AbortSignal): AsyncIterable<string>;
}
