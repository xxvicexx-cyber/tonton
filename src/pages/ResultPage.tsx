import { useMemo, useState } from "react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import type { AnalyzeResult, MealItem, OffsetExercise, OffsetResult } from "../lib/types";

interface EditableItem extends MealItem {
  multiplier: number;
  removed: boolean;
}

function toEditable(items: MealItem[]): EditableItem[] {
  return items.map((it) => ({ ...it, multiplier: 1, removed: false }));
}

function scaledRange(item: EditableItem): [number, number] {
  return [Math.round(item.kcal_low * item.multiplier), Math.round(item.kcal_high * item.multiplier)];
}

export interface ConfirmedMealInput {
  items: MealItem[];
  kcal_low: number;
  kcal_high: number;
  kcal_final: number;
  protein_g: number;
  fat_g: number;
  carb_g: number;
}

interface Props {
  mode: "after" | "pre";
  imagePreview: string | null;
  analyzeResult: AnalyzeResult;
  offset: OffsetResult | null;
  offsetLoading: boolean;
  saving: boolean;
  logged: boolean;
  onConfirm: (input: ConfirmedMealInput) => void;
  onPreview: (input: ConfirmedMealInput) => void;
  onLogAfterPreview: (input: ConfirmedMealInput) => void;
  onOpenCoach: () => void;
  onRetake: () => void;
  onDiscard: () => void;
  onLogWorkout: (exercise: OffsetExercise) => Promise<void>;
}

