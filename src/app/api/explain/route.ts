// 解説の解説を作る。文章は少しずつ(届いた順に)画面へ返す
import { getAI, type Turn } from "@/lib/ai";
import { codeOk } from "@/lib/access";
import { photosFrom } from "@/lib/form";
import { explainPrompt, type ExplainRequest } from "@/lib/prompts";
import { dropPreamble } from "@/lib/text";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** 途中で失敗したときに文章の終わりへ付ける印(画面側でエラーとして出す) */
const ERROR_MARK = "\u0000ERROR:";

export async function POST(req: Request) {
  let request: ExplainRequest;
  let turns: Turn[];
  let photos;
  try {
    const form = await req.formData();
    if (!codeOk(String(form.get("code") ?? ""))) return Response.json({ error: "合言葉が違います。先生に確認してください。" }, { status: 401 });
    request = JSON.parse(String(form.get("request")));
    turns = (JSON.parse(String(form.get("turns") ?? "[]")) as Turn[])
      .slice(-20)
      .map((t) => ({ role: t.role === "model" ? "model" : "user", text: String(t.text).slice(0, 20_000) }) as Turn);
    if (!request?.doc?.semantic) throw new Error("内容が読めませんでした。もう一度分けてください。");
    if (turns.length && turns[turns.length - 1].role !== "user") throw new Error("質問が空です。");
    photos = await photosFrom(form);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }

  const first = explainPrompt(request);
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      try {
        const stream = getAI().explain(first, turns, photos, req.signal);
        // 最初の答えは「### この解説が飛ばしていること」から始まる決まり。その前に挨拶などが付いたら落とす
        for await (const t of turns.length ? stream : dropPreamble(stream)) ctrl.enqueue(enc.encode(t));
      } catch (e) {
        if (!req.signal.aborted) ctrl.enqueue(enc.encode(ERROR_MARK + (e instanceof Error ? e.message : String(e))));
      }
      ctrl.close();
    },
  });
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
