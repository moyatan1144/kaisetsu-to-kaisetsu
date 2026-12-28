// 使う AI を選ぶ。VITE_AI=mock(手元の練習用)なら仮の AI、それ以外は本物(Firebase AI Logic)。
import type { KaisetsuAI } from "./types";
import { mockAI } from "./mock";

export type { Block, Image, KaisetsuAI, SplitResult, Turn } from "./types";

export const aiMode = (): "mock" | "firebase" => (import.meta.env.VITE_AI === "mock" ? "mock" : "firebase");

let real: Promise<KaisetsuAI> | null = null;
/** 本物の AI は使うときに初めて読み込む(最初の表示を軽くする) */
export async function getAI(): Promise<KaisetsuAI> {
  if (aiMode() === "mock") return mockAI;
  return (real ??= import("./firebase").then((m) => m.firebaseAI));
}
