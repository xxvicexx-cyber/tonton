import { ensureUser } from "../_lib/rateLimit";

interface Env {
  DB: D1Database;
}

interface MealItem {
  name: string;
  portion: string;
  kcal_low: number;
  kcal_high: number;
  protein_g: number;
  fat_g: number;
  carb_g: number;
  confidence: number;
}

interface MealBody {
  user_id: string;
  items: MealItem[];
  kcal_low: number;
  kcal_high: number;
  kcal_final: number;
  protein_g: number;
  fat_g: number;
  carb_g: number;
  eaten_at: string;
  mode?: "after" | "pre";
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

  let body: MealBody;
  try {
    body = await request.json<MealBody>();
  } catch {
    return new Response("Invalid JSON", { status: 400, headers: cors });
  }
  if (!body.user_id || !Array.isArray(body.items) || typeof body.kcal_final !== "number") {
    return new Response("invalid meal payload", { status: 400, headers: cors });
  }

  await ensureUser(env.DB, body.user_id);

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO meals (id, user_id, items_json, kcal_low, kcal_high, kcal_final, protein_g, fat_g, carb_g, mode, eaten_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      body.user_id,
      JSON.stringify(body.items),
      body.kcal_low,
      body.kcal_high,
      body.kcal_final,
      body.protein_g,
      body.fat_g,
      body.carb_g,
      body.mode ?? "after",
      body.eaten_at,
    )
    .run();

  return Response.json({ id }, { headers: cors });
};

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin")) });
};
