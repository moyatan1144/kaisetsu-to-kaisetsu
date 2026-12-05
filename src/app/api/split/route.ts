// 写真を読み取り、「意味のまとまり」「段落ごと」の2通りのブロックに分ける
import { getAI } from "@/lib/ai";
import { codeOk } from "@/lib/access";
import { photosFrom } from "@/lib/form";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    if (!codeOk(String(form.get("code") ?? ""))) return Response.json({ error: "合言葉が違います。先生に確認してください。" }, { status: 401 });
    const photos = await photosFrom(form);
    if (!photos.length) return Response.json({ error: "写真を1枚以上入れてください。" }, { status: 400 });
    const nq = Math.min(Math.max(Number(form.get("nq")) || 0, 0), photos.length); // 問題の写真の枚数(0 なら全部まとめて読む)
    const r = await getAI().split(photos, nq);
    const fix = (a: unknown) =>
      (Array.isArray(a) ? a : [])
        .filter((b) => b && b.text)
        .map((b) => ({ part: String(b.part ?? "").trim(), label: String(b.label ?? ""), role: String(b.role ?? ""), text: String(b.text) }));
    return Response.json({
      doc: {
        subject: String(r.subject ?? ""),
        summary: String(r.summary ?? ""),
        problem: String(r.problem ?? ""),
        semantic: fix(r.semantic),
        paragraph: fix(r.paragraph),
      },
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
