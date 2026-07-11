// BMR/TDEE・METs消費計算ユーティリティ（純ロジック）
// 参照: SPEC-calorie-coach.md 9-2. Offset Engine

export type Sex = "male" | "female" | "other";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active";

export interface BmrInput {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
}

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

/** Mifflin-St Jeor式。sex=otherは男女係数の中間値を採用（過小/過大評価を避ける中立値）。 */
export function calculateBMR({ sex, weightKg, heightCm, age }: BmrInput): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  const sexOffset = sex === "male" ? 5 : sex === "female" ? -161 : -78;
  return Math.round(base + sexOffset);
}

export function calculateAge(birthYear: number, today: Date = new Date()): number {
  return today.getFullYear() - birthYear;
}

export function calculateTDEE(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * ACTIVITY_MULTIPLIERS[activityLevel]);
}

/** METs参考値（SPEC 9-2） */
export const METS_TABLE = {
  brisk_walk: { label: "早歩き", mets: 4.3 },
  jogging: { label: "ジョギング", mets: 7.0 },
  cycling_light: { label: "サイクリング(軽)", mets: 6.8 },
  bodyweight_squat: { label: "自重スクワット", mets: 5.0 },
  stair_climbing: { label: "階段昇降", mets: 8.0 },
  swimming_light: { label: "水泳(軽)", mets: 6.0 },
} as const;

export type ExerciseKey = keyof typeof METS_TABLE;

/** kcal/min = METs × 3.5 × 体重kg / 200 */
export function calculateKcalPerMinute(mets: number, weightKg: number): number {
  return (mets * 3.5 * weightKg) / 200;
}

export function calculateKcalBurned(mets: number, weightKg: number, minutes: number): number {
  return Math.round(calculateKcalPerMinute(mets, weightKg) * minutes);
}

/** 指定kcalを消費するために必要な分数（切り上げ） */
export function calculateMinutesToBurn(targetKcal: number, mets: number, weightKg: number): number {
  const perMin = calculateKcalPerMinute(mets, weightKg);
  if (perMin <= 0) return 0;
  return Math.ceil(targetKcal / perMin);
}

/**
 * 純余剰 = 摂取 - TDEE（マイナスにはならない。全摂取ではなくTDEEを超えた分だけを相殺対象にする）。
 * SPEC差別化①: 「全部を運動で消す」前提を押し付けない。
 */
export function calculateNetSurplus(intakeKcal: number, tdee: number): number {
  return Math.max(0, Math.round(intakeKcal - tdee));
}

/**
 * 安全ガード: 提案する目標摂取量がBMRを下回っていないか。
 * SPEC 3. 安全設計: BMR未満の摂取目標を提示しない。
 */
export function isBelowSafeIntake(targetIntakeKcal: number, bmr: number): boolean {
  return targetIntakeKcal < bmr;
}
