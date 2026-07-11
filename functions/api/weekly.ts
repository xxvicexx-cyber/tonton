import { calculateAge, calculateBMR, calculateTDEE, calculateNetSurplus } from "../../src/lib/bmr";

interface Env {
  DB: D1Database;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
}

interface UserRow {
  sex: "male" | "female" | "other";
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  activity_level: "sedentary" | "light" | "moderate" | "active";
}

interface DayRow {
  date: string;
  total: number;
}

interface DayReport {
  date: string;
  intake_kcal: number;
  burned_kcal: number;
  surplus: number;
  balanced: boolean;
}

const MODEL_FALLBACK = "claude-sonnet-4-6";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function lastNDates(n: number): string[] {
  const dates: string[] = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

async function generateInsight(env: Env, days: DayReport[]): Promise<string> {
  if (!env.ANTHROPIC_API_KEY) {
    return "";
  }
  const balancedCount = days.filter((d) => d.balanced).length;
  const totalBurned = days.reduce((sum, d) => sum + d.burned_kcal, 0);
  const avgSurplus = Math.round(days.reduce((sum, d) => sum + d.surplus, 0) / days.length);

  const system = `あなたは食事と運動のバランスを見守るコーチです。1週間分のデータから、罰しない・中立で前向きなトーンで一言コメントを書いてください。
体重の増減や見た目には触れず、「バランスが取れた日」の傾向や続けやすい工夫に注目してください。
極端な表現（絶食・我慢・罪悪感を煽る言葉）は使わないこと。2〜3文、日本語で。説明文や前置きは不要、コメント本文のみを返してください。`;

  const userText = `直近7日間: バランスが取れた日 ${balancedCount}/7日、合計消費運動 ${totalBurned}kcal、平均純余剰 ${avgSurplus}kcal/日。
日別データ: ${JSON.stringify(days.map((d) => ({ date: d.date, surplus: d.surplus, burned: d.burned_kcal, balanced: d.balanced })))}`;

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: env.ANTHROPIC_MODEL ?? MODEL_FALLBACK,
        max_tokens: 300,
        system,
        messages: [{ role: "user", content: userText }],
      }),
    });
    if (!res.ok) return "";
    const data = await res.json<{ content: { type: string; text?: string }[] }>();
    return data.content.find((c) => c.type === "text")?.text ?? "";
  } catch (err) {
    console.error("weekly insight generation failed (non-fatal):", err);
    return "";
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const cors = corsHeaders(request.headers.get("Origin"));
  const userId = new URL(request.url).searchParams.get("user_id");
  if (!userId) return new Response("user_id required", { status: 400, headers: cors });

  const profile = await env.DB.prepare(
    "SELECT sex, birth_year, height_cm, weight_kg, activity_level FROM users WHERE id = ?",
  )
    .bind(userId)
    .first<UserRow>();

  let tdee = 0;
  if (profile && profile.height_cm && profile.weight_kg && profile.birth_year) {
    const age = calculateAge(profile.birth_year);
    const bmr = calculateBMR({ sex: profile.sex, weightKg: profile.weight_kg, heightCm: profile.height_cm, age });
    tdee = calculateTDEE(bmr, profile.activity_level);
  }

  const dates = lastNDates(7);
  const startDate = dates[0];

  const intakeRows = await env.DB.prepare(
    `SELECT substr(eaten_at, 1, 10) as date, COALESCE(SUM(kcal_final), 0) as total
     FROM meals WHERE user_id = ? AND mode = 'after' AND eaten_at >= ? GROUP BY date`,
  )
    .bind(userId, startDate)
    .all<DayRow>();

  const burnedRows = await env.DB.prepare(
    `SELECT substr(done_at, 1, 10) as date, COALESCE(SUM(kcal_burned), 0) as total
     FROM workouts WHERE user_id = ? AND done_at >= ? GROUP BY date`,
  )
    .bind(userId, startDate)
    .all<DayRow>();

  const intakeMap = new Map(intakeRows.results.map((r) => [r.date, r.total]));
  const burnedMap = new Map(burnedRows.results.map((r) => [r.date, r.total]));

  const days: DayReport[] = dates.map((date) => {
    const intake_kcal = intakeMap.get(date) ?? 0;
    const burned_kcal = burnedMap.get(date) ?? 0;
    const surplus = tdee > 0 ? calculateNetSurplus(intake_kcal, tdee) : 0;
    const balanced = Math.max(0, surplus - burned_kcal) === 0;
    return { date, intake_kcal, burned_kcal, surplus, balanced };
  });

  const insight = await generateInsight(env, days);

  return Response.json({ tdee, days, insight }, { headers: cors });
};

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin")) });
};
