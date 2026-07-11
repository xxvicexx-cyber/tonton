import { ensureUser } from "../_lib/rateLimit";

interface Env {
  DB: D1Database;
}

interface WorkoutBody {
  user_id: string;
  meal_id?: string;
  exercise: string;
  mets: number;
  minutes: number;
  kcal_burned: number;
  done_at: string;
}

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const cors = corsHeaders(request.headers.get("Origin"));

  let body: WorkoutBody;
  try {
    body = await request.json<WorkoutBody>();
  } catch {
    return new Response("Invalid JSON", { status: 400, headers: cors });
  }
  if (!body.user_id || !body.exercise || typeof body.kcal_burned !== "number") {
    return new Response("invalid workout payload", { status: 400, headers: cors });
  }

  await ensureUser(env.DB, body.user_id);

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO workouts (id, user_id, meal_id, exercise, mets, minutes, kcal_burned, done_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, body.user_id, body.meal_id ?? null, body.exercise, body.mets, body.minutes, body.kcal_burned, body.done_at)
    .run();

  return Response.json({ id }, { headers: cors });
};

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin")) });
};
