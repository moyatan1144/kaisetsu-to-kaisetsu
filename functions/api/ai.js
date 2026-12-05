// Cloudflare Pages Function: /api/ai
// ブラウザから受け取った Gemini 形式のリクエストに APIキーを付けて Google へ中継する。
// CPU を使わないよう、本文は解析せずそのまま流す（無料プランの 10ms 制限対策）。
//
// 環境変数（Cloudflare の Settings → Variables and Secrets）
//   GEMINI_API_KEY : Google AI Studio で発行したキー（必須・Secret にする）
//   CLASS_CODE     : 合言葉（任意。設定すると合言葉を知っている人だけ使える）
//   GEMINI_MODEL   : 使うモデル名（任意。既定は gemini-flash-lite-latest）

const MAX_BYTES = 12 * 1024 * 1024;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export async function onRequestGet({ env }) {
  return json({ ok: !!env.GEMINI_API_KEY, needCode: !!env.CLASS_CODE });
}

export async function onRequestPost({ request, env }) {
  if (!env.GEMINI_API_KEY) return json({ error: 'サーバーにAPIキーが設定されていません。' }, 500);
  if (env.CLASS_CODE && request.headers.get('x-class-code') !== env.CLASS_CODE)
    return json({ error: '合言葉が違います。' }, 401);
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BYTES) return json({ error: '写真が大きすぎます。枚数を減らしてください。' }, 413);

  const stream = new URL(request.url).searchParams.get('stream') === '1';
  const model = String(env.GEMINI_MODEL || 'gemini-flash-lite-latest').replace(/[^\w.\-]/g, '');
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:` +
    (stream ? 'streamGenerateContent?alt=sse' : 'generateContent');

  let up;
  try {
    up = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: request.body,
    });
  } catch (e) {
    return json({ error: 'AIに接続できませんでした。' }, 502);
  }
  if (!up.ok) {
    const detail = (await up.text()).slice(0, 400);
    if (up.status === 429)
      return json({ error: 'AIの無料枠の上限に達しました。しばらく（または明日まで）待ってください。', detail }, 429);
    return json({ error: `AIの呼び出しに失敗しました（${up.status}）。`, detail }, 502);
  }
  return new Response(up.body, {
    headers: {
      'content-type': up.headers.get('content-type') || 'application/json',
      'cache-control': 'no-store',
    },
  });
}
