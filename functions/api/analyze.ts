import { checkAndConsumeAnalyze, ensureUser } from "../_lib/rateLimit";

interface Env {
  ANTHROPIC_API_KEY: string;
  ANTHROPIC_MODEL?: string;
  RATE_LIMIT_ANALYZE_PER_DAY_FREE?: string;
  DB: D1Database;
}

interface AnalyzeBody {
  user_id: string;
  image_base64: string;
  media_type: "image/jpeg" | "image/png" | "image/webp";
}

const MODEL_FALLBACK = "claude-sonnet-4-6";

const SYSTEM_PROMPT = `あなたは食事画像から品目・推定量・栄養を概算する栄養解析エンジンです。
日本の家庭料理・外食・コンビニ食に対応してください。

## 原則
- 画像からの推定には誤差があることを前提にし、断定せず必ず kcal_low〜kcal_high のレンジで返す
- 複数皿・複数品目が写っている場合はすべて個別に列挙する
- 分量は画像から視覚的に推定する（例: "1杯(約500g)", "小鉢1皿"）
- 確信が持てない場合は confidence を低くする（0.0〜1.0）
- 食品ではないものが写っている場合は items を空配列にし、notes で説明する

## 出力形式
以下のJSONスキーマ**のみ**を返答してください。前置き・説明文・マークダウンのコードブロックは一切不要です。JSON文字列のみを出力してください。

{
  "items": [
    {
      "name": string,
      "portion": string,
      "kcal_low": number,
      "kcal_high": number,
      "protein_g": number,
      "fat_g": number,
      "carb_g": number,
      "confidence": number
    }
  ],
  "total": {
    "kcal_low": number,
    "kcal_high": number,
    "protein_g": number,
    "fat_g": number,
    "carb_g": number
  },
  "notes": string
}

total は items の合計値にしてください。notes には精度に影響する要因（例:「スープを残すと約-150kcal」）や気づいた点を1〜2文で入れてください。`;

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const cors = corsHeaders(request.headers.get("Origin"));

  if (!env.ANTHROPIC_API_KEY) {
    return new Response("API key not configured", { status: 500, headers: cors });
  }

  let body: AnalyzeBody;
  try {
    body = await request.json<AnalyzeBody>();
  } catch {
    return new Response("Invalid JSON", { status: 400, headers: cors });
  }

  if (!body.user_id || !body.image_base64) {
    return new Response("user_id and image_base64 are required", { status: 400, headers: cors });
  }

  const dailyLimit = parseInt(env.RATE_LIMIT_ANALYZE_PER_DAY_FREE ?? "3", 10);
  if (env.DB) {
    try {
      await ensureUser(env.DB, body.user_id);
      const quota = await checkAndConsumeAnalyze(env.DB, body.user_id, dailyLimit);
      if (!quota.ok) {
        return new Response(
          `本日の解析回数の上限（${dailyLimit}回）に達しました。明日また試すか、有料プランをご検討ください。`,
          { status: 402, headers: cors },
        );
      }
    } catch (err) {
      console.error("rate limit error (non-fatal):", err);
    }
  }

  const model = env.ANTHROPIC_MODEL ?? MODEL_FALLBACK;

  const anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      stream: true,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: body.media_type, data: body.image_base64 } },
            { type: "text", text: "この食事画像を分析し、指定のJSONスキーマのみで返答してください。" },
          ],
        },
      ],
    }),
  });

  if (!anthropicRes.ok) {
    const errText = await anthropicRes.text().catch(() => "unknown");
    console.error("Anthropic API error:", anthropicRes.status, errText);
    return new Response(`AI分析に失敗しました (${anthropicRes.status}): ${errText}`, {
      status: 502,
      headers: cors,
    });
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();

  context.waitUntil(
    (async () => {
      const reader = anthropicRes.body!.getReader();
      let buf = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const data = line.slice(6).trim();
            if (data === "[DONE]") continue;
            try {
              const evt = JSON.parse(data) as Record<string, unknown>;
              if (evt.type === "content_block_delta") {
                const delta = evt.delta as Record<string, unknown> | undefined;
                if (delta?.type === "text_delta" && typeof delta.text === "string") {
                  await writer.write(encoder.encode(delta.text));
                }
              }
            } catch {
              /* ignore malformed SSE lines */
            }
          }
        }
      } finally {
        await writer.close().catch(() => {});
      }
    })(),
  );

  return new Response(readable, {
    status: 200,
    headers: { ...cors, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
};

export const onRequestOptions: PagesFunction<Env> = async (context) => {
  return new Response(null, { status: 204, headers: corsHeaders(context.request.headers.get("Origin")) });
};
