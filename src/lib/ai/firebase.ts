// 本物の AI。Firebase AI Logic 経由で Google の Gemini(無料枠)を使う。家計アプリ(kurashi-app)と同じ方式。
// - AI のキーはブラウザに出ない(Firebase が中継する)。他人のサイトから使われないよう App Check(reCAPTCHA)で守る
// - 無料枠は「モデルごとに1日あたりの回数」に上限がある。写真の読み取りは軽いモデル、解説づくりは賢いモデルを使い、
//   片方が今日の上限・見つからない・混み合っているときは、もう片方のモデルに切り替えて続ける(以前のサーバー版と同じ考え方)
import { AIError, getAI, getGenerativeModel, GoogleAIBackend, type Content, type Part } from "firebase/ai";
import { app } from "../../firebase";
import type { Image, KaisetsuAI, SplitResult } from "./types";
import { EXPLAIN_SYSTEM, SPLIT_SCHEMA, splitPrompt } from "../prompts";
import { escapeLatexInJson, repairLatexDeep } from "../latex";

const env = import.meta.env;
// 解説づくり用(賢いモデル)
export const GEMINI_MODEL = env.VITE_GEMINI_MODEL || "gemini-3.5-flash";
// 写真の読み取り用(軽くて速く、1日に使える回数も多いモデル)
export const GEMINI_LIGHT_MODEL = env.VITE_GEMINI_LIGHT_MODEL || "gemini-3.1-flash-lite";

// 1回の呼び出しを待つ長さ(返事が来ずに止まり続けるのを防ぐ)
const TIMEOUT_MS = 90_000;

let ai: ReturnType<typeof getAI> | null = null;
const getClient = () => (ai ??= getAI(app, { backend: new GoogleAIBackend() }));

const statusOf = (e: unknown) => (e instanceof AIError ? e.customErrorData?.status : undefined);
const isAbort = (e: unknown) => e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError" || /abort/i.test(e.message));

/** 利用者向けの分かりやすい説明に直す */
export function explainAiError(e: unknown, model = GEMINI_MODEL): string {
  const s = statusOf(e);
  const msg = e instanceof Error ? e.message : String(e);
  if (s === 429 && /PerDay|per day/i.test(msg)) return `AIの無料枠の今日の上限に達しました(${model})。日本時間の16〜17時ごろに戻ります。`;
  if (s === 429) return "AIが混み合っています(1分あたりの上限)。少し待ってからもう一度試してください。";
  if (e instanceof AIError && e.code === "api-not-enabled") return "AIがまだ使えるようになっていません。先生に伝えてください(Firebase の AI Logic を有効にする必要があります)。";
  if (s === 401 || s === 403) return "AIを使う許可が確認できませんでした。ページを読み込み直してください。続くときは先生に伝えてください(App Check の設定)。";
  if (s === 404) return `AIのモデル「${model}」が見つかりません。先生に伝えてください。`;
  if (s && s >= 500) return `AIのサーバーが混み合っています(${model})。少し待ってからもう一度試してください。`;
  if (isAbort(e)) return `AIの返事が遅すぎたため止めました(${model})。混み合っている可能性があります。`;
  if (e instanceof AIError && e.code === "fetch-error" && !s) return "AIとの通信が切れました。インターネットの接続を確かめて、もう一度試してください。";
  if (s) return `AIの呼び出しに失敗しました(${s}: ${msg.slice(0, 160)})`;
  return msg;
}

/** 次のモデルに切り替えれば何とかなりそうな失敗(今日の上限・モデルがない・混み合い・遅すぎ・通信切れ) */
const tryNext = (e: unknown) => {
  const s = statusOf(e);
  return isAbort(e) || s === 429 || s === 404 || (!!s && s >= 500) || (e instanceof AIError && e.code === "fetch-error" && !s);
};

const img = (image: Image): Part => ({ type: "inlineData", inlineData: { mimeType: image.type, data: image.data } });
const txt = (text: string): Part => ({ type: "text", text });

/** 写真に番号を付けて並べる(問題 nq 枚 → 解説。nq が 0 なら区別しない) */
const photoParts = (photos: Image[], nq: number): Part[] =>
  photos.flatMap((p, i) => [
    txt(
      !nq
        ? `【写真 ${i + 1}/${photos.length}枚目】`
        : i < nq
          ? `【問題の写真 ${i + 1}/${nq}枚目】`
          : `【解説の写真 ${i - nq + 1}/${photos.length - nq}枚目】`,
    ),
    img(p),
  ]);

const unique = (list: string[]) => [...new Set(list)];

export const firebaseAI: KaisetsuAI = {
  // 写真の読み取りは軽いモデル → だめなら賢いモデル
  async split(images, nq) {
    let lastError: unknown;
    let lastModel = GEMINI_LIGHT_MODEL;
    for (const model of unique([GEMINI_LIGHT_MODEL, GEMINI_MODEL])) {
      try {
        const m = getGenerativeModel(getClient(), {
          model,
          generationConfig: { responseMimeType: "application/json", responseJsonSchema: SPLIT_SCHEMA, temperature: 0.2 },
        });
        const res = await m.generateContent([txt(splitPrompt(nq, images.length - nq)), ...photoParts(images, nq)], { timeout: TIMEOUT_MS });
        const text = res.response.text();
        if (!text) throw new Error("AIから答えが返ってきませんでした");
        // 数式の \frac などが JSON の特別な文字として読まれないように直してから読む
        return repairLatexDeep(JSON.parse(escapeLatexInJson(text)) as SplitResult);
      } catch (e) {
        lastError = e;
        lastModel = model;
        console.error(`[split] ${model} で失敗:`, e);
        if (!tryNext(e)) break;
      }
    }
    throw new Error(explainAiError(lastError, lastModel), { cause: lastError });
  },

  // 解説づくりは賢いモデル → だめなら軽いモデル。最初の文字が届く前に失敗したときだけ切り替える
  async *explain(first, turns, images, signal) {
    const contents: Content[] = [
      { role: "user", parts: [txt(first), ...photoParts(images, 0)] },
      ...turns.map((t): Content => ({ role: t.role, parts: [txt(t.text)] })),
    ];
    let lastError: unknown;
    let lastModel = GEMINI_MODEL;
    for (const model of unique([GEMINI_MODEL, GEMINI_LIGHT_MODEL])) {
      let started = false;
      try {
        const m = getGenerativeModel(getClient(), {
          model,
          systemInstruction: EXPLAIN_SYSTEM, // 挨拶・前置き・締めを書かない(追い質問の答えにも効く)
          generationConfig: { temperature: 0.4 },
        });
        const res = await m.generateContentStream({ contents }, { timeout: TIMEOUT_MS, signal });
        for await (const chunk of res.stream) {
          const t = chunk.text();
          if (t) {
            started = true;
            yield t;
          }
        }
        if (!started) throw new Error("AIから答えが返ってきませんでした");
        return;
      } catch (e) {
        lastError = e;
        lastModel = model;
        console.error(`[explain] ${model} で失敗:`, e);
        if (started || signal?.aborted || !tryNext(e)) break;
      }
    }
    if (signal?.aborted) throw new Error("止めました。");
    throw new Error(explainAiError(lastError, lastModel), { cause: lastError });
  },
};
