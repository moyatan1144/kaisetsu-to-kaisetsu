// AI(Gemini)の接続確認。APIキーが使えるか、使えるモデルの名前を表示し、短い質問を1回だけ送る。
// 使い方: npm run ai:check
import { existsSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";

if (existsSync(".env")) process.loadEnvFile(".env");

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error(".env に GEMINI_API_KEY がありません。");
    process.exit(1);
  }
  const ai = new GoogleGenAI({ apiKey });
  const names: string[] = [];
  for await (const m of await ai.models.list()) {
    if (m.supportedActions?.includes("generateContent") && m.name?.includes("gemini")) names.push(m.name.replace("models/", ""));
  }
  console.log("使えるモデル(.env の GEMINI_MODEL に書ける名前):");
  for (const n of names) console.log("  " + n);

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
  console.log(`\n今の設定: ${model} で試しに1回送ります…`);
  const res = await ai.models.generateContent({ model, contents: "「接続できました」とだけ答えてください。" });
  console.log("答え:", res.text?.trim());
}

main().catch((e) => {
  console.error("失敗しました:", e instanceof Error ? e.message : e);
  process.exit(1);
});
