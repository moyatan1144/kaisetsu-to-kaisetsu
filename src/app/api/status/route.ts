// 画面の最初の確認用: 合言葉が要るか、AI は本物か仮か
import { aiMode } from "@/lib/ai";
import { needCode } from "@/lib/access";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ needCode: needCode(), ai: aiMode() });
}
