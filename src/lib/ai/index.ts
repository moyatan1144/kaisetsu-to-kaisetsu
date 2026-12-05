import { mockAI } from "./mock";
import { geminiAI } from "./gemini";
import type { KaisetsuAI } from "./types";

// .env に GEMINI_API_KEY があれば Gemini、なければ仮の AI で動く
export function getAI(): KaisetsuAI {
  return process.env.GEMINI_API_KEY ? geminiAI : mockAI;
}
export const aiMode = () => (process.env.GEMINI_API_KEY ? "gemini" : "mock");

export type { KaisetsuAI, Image, Block, SplitResult, Turn } from "./types";
