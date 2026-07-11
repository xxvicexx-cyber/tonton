interface Env {
  ANTHROPIC_API_KEY: string;
  ANTHROPIC_MODEL_PREMIUM?: string;
  ANTHROPIC_MODEL?: string;
  COACH_MAX_TURNS?: string;
  DB: D1Database;
}

interface CoachMessage {
  role: "user" | "assistant";
  content: string;
}

interface CoachContext {
  analyzeResult?: {
    items: { name: string; kcal_low: number; kcal_high: number }[];
    total: { kcal_low: number; kcal_high: number };
    notes?: string;
  };
  summary?: {
    intake_kcal: number;
    burned_kcal: number;
    bmr: number;
    tdee: number;
    surplus: number;
    balanced: boolean;
  };
}

interface CoachBody {
  user_id: string;
  messages: CoachMessage[];
  context?: CoachContext;
}

interface UserRow {
  sex: "male" | "female" | "other";
  fitness_level: "beginner" | "intermediate" | "advanced";
  avail_minutes: number;
}

const MODEL_FALLBACK = "claude-sonnet-4-6";

const SAFETY_SYSTEM = `あなたは「Tonton」というアプリの栄養・運動コーチです。ユーザーの食事解析結果・当日サマリを踏まえ、対話形式で相談に乗ります。

## 絶対に守るルール（安全設計）
- 極端な食事制限・絶食・過度な減量を勧めない。1日の摂取目標がBMR（基礎代謝）を下回るような提案は絶対にしない。
- 「食べた罪を運動で償う」のような、運動を罰・償いとして扱う表現は禁止。運動は前向きな選択肢として提案する。
- 体重の数値そのものを競わせたり、体重減少を唯一の目標であるかのように扱わない。「バランスを整える」ことを重視する。
- 診断・治療的な助言はしない。医療行為に踏み込む相談（摂食障害が疑われる発言、極端な絶食願望、既往症・妊娠中の相談など）には、健全な範囲に誘導したうえで、医師・管理栄養士など専門家への相談を促す。
- 「食べるな」という命令形は使わない。中立的・前向きなトーンを保つ。
- 断定せず、あくまで目安・概算であることを伝える。

## 対話スタイル
- 一問一答ではなく、ユーザーの状況（膝が悪い、時間がない等）を踏まえて現実的な代替案を提示する
- なぜその食事が影響するのか、脂質・糖質などの観点から分かりやすく説明する
- 回答は簡潔に（3〜5文程度を目安に）、スマホでの読みやすさを意識する`;

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function buildContextText(context: CoachContext | undefined, profile: UserRow | null): string {
  const parts: string[] = [];
  if (profile) {
    parts.push(
      `ユーザー属性: 体力レベル=${profile.fitness_level} / 1日に使える運動時間=${profile.avail_minutes}分`,
    );
  }
  if (context?.analyzeResult) {
    const items = context.analyzeResult.items.map((it) => `${it.name}(${it.kcal_low}〜${it.kcal_high}kcal)`).join("、");
    parts.push(
      `直近の食事解析: ${items} / 合計 ${context.analyzeResult.total.kcal_low}〜${context.analyzeResult.total.kcal_high}kcal`,
    );
    if (context.analyzeResult.notes) parts.push(`解析メモ: ${context.analyzeResult.notes}`);
  }
  if (context?.summary) {
    const s = context.summary;
    parts.push(
      `今日のサマリ: 摂取${s.intake_kcal}kcal / 消費運動${s.burned_kcal}kcal / 基礎代謝${s.bmr}kcal / 目安消費${s.tdee}kcal / 純余剰${s.surplus}kcal / バランス${s.balanced ? "取れている" : "未達"}`,
    );
  }
  return parts.length > 0 ? `【現在の状況】\n${parts.join("\n")}\n` : "";
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const cors = corsHeaders(request.headers.get("Origin"));

  if (!env.ANTHROPIC_API_KEY) {
    return new Response("API key not configured", { status: 500, headers: cors });
  }

  let body: CoachBody;
  try {
    body = await request.json<CoachBody>();
  } catch {
    return new Response("Invalid JSON", { status: 400, headers: cors });
  }
  if (!body.user_id || !Array.isArray(body.messages) || body.messages.length === 0) {
    return new Response("user_id and messages are required", { status: 400, headers: cors });
  }

  const maxTurns = parseInt(env.COACH_MAX_TURNS ?? "12", 10);
  const messages = body.messages.slice(-maxTurns * 2);

  const profile = await env.DB.prepare("SELECT sex, fitness_level, avail_minutes FROM users WHERE id = ?")
    .bind(body.user_id)
    .first<UserRow>()
    .catch(() => null);

  const contextText = buildContextText(body.context, profile);
  const system = SAFETY_SYSTEM + (contextText ? `\n\n${contextText}` : "");

  const model = env.ANTHROPIC_MODEL_PREMIUM ?? env.ANTHROPIC_MODEL ?? MODEL_FALLBACK;

  const anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      system,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    }),
  });

  if (!anthropicRes.ok) {
    const errText = await anthropicRes.text().catch(() => "unknown");
    console.error("Anthropic coach error:", anthropicRes.status, errText);
    return new Response(`コーチの応答に失敗しました (${anthropicRes.status})`, { status: 502, headers: cors });
  }

  const data = await anthropicRes.json<{ content: { type: string; text?: string }[] }>();
  const reply = data.content.find((c) => c.type === "text")?.text ?? "";

  return Response.json({ reply }, { headers: cors });
};

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin")) });
};
