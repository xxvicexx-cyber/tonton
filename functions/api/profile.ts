interface Env {
  DB: D1Database;
}

interface ProfileBody {
  user_id: string;
  sex: "male" | "female" | "other";
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  activity_level: "sedentary" | "light" | "moderate" | "active";
  fitness_level: "beginner" | "intermediate" | "advanced";
  avail_minutes: number;
  avoid_exercises: string[];
}

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const cors = corsHeaders(request.headers.get("Origin"));
  const userId = new URL(request.url).searchParams.get("user_id");
  if (!userId) return new Response("user_id required", { status: 400, headers: cors });

  const row = await env.DB.prepare(
    "SELECT sex, birth_year, height_cm, weight_kg, activity_level, fitness_level, avail_minutes, avoid_exercises FROM users WHERE id = ?",
  )
    .bind(userId)
    .first<Record<string, unknown>>();

  if (!row) return new Response("not found", { status: 404, headers: cors });

  return Response.json(
    {
      sex: row.sex,
      birth_year: row.birth_year,
      height_cm: row.height_cm,
      weight_kg: row.weight_kg,
      activity_level: row.activity_level,
      fitness_level: row.fitness_level,
      avail_minutes: row.avail_minutes,
      avoid_exercises: JSON.parse((row.avoid_exercises as string) ?? "[]"),
    },
    { headers: cors },
  );
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const cors = corsHeaders(request.headers.get("Origin"));
  let body: ProfileBody;
  try {
    body = await request.json<ProfileBody>();
  } catch {
    return new Response("Invalid JSON", { status: 400, headers: cors });
  }
  if (!body.user_id) return new Response("user_id required", { status: 400, headers: cors });

  await env.DB.prepare(
    `INSERT INTO users (id, sex, birth_year, height_cm, weight_kg, activity_level, fitness_level, avail_minutes, avoid_exercises, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       sex = excluded.sex,
       birth_year = excluded.birth_year,
       height_cm = excluded.height_cm,
       weight_kg = excluded.weight_kg,
       activity_level = excluded.activity_level,
       fitness_level = excluded.fitness_level,
       avail_minutes = excluded.avail_minutes,
       avoid_exercises = excluded.avoid_exercises,
       updated_at = datetime('now')`,
  )
    .bind(
      body.user_id,
      body.sex,
      body.birth_year,
      body.height_cm,
      body.weight_kg,
      body.activity_level,
      body.fitness_level,
      body.avail_minutes,
      JSON.stringify(body.avoid_exercises ?? []),
    )
    .run();

  return Response.json({ ok: true }, { headers: cors });
};

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin")) });
};
