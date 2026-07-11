import { getDeviceId } from "./deviceId";
import type { AnalyzeResult, CoachMessage, DailySummary, MealItem, OffsetResult, Profile, WeeklyReport } from "./types";

async function jsonOrThrow<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(text || `リクエストに失敗しました (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function fetchProfile(): Promise<Profile | null> {
  const res = await fetch(`/api/profile?user_id=${getDeviceId()}`);
  if (res.status === 404) return null;
  return jsonOrThrow<Profile>(res);
}

export async function saveProfile(profile: Profile): Promise<void> {
  const res = await fetch("/api/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: getDeviceId(), ...profile }),
  });
  await jsonOrThrow(res);
}

export async function analyzeMeal(imageBase64: string, mediaType: string): Promise<AnalyzeResult> {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: getDeviceId(), image_base64: imageBase64, media_type: mediaType }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(text || `解析に失敗しました (${res.status})`);
  }
  // ストリーミングでテキストを受け取り、完了後にJSONとしてパースする
  const reader = res.body?.getReader();
  if (!reader) return jsonOrThrow<AnalyzeResult>(res);
  const decoder = new TextDecoder();
  let full = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    full += decoder.decode(value, { stream: true });
  }
  return JSON.parse(full) as AnalyzeResult;
}

export async function getOffset(kcalFinal: number, mealItemsSummary: string): Promise<OffsetResult> {
  const res = await fetch("/api/offset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: getDeviceId(), kcal_final: kcalFinal, meal_summary: mealItemsSummary }),
  });
  return jsonOrThrow<OffsetResult>(res);
}

export interface SaveMealInput {
  items: MealItem[];
  kcal_low: number;
  kcal_high: number;
  kcal_final: number;
  protein_g: number;
  fat_g: number;
  carb_g: number;
  eaten_at: string;
}

export async function saveMeal(input: SaveMealInput): Promise<{ id: string }> {
  const res = await fetch("/api/meals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: getDeviceId(), ...input }),
  });
  return jsonOrThrow<{ id: string }>(res);
}

export async function getSummary(date: string): Promise<DailySummary> {
  const res = await fetch(`/api/summary?user_id=${getDeviceId()}&date=${date}`);
  return jsonOrThrow<DailySummary>(res);
}

export async function saveWorkout(input: {
  meal_id?: string;
  exercise: string;
  mets: number;
  minutes: number;
  kcal_burned: number;
  done_at: string;
}): Promise<void> {
  const res = await fetch("/api/workouts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: getDeviceId(), ...input }),
  });
  await jsonOrThrow(res);
}

export async function getWeeklyReport(): Promise<WeeklyReport> {
  const res = await fetch(`/api/weekly?user_id=${getDeviceId()}`);
  return jsonOrThrow<WeeklyReport>(res);
}

export async function coachChat(
  history: CoachMessage[],
  context: { analyzeResult?: AnalyzeResult; summary?: DailySummary },
): Promise<string> {
  const res = await fetch("/api/coach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: getDeviceId(), messages: history, context }),
  });
  const data = await jsonOrThrow<{ reply: string }>(res);
  return data.reply;
}
