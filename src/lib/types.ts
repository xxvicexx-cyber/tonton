export type Sex = "male" | "female" | "other";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active";
export type FitnessLevel = "beginner" | "intermediate" | "advanced";

export interface Profile {
  sex: Sex;
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  activity_level: ActivityLevel;
  fitness_level: FitnessLevel;
  avail_minutes: number;
  avoid_exercises: string[];
}

export interface MealItem {
  name: string;
  portion: string;
  kcal_low: number;
  kcal_high: number;
  protein_g: number;
  fat_g: number;
  carb_g: number;
  confidence: number;
}

export interface AnalyzeResult {
  items: MealItem[];
  total: {
    kcal_low: number;
    kcal_high: number;
    protein_g: number;
    fat_g: number;
    carb_g: number;
  };
  notes: string;
}

export interface OffsetExercise {
  key: string;
  label: string;
  mets: number;
  minutes: number;
  kcal: number;
  comment: string;
}

export interface OffsetResult {
  net_surplus: number;
  bmr: number;
  tdee: number;
  exercises: OffsetExercise[];
  message: string;
}

export interface DailySummary {
  date: string;
  intake_kcal: number;
  burned_kcal: number;
  bmr: number;
  tdee: number;
  surplus: number;
  balanced: boolean;
}

export interface CoachMessage {
  role: "user" | "assistant";
  content: string;
}

export interface WeeklyDay {
  date: string;
  intake_kcal: number;
  burned_kcal: number;
  surplus: number;
  balanced: boolean;
}

export interface WeeklyReport {
  tdee: number;
  days: WeeklyDay[];
  insight: string;
}

export type AppPage = "landing" | "profile" | "home" | "analyzing" | "result" | "coach" | "weekly";
