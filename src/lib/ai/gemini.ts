// Google Gemini を使う実装。.env に GEMINI_API_KEY があるときに使われる。
// 質問解説アプリ(shitsumon-kaisetsu-app)の src/lib/ai/gemini.ts と同じ考え方:
// 無料枠は「モデルごとに1日あたりの回数」に上限がある(例: gemini-3.5-flash は1日20回)。
// 写真の読み取りは軽いモデル、解説づくりは賢いモデルを使い、
// 片方が今日の上限・見つからない・混み合っているときは、もう片方のモデルに切り替えて続ける。
import { ApiError, GoogleGenAI, type Content, type Part } from "@google/genai";
import type { Image, KaisetsuAI, SplitResult, Turn } from "./types";
import { EXPLAIN_SYSTEM, SPLIT_SCHEMA, splitPrompt } from "../prompts";
import { escapeLatexInJson, repairLatexDeep } from "../latex";

// 解説づくり用(賢いモデル)
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
// 写真の読み取り用(軽くて速く、1日に使える回数も多いモデル)
export const GEMINI_LIGHT_MODEL = process.env.GEMINI_LIGHT_MODEL || "gemini-3.1-flash-lite";

// 1回の呼び出しを待つ長さ(返事が来ずに止まり続けるのを防ぐ)
const TIMEOUT_MS = { SPLIT: 90_000, EXPLAIN: 90_000 };
const isTimeout = (e: unknown) => e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");

let client: GoogleGenAI | null = null;
const getClient = () => (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));

/** 1日の上限に当たった(待っても今日は使えない) */
const isDailyLimit = (e: unknown) => e instanceof ApiError && e.status === 429 && /PerDay/i.test(e.message);

/** Google から返ってきた説明の要点(JSON で返ってくるときは message だけ取り出す) */
function shortMessage(raw: string) {
  try {
    const m = /\{[\s\S]*\}/.exec(raw);
    if (m) return String(JSON.parse(m[0])?.error?.message ?? raw).slice(0, 160);
  } catch {}
  return raw.slice(0, 160);
}

/** 利用者向けの分かりやすい説明に直す */
export function explainAiError(e: unknown, model = GEMINI_MODEL): string {
  if (e instanceof ApiError) {
    if (isDailyLimit(e)) return `AIの無料枠の今日の上限に達しました(${model})。日本時間の16〜17時ごろに戻ります。`;
    if (e.status === 429) return "AIの無料枠の1分あたりの上限に達しました。少し待ってからもう一度試してください。";
    if (e.status === 400 && /API key/i.test(e.message)) return "AIのAPIキーが正しくありません(GEMINI_API_KEY を確認)。";
    if (e.status === 403) return "AIのAPIキーにこの機能を使う権限がありません。";
    if (e.status === 404) return `AIのモデル「${model}」が見つかりません(npm run ai:check で使える名前の一覧が出ます)。`;
    if (e.status >= 500) return `AIのサーバーが混み合っています(${model})。少し待ってからもう一度試してください。`;
    return `AIの呼び出しに失敗しました(${e.status}: ${shortMessage(e.message)})`;
  }
  if (isTimeout(e)) return `AIの返事が遅すぎたため止めました(${model})。混み合っている可能性があります。`;
  if (e instanceof TypeError) return "AIとの通信が切れました。インターネットの接続を確かめて、もう一度試してください。";
  return e instanceof Error ? e.message : String(e);
}

/** 次のモデルに切り替えれば何とかなりそうな失敗(今日の上限・モデルがない・混み合い・遅すぎ・通信切れ) */
const tryNext = (e: unknown) =>
  isTimeout(e) ||
  (!(e instanceof ApiError) && e instanceof TypeError) ||
  (e instanceof ApiError && (e.status === 429 || e.status === 404 || e.status >= 500));

const img = (image: Image): Part => ({ inlineData: { mimeType: image.type, data: image.data.toString("base64") } });

/** 写真に番号を付けて並べる(問題 nq 枚 → 解説。nq が 0 なら区別しない) */
const photoParts = (photos: Image[], nq: number): Part[] =>
  photos.flatMap((p, i) => [
    {
      text: !nq
        ? `【写真 ${i + 1}/${photos.length}枚目】`
        : i < nq
          ? `【問題の写真 ${i + 1}/${nq}枚目】`
          : `【解説の写真 ${i - nq + 1}/${photos.length - nq}枚目】`,
    },
    img(p),
  ]);

const unique = (list: string[]) => [...new Set(list)];

export const geminiAI: KaisetsuAI = {
  // 写真の読み取りは軽いモデル → だめなら賢いモデル
  async split(images, nq) {
    let lastError: unknown;
    let lastModel = GEMINI_LIGHT_MODEL;
    for (const model of unique([GEMINI_LIGHT_MODEL, GEMINI_MODEL])) {
      try {
        const res = await getClient().models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: splitPrompt(nq, images.length - nq) }, ...photoParts(images, nq)] }],
          config: {
            responseMimeType: "application/json",
            responseJsonSchema: SPLIT_SCHEMA,
            temperature: 0.2,
            abortSignal: AbortSignal.timeout(TIMEOUT_MS.SPLIT),
          },
        });
        const text = res.text;
        if (!text) throw new Error("AIから答えが返ってきませんでした");
        // 数式の \frac などが JSON の特別な文字として読まれないように直してから読む
        return repairLatexDeep(JSON.parse(escapeLatexInJson(text)) as SplitResult);
      } catch (e) {
        lastError = e;
        lastModel = model;
        console.error(`[split] ${model} で失敗:`, e); // Render の「Logs」で詳しい原因を見られるように
        if (!tryNext(e)) break;
      }
    }
    throw new Error(explainAiError(lastError, lastModel), { cause: lastError });
  },

  // 解説づくりは賢いモデル → だめなら軽いモデル。最初の文字が届く前に失敗したときだけ切り替える
  async *explain(first: string, turns: Turn[], images: Image[], signal?: AbortSignal) {
    const contents: Content[] = [
      { role: "user", parts: [{ text: first }, ...photoParts(images, 0)] },
      ...turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    ];
    let lastError: unknown;
    let lastModel = GEMINI_MODEL;
    for (const model of unique([GEMINI_MODEL, GEMINI_LIGHT_MODEL])) {
      let started = false;
      try {
        const stream = await getClient().models.generateContentStream({
          model,
          contents,
          config: {
            systemInstruction: EXPLAIN_SYSTEM, // 挨拶・前置き・締めを書かない(追い質問の答えにも効く)
            temperature: 0.4,
            abortSignal: signal ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS.EXPLAIN)]) : AbortSignal.timeout(TIMEOUT_MS.EXPLAIN),
          },
        });
        for await (const chunk of stream) {
          const t = chunk.text;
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
    throw new Error(explainAiError(lastError, lastModel), { cause: lastError });
  },
};
