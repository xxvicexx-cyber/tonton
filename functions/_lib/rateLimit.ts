export interface RateLimitResult {
  ok: boolean;
  remaining: number;
}

/** 無料プランの1日あたりanalyze回数を制限する。DBエラー時は非致命的にfail-openする。 */
export async function checkAndConsumeAnalyze(
  db: D1Database,
  userId: string,
  dailyLimit: number,
): Promise<RateLimitResult> {
  const today = new Date().toISOString().slice(0, 10);

  const row = await db
    .prepare("SELECT analyze_count FROM rate_limits WHERE user_id = ? AND date = ?")
    .bind(userId, today)
    .first<{ analyze_count: number }>();

  const current = row?.analyze_count ?? 0;
  if (current >= dailyLimit) {
    return { ok: false, remaining: 0 };
  }

  await db
    .prepare(
      `INSERT INTO rate_limits (user_id, date, analyze_count) VALUES (?, ?, 1)
       ON CONFLICT(user_id, date) DO UPDATE SET analyze_count = analyze_count + 1`,
    )
    .bind(userId, today)
    .run();

  return { ok: true, remaining: dailyLimit - current - 1 };
}

export async function ensureUser(db: D1Database, userId: string): Promise<void> {
  await db
    .prepare("INSERT INTO users (id) VALUES (?) ON CONFLICT(id) DO NOTHING")
    .bind(userId)
    .run();
}
