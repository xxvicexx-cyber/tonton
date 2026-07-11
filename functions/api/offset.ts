import {
  METS_TABLE,
  calculateAge,
  calculateBMR,
  calculateTDEE,
  calculateMinutesToBurn,
  calculateKcalBurned,
  calculateNetSurplus,
  type ExerciseKey,
} from "../../src/lib/bmr";

interface Env {
  ANTHROPIC_API_KEY: string;
  ANTHROPIC_MODEL?: string;
  DB: D1Database;
}

interface OffsetBody {
  user_id: string;
  kcal_final: number;
  meal_summary?: string;
}

interface UserRow {
  sex: "male" | "female" | "other";
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  activity_level: "sedentary" | "light" | "moderate" | "active";
  fitness_level: "beginner" | "intermediate" | "advanced";
  avail_minutes: number;
  avoid_exercises: string;
}

interface Candidate {
  key: ExerciseKey;
  label: string;
  mets: number;
  minutes: number;
  kcal: number;
}

const MODEL_FALLBACK = "claude-sonnet-4-6";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function fallbackComment(label: string): string {
  return `${label}でゆっくり整えましょう。`;
}

async function pickWithClaude(
  env: Env,
  candidates: Candidate[],
  profile: UserRow,
  netSurplus: number,
  mealSummary: string | undefined,
): Promise<{ selected: { key: string; comment: string }[]; message: string } | null> {
  if (!env.ANTHROPIC_API_KEY) return null;

  const system = `あなたは食事と運動のバランスを提案するコーチです。
罰しない・中立で前向きなトーンで話してください（「食べた罪を運動で償う」という表現は禁止）。
与えられた運動候補（すでにkcal・分数は計算済み）から、このユーザーの体力レベル・好み・避けたい運動を踏まえて3つ選び、続けやすい順に並べてください。
各運動に1行の前向きなコメント（罰しない・励ます）を付けてください。数値（分数・kcal・METs）は絶対に変更しないでください。
JSONのみを返してください。前置き・説明文は不要です。

出力形式:
{
  "selected": [{ "key": string, "comment": string }],
  "message": string
}
message には全体を通しての一言（前向き・中立）を入れてください。`;

  const userText = `体力レベル: ${profile.fitness_level}
1日に使える時間: ${profile.avail_minutes}分
純余剰: ${netSurplus}kcal
${mealSummary ? `食事: ${mealSummary}\n` : ""}
運動候補（このデータの数値は変更しないこと）:
${JSON.stringify(candidates)}

この中から3つ選び、続けやすい順に並べ、各1行のコメントを付けてください。`;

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
        max_tokens: 1024,
        system,
        messages: [{ role: "user", content: userText }],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json<{ content: { type: string; text?: string }[] }>();
    const text = data.content.find((c) => c.type === "text")?.text;
    if (!text) return null;
    return JSON.parse(text) as { selected: { key: string; comment: string }[]; message: string };
  } catch (err) {
    console.error("offset claude selection failed (non-fatal):", err);
    return null;
  }
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const cors = corsHeaders(request.headers.get("Origin"));

  let body: OffsetBody;
  try {
    body = await request.json<OffsetBody>();
  } catch {
    return new Response("Invalid JSON", { status: 400, headers: cors });
  }
  if (!body.user_id || typeof body.kcal_final !== "number") {
    return new Response("user_id and kcal_final are required", { status: 400, headers: cors });
  }

  const profile = await env.DB.prepare(
    "SELECT sex, birth_year, height_cm, weight_kg, activity_level, fitness_level, avail_minutes, avoid_exercises FROM users WHERE id = ?",
  )
    .bind(body.user_id)
    .first<UserRow>();

  if (!profile || !profile.height_cm || !profile.weight_kg || !profile.birth_year) {
    return new Response("プロフィールを先に登録してください", { status: 400, headers: cors });
  }

  const age = calculateAge(profile.birth_year);
  const bmr = calculateBMR({ sex: profile.sex, weightKg: profile.weight_kg, heightCm: profile.height_cm, age });
  const tdee = calculateTDEE(bmr, profile.activity_level);

  const today = new Date().toISOString().slice(0, 10);
  const todayIntakeRow = await env.DB.prepare(
    "SELECT COALESCE(SUM(kcal_final), 0) as total FROM meals WHERE user_id = ? AND eaten_at LIKE ? AND mode = 'after'",
  )
    .bind(body.user_id, `${today}%`)
    .first<{ total: number }>();

  const totalIntakeToday = (todayIntakeRow?.total ?? 0) + body.kcal_final;
  const netSurplus = calculateNetSurplus(totalIntakeToday, tdee);

  if (netSurplus <= 0) {
    return Response.json(
      {
        net_surplus: 0,
        bmr,
        tdee,
        exercises: [],
        message: "今日はすでにバランスが取れています。無理に運動する必要はありません。",
      },
      { headers: cors },
    );
  }

  const avoidSet = new Set<string>(JSON.parse(profile.avoid_exercises || "[]"));
  const allCandidates: Candidate[] = (Object.keys(METS_TABLE) as ExerciseKey[])
    .filter((key) => !avoidSet.has(key))
    .map((key) => {
      const { label, mets } = METS_TABLE[key];
      const minutes = calculateMinutesToBurn(netSurplus, mets, profile.weight_kg);
      return { key, label, mets, minutes, kcal: calculateKcalBurned(mets, profile.weight_kg, minutes) };
    })
    .sort((a, b) => a.minutes - b.minutes);

  const withinTime = allCandidates.filter((c) => c.minutes <= profile.avail_minutes);
  const candidatePool = (withinTime.length >= 3 ? withinTime : allCandidates).slice(0, 6);

  const claudeResult = await pickWithClaude(env, candidatePool, profile, netSurplus, body.meal_summary);

  let chosen: { candidate: Candidate; comment: string }[];
  if (claudeResult && claudeResult.selected.length > 0) {
    chosen = claudeResult.selected
      .map((sel) => {
        const candidate = candidatePool.find((c) => c.key === sel.key);
        return candidate ? { candidate, comment: sel.comment } : null;
      })
      .filter((v): v is { candidate: Candidate; comment: string } => v !== null)
      .slice(0, 3);
  } else {
    chosen = [];
  }
  if (chosen.length === 0) {
    chosen = candidatePool.slice(0, 3).map((c) => ({ candidate: c, comment: fallbackComment(c.label) }));
  }

  const exceedsAvailTime = chosen.some((c) => c.candidate.minutes > profile.avail_minutes);
  const splitNote = exceedsAvailTime
    ? `1回${profile.avail_minutes}分の範囲に収まるよう、数回に分けて行うのもおすすめです。`
    : "";

  return Response.json(
    {
      net_surplus: netSurplus,
      bmr,
      tdee,
      exercises: chosen.map(({ candidate, comment }) => ({
        key: candidate.key,
        label: candidate.label,
        mets: candidate.mets,
        minutes: candidate.minutes,
        kcal: candidate.kcal,
        comment,
      })),
      message: claudeResult?.message ?? `純余剰 約${netSurplus}kcal を無理なく相殺できる運動です。${splitNote}`,
    },
    { headers: cors },
  );
};

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin")) });
};
