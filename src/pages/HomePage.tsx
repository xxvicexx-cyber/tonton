import { useRef } from "react";
import { Card } from "../components/ui/Card";
import type { DailySummary } from "../lib/types";

interface Props {
  summary: DailySummary | null;
  onFileSelect: (file: File, mode: "after" | "pre") => void;
  onOpenProfile: () => void;
  onOpenWeekly: () => void;
}

export function HomePage({ summary, onFileSelect, onOpenProfile, onOpenWeekly }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingMode = useRef<"after" | "pre">("after");

  const balanceRatio = summary && summary.tdee > 0
    ? Math.min(1, summary.intake_kcal / summary.tdee)
    : 0;

  const openPicker = (mode: "after" | "pre") => {
    pendingMode.current = mode;
    inputRef.current?.click();
  };

  return (
    <div className="max-w-md mx-auto p-4 pb-24">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">Tonton</h1>
        <div className="flex gap-3">
          <button onClick={onOpenWeekly} className="text-sm text-text-secondary underline">
            週次レポート
          </button>
          <button onClick={onOpenProfile} className="text-sm text-text-secondary underline">
            プロフィール
          </button>
        </div>
      </div>

      <Card className="mb-4">
        <p className="text-sm text-text-secondary mb-2">今日のバランス</p>
        {summary ? (
          <>
            <div className="flex justify-between text-sm mb-1">
              <span>摂取 {summary.intake_kcal} kcal</span>
              <span>目安 {summary.tdee} kcal</span>
            </div>
            <div className="h-3 rounded-full bg-surface overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  summary.surplus > 0 ? "bg-balance-warn" : "bg-balance-good"
                }`}
                style={{ width: `${Math.round(balanceRatio * 100)}%` }}
              />
            </div>
            {summary.surplus > 0 ? (
              <p className="text-sm text-balance-warn mt-2">
                純余剰 {summary.surplus} kcal — 相殺できる運動を見てみましょう
              </p>
            ) : (
              <p className="text-sm text-balance-good mt-2">今日はバランスが取れています</p>
            )}
          </>
        ) : (
          <p className="text-sm text-text-secondary">まだ記録がありません。最初の一枚を撮ってみましょう。</p>
        )}
      </Card>

      <button
        onClick={() => openPicker("after")}
        className="w-full aspect-square max-h-72 rounded-3xl bg-accent text-white flex flex-col items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-transform"
      >
        <span className="text-5xl">📷</span>
        <span className="font-medium text-lg">食事を撮る</span>
      </button>

      <button
        onClick={() => openPicker("pre")}
        className="w-full mt-3 py-3 rounded-2xl border border-dashed border-accent text-accent text-sm font-medium"
      >
        🤔 食べる前に確認する
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFileSelect(file, pendingMode.current);
          e.target.value = "";
        }}
      />

      <p className="text-xs text-text-secondary text-center mt-4">
        写真は解析後すぐに破棄されます。カロリー値はあくまで概算です。
      </p>
    </div>
  );
}
