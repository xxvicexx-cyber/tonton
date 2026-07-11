import { calculateAge, calculateBMR, calculateTDEE, calculateNetSurplus } from "../../src/lib/bmr";

interface Env {
  DB: D1Database;
}

interface UserRow {
  sex: "male" | "female" | "other";
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  activity_level: "sedentary" | "light" | "moderate" | "active";
}

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const cors = corsHeaders(request.headers.get("Origin"));
  const url = new URL(request.url);
  const userId = url.searchParams.get("user_id");
  const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  if (!userId) return new Response("user_id required", { status: 400, headers: cors });

  const profile = await env.DB.prepare(
    "SELECT sex, birth_year, height_cm, weight_kg, activity_level FROM users WHERE id = ?",
  )
    .bind(userId)
    .first<UserRow>();

  let bmr = 0;
  let tdee = 0;
  if (profile && profile.height_cm && profile.weight_kg && profile.birth_year) {
    const age = calculateAge(profile.birth_year);
    bmr = calculateBMR({ sex: profile.sex, weightKg: profile.weight_kg, heightCm: profile.height_cm, age });
    tdee = calculateTDEE(bmr, profile.activity_level);
  }

  const intakeRow = await env.DB.prepare(
    "SELECT COALESCE(SUM(kcal_final), 0) as total FROM meals WHERE user_id = ? AND eaten_at LIKE ? AND mode = 'after'",
  )
    .bind(userId, `${date}%`)
    .first<{ total: number }>();

  const burnedRow = await env.DB.prepare(
    "SELECT COALESCE(SUM(kcal_burned), 0) as total FROM workouts WHERE user_id = ? AND done_at LIKE ?",
  )
    .bind(userId, `${date}%`)
    .first<{ total: number }>();

  const intakeKcal = intakeRow?.total ?? 0;
  const burnedKcal = burnedRow?.total ?? 0;
  const surplus = tdee > 0 ? calculateNetSurplus(intakeKcal, tdee) : 0;
  const remainingSurplus = Math.max(0, surplus - burnedKcal);

  await env.DB.prepare(
    `INSERT INTO daily_summary (user_id, date, intake_kcal, burned_kcal, bmr, tdee, surplus, balanced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, date) DO UPDATE SET
       intake_kcal = excluded.intake_kcal,
       burned_kcal = excluded.burned_kcal,
       bmr = excluded.bmr,
       tdee = excluded.tdee,
       surplus = excluded.surplus,
       balanced = excluded.balanced`,
  )
    .bind(userId, date, intakeKcal, burnedKcal, bmr, tdee, surplus, remainingSurplus === 0 ? 1 : 0)
    .run();

  return Response.json(
    {
      date,
      intake_kcal: intakeKcal,
      burned_kcal: burnedKcal,
      bmr,
      tdee,
      surplus,
      balanced: remainingSurplus === 0,
    },
    { headers: cors },
  );
};

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin")) });
};