export function ResultPage({
  mode,
  imagePreview,
  analyzeResult,
  offset,
  offsetLoading,
  saving,
  logged,
  onConfirm,
  onPreview,
  onLogAfterPreview,
  onOpenCoach,
  onRetake,
  onDiscard,
  onLogWorkout,
}: Props) {
  const [items, setItems] = useState<EditableItem[]>(() => toEditable(analyzeResult.items));
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKcal, setNewKcal] = useState(200);
  const [doneKeys, setDoneKeys] = useState<Set<string>>(new Set());
  const [loggingKey, setLoggingKey] = useState<string | null>(null);

  const handleLogWorkout = async (ex: OffsetExercise) => {
    setLoggingKey(ex.key);
    try {
      await onLogWorkout(ex);
      setDoneKeys((prev) => new Set(prev).add(ex.key));
    } finally {
      setLoggingKey(null);
    }
  };

  const active = items.filter((it) => !it.removed);

  const totals = useMemo(() => {
    let low = 0;
    let high = 0;
    let protein = 0;
    let fat = 0;
    let carb = 0;
    for (const it of active) {
      const [l, h] = scaledRange(it);
      low += l;
      high += h;
      protein += it.protein_g * it.multiplier;
      fat += it.fat_g * it.multiplier;
      carb += it.carb_g * it.multiplier;
    }
    return {
      low: Math.round(low),
      high: Math.round(high),
      final: Math.round((low + high) / 2),
      protein: Math.round(protein),
      fat: Math.round(fat),
      carb: Math.round(carb),
    };
  }, [active]);

  const updateMultiplier = (idx: number, multiplier: number) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, multiplier } : it)));
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, removed: true } : it)));
  };

  const addItem = () => {
    if (!newName.trim()) return;
    setItems((prev) => [
      ...prev,
      {
        name: newName.trim(),
        portion: "1人前",
        kcal_low: Math.round(newKcal * 0.85),
        kcal_high: Math.round(newKcal * 1.15),
        protein_g: 0,
        fat_g: 0,
        carb_g: 0,
        confidence: 0.5,
        multiplier: 1,
        removed: false,
      },
    ]);
    setNewName("");
    setNewKcal(200);
    setShowAddForm(false);
  };

  const buildInput = (): ConfirmedMealInput => ({
    items: active.map(({ multiplier, removed: _removed, ...rest }) => ({
      ...rest,
      kcal_low: Math.round(rest.kcal_low * multiplier),
      kcal_high: Math.round(rest.kcal_high * multiplier),
      protein_g: Math.round(rest.protein_g * multiplier),
      fat_g: Math.round(rest.fat_g * multiplier),
      carb_g: Math.round(rest.carb_g * multiplier),
    })),
    kcal_low: totals.low,
    kcal_high: totals.high,
    kcal_final: totals.final,
    protein_g: totals.protein,
    fat_g: totals.fat,
    carb_g: totals.carb,
  });

  const handleConfirm = () => onConfirm(buildInput());
  const handlePreview = () => onPreview(buildInput());
  const handleLogAfterPreview = () => onLogAfterPreview(buildInput());

  return (
    <div className="max-w-md mx-auto p-4 pb-24 space-y-4">
      {mode === "pre" && (
        <div className="bg-accent/10 text-accent text-sm font-medium rounded-xl px-3 py-2 text-center">
          🤔 食べる前の確認モード — まだ記録されません
        </div>
      )}

      {imagePreview && (
        <img src={imagePreview} alt="解析した食事" className="w-full h-48 object-cover rounded-2xl" />
      )}

      <Card>
        <div className="flex justify-between items-baseline mb-1">
          <h2 className="font-bold text-lg">
            {totals.low}〜{totals.high} kcal
          </h2>
          <span className="text-xs text-text-secondary">あくまで概算です</span>
        </div>
        <p className="text-sm text-text-secondary">
          P{totals.protein}g / F{totals.fat}g / C{totals.carb}g
        </p>
        {analyzeResult.notes && <p className="text-sm text-text-secondary mt-2">{analyzeResult.notes}</p>}
      </Card>

      <div className="space-y-2">
        {items.map((it, idx) =>
          it.removed ? null : (
            <Card key={idx} className="space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-medium">{it.name}</p>
                  <p className="text-xs text-text-secondary">
                    {it.portion} ・ 確度{Math.round(it.confidence * 100)}%
                  </p>
                </div>
                <button onClick={() => removeItem(idx)} className="text-text-secondary text-sm">
                  削除
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0.3}
                  max={2}
                  step={0.1}
                  value={it.multiplier}
                  onChange={(e) => updateMultiplier(idx, Number(e.target.value))}
                  className="flex-1 accent-accent"
                />
                <span className="text-sm w-24 text-right">
                  {scaledRange(it)[0]}〜{scaledRange(it)[1]} kcal
                </span>
              </div>
            </Card>
          ),
        )}
      </div>

      {showAddForm ? (
        <Card className="space-y-2">
          <input
            type="text"
            placeholder="品目名"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full border border-border rounded-lg px-2 py-1.5"
          />
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={newKcal}
              onChange={(e) => setNewKcal(Number(e.target.value))}
              className="w-24 border border-border rounded-lg px-2 py-1.5"
            />
            <span className="text-sm text-text-secondary">kcal目安</span>
          </div>
          <div className="flex gap-2">
            <Button type="button" onClick={addItem} className="flex-1">
              追加
            </Button>
            <Button type="button" variant="secondary" onClick={() => setShowAddForm(false)} className="flex-1">
              キャンセル
            </Button>
          </div>
        </Card>
      ) : (
        <button
          onClick={() => setShowAddForm(true)}
          className="w-full text-sm text-accent border border-dashed border-accent rounded-xl py-2"
        >
          ＋ 品目を追加
        </button>
      )}

      {offset && (
        <Card className="space-y-3">
          <h3 className="font-bold">相殺運動</h3>
          {offset.net_surplus > 0 ? (
            <>
              <p className="text-sm text-text-secondary">
                {mode === "pre"
                  ? `これを食べると純余剰は約${offset.net_surplus}kcal になります。食べる場合の目安です（全部を運動で消す必要はありません）。`
                  : `今日の純余剰 約${offset.net_surplus}kcal 分を相殺する目安です（全部を運動で消す必要はありません）。`}
              </p>
              <div className="space-y-2">
                {offset.exercises.map((ex) => {
                  const done = doneKeys.has(ex.key);
                  return (
                    <div key={ex.key} className="flex justify-between items-center bg-surface rounded-lg px-3 py-2 gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-sm">{ex.label}</p>
                        <p className="text-xs text-text-secondary">{ex.comment}</p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="text-sm font-medium whitespace-nowrap">約{ex.minutes}分</span>
                        {done ? (
                          <span className="text-xs text-balance-good font-medium whitespace-nowrap">記録済み✓</span>
                        ) : (
                          <button
                            onClick={() => handleLogWorkout(ex)}
                            disabled={loggingKey === ex.key}
                            className="text-xs text-accent border border-accent rounded-full px-2.5 py-1 whitespace-nowrap disabled:opacity-50"
                          >
                            {loggingKey === ex.key ? "記録中..." : "やった"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-sm text-balance-good">{offset.message}</p>
          )}
        </Card>
      )}
      {offsetLoading && <p className="text-sm text-text-secondary text-center">相殺運動を計算中...</p>}

      <div className="space-y-2">
        {mode === "after" && !offset && !offsetLoading && (
          <Button onClick={handleConfirm} disabled={saving || active.length === 0} className="w-full">
            {saving ? "保存中..." : "この内容で確定する"}
          </Button>
        )}
        {mode === "after" && offset && (
          <Button variant="secondary" onClick={onOpenCoach} className="w-full">
            コーチに相談する
          </Button>
        )}

        {mode === "pre" && !offset && !offsetLoading && (
          <Button onClick={handlePreview} disabled={active.length === 0} className="w-full">
            食べたらどうなるか見る
          </Button>
        )}
        {mode === "pre" && offset && !logged && (
          <>
            <Button onClick={handleLogAfterPreview} disabled={saving} className="w-full">
              {saving ? "記録中..." : "食べたことを記録する"}
            </Button>
            <Button variant="secondary" onClick={onDiscard} className="w-full">
              記録せず閉じる
            </Button>
          </>
        )}
        {mode === "pre" && offset && logged && (
          <>
            <p className="text-sm text-balance-good text-center">記録しました。</p>
            <Button variant="secondary" onClick={onOpenCoach} className="w-full">
              コーチに相談する
            </Button>
          </>
        )}

        <button onClick={onRetake} className="w-full text-sm text-text-secondary py-2">
          撮り直す
        </button>
      </div>
    </div>
  );
}
