import { useState } from "react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { METS_TABLE } from "../lib/bmr";
import type { ActivityLevel, FitnessLevel, Profile, Sex } from "../lib/types";

const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: "male", label: "男性" },
  { value: "female", label: "女性" },
  { value: "other", label: "その他・回答しない" },
];

const ACTIVITY_OPTIONS: { value: ActivityLevel; label: string; desc: string }[] = [
  { value: "sedentary", label: "座り仕事中心", desc: "ほぼ座って過ごす" },
  { value: "light", label: "軽い活動", desc: "たまに歩く・軽い家事" },
  { value: "moderate", label: "適度な活動", desc: "立ち仕事・週数回運動" },
  { value: "active", label: "活発", desc: "日常的に体を動かす" },
];

const FITNESS_OPTIONS: { value: FitnessLevel; label: string }[] = [
  { value: "beginner", label: "初心者" },
  { value: "intermediate", label: "中級者" },
  { value: "advanced", label: "上級者" },
];

const DEFAULT_PROFILE: Profile = {
  sex: "other",
  birth_year: 1990,
  height_cm: 165,
  weight_kg: 60,
  activity_level: "light",
  fitness_level: "beginner",
  avail_minutes: 20,
  avoid_exercises: [],
};

interface Props {
  initial: Profile | null;
  onSave: (profile: Profile) => Promise<void>;
}

export function ProfilePage({ initial, onSave }: Props) {
  const [profile, setProfile] = useState<Profile>(initial ?? DEFAULT_PROFILE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAvoid = (key: string) => {
    setProfile((p) => ({
      ...p,
      avoid_exercises: p.avoid_exercises.includes(key)
        ? p.avoid_exercises.filter((k) => k !== key)
        : [...p.avoid_exercises, key],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-md mx-auto p-4 pb-24">
      <h1 className="text-xl font-bold mb-1">プロフィール</h1>
      <p className="text-sm text-text-secondary mb-4">
        あなたの体格・活動量に合わせて相殺運動を計算します。医療的な助言ではなく概算の目安です。
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card>
          <label className="block text-sm font-medium mb-2">性別</label>
          <div className="flex gap-2 flex-wrap">
            {SEX_OPTIONS.map((opt) => (
              <button
                type="button"
                key={opt.value}
                onClick={() => setProfile((p) => ({ ...p, sex: opt.value }))}
                className={`px-3 py-1.5 rounded-full text-sm border ${
                  profile.sex === opt.value
                    ? "bg-accent text-white border-accent"
                    : "border-border text-text-secondary"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </Card>

        <Card className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">生年</label>
            <input
              type="number"
              value={profile.birth_year}
              onChange={(e) => setProfile((p) => ({ ...p, birth_year: Number(e.target.value) }))}
              className="w-full border border-border rounded-lg px-2 py-1.5"
              min={1920}
              max={new Date().getFullYear() - 10}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">身長(cm)</label>
            <input
              type="number"
              value={profile.height_cm}
              onChange={(e) => setProfile((p) => ({ ...p, height_cm: Number(e.target.value) }))}
              className="w-full border border-border rounded-lg px-2 py-1.5"
              min={100}
              max={230}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">体重(kg)</label>
            <input
              type="number"
              value={profile.weight_kg}
              onChange={(e) => setProfile((p) => ({ ...p, weight_kg: Number(e.target.value) }))}
              className="w-full border border-border rounded-lg px-2 py-1.5"
              min={30}
              max={200}
            />
          </div>
        </Card>

        <Card>
          <label className="block text-sm font-medium mb-2">普段の活動量</label>
          <div className="space-y-2">
            {ACTIVITY_OPTIONS.map((opt) => (
              <button
                type="button"
                key={opt.value}
                onClick={() => setProfile((p) => ({ ...p, activity_level: opt.value }))}
                className={`w-full text-left px-3 py-2 rounded-lg border ${
                  profile.activity_level === opt.value
                    ? "border-accent bg-accent/10"
                    : "border-border"
                }`}
              >
                <div className="font-medium text-sm">{opt.label}</div>
                <div className="text-xs text-text-secondary">{opt.desc}</div>
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <label className="block text-sm font-medium mb-2">運動の体力レベル</label>
          <div className="flex gap-2">
            {FITNESS_OPTIONS.map((opt) => (
              <button
                type="button"
                key={opt.value}
                onClick={() => setProfile((p) => ({ ...p, fitness_level: opt.value }))}
                className={`flex-1 px-3 py-1.5 rounded-lg text-sm border ${
                  profile.fitness_level === opt.value
                    ? "bg-accent text-white border-accent"
                    : "border-border text-text-secondary"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <label className="block text-sm font-medium mb-2">
            1日に運動に使える時間: {profile.avail_minutes}分
          </label>
          <input
            type="range"
            min={5}
            max={90}
            step={5}
            value={profile.avail_minutes}
            onChange={(e) => setProfile((p) => ({ ...p, avail_minutes: Number(e.target.value) }))}
            className="w-full accent-accent"
          />
        </Card>

        <Card>
          <label className="block text-sm font-medium mb-2">避けたい運動（膝・腰など）</label>
          <div className="flex flex-wrap gap-2">
            {Object.entries(METS_TABLE).map(([key, ex]) => (
              <button
                type="button"
                key={key}
                onClick={() => toggleAvoid(key)}
                className={`px-3 py-1.5 rounded-full text-sm border ${
                  profile.avoid_exercises.includes(key)
                    ? "bg-balance-over/10 border-balance-over text-balance-over"
                    : "border-border text-text-secondary"
                }`}
              >
                {ex.label}
              </button>
            ))}
          </div>
        </Card>

        {error && <p className="text-sm text-balance-over">{error}</p>}

        <Button type="submit" disabled={saving} className="w-full">
          {saving ? "保存中..." : "保存してはじめる"}
        </Button>
      </form>
    </div>
  );
}
