import { Card } from "../components/ui/Card";
import type { WeeklyReport } from "../lib/types";

interface Props {
  report: WeeklyReport | null;
  loading: boolean;
  onClose: () => void;
}

const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"];

function formatDayLabel(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAY_LABELS[d.getDay()]})`;
}

export function WeeklyReportPage({ report, loading, onClose }: Props) {
  const balancedCount = report ? report.days.filter((d) => d.balanced).length : 0;
  const totalBurned = report ? report.days.reduce((sum, d) => sum + d.burned_kcal, 0) : 0;
  const maxIntake = report ? Math.max(report.tdee, ...report.days.map((d) => d.intake_kcal), 1) : 1;

  return (
    <div className="max-w-md mx-auto p-4 pb-24">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">週次レポート</h1>
        <button onClick={onClose} className="text-sm text-text-secondary underline">
          閉じる
        </button>
      </div>

      {loading && <p className="text-sm text-text-secondary text-center py-10">集計中...</p>}

      {!loading && report && (
        <>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <Card className="text-center">
              <p className="text-xs text-text-secondary mb-1">バランスが取れた日</p>
              <p className="text-2xl font-bold">
                {balancedCount}
                <span className="text-sm font-normal text-text-secondary">/7日</span>
              </p>
            </Card>
            <Card className="text-center">
              <p className="text-xs text-text-secondary mb-1">週の運動消費</p>
              <p className="text-2xl font-bold">
                {totalBurned}
                <span className="text-sm font-normal text-text-secondary">kcal</span>
              </p>
            </Card>
          </div>

          <Card className="mb-4">
            <p className="text-sm font-medium mb-3">日別の摂取量(目安消費に対して)</p>
            <div className="flex items-end justify-between gap-2 h-36">
              {report.days.map((d) => {
                const heightPct = Math.min(100, Math.round((d.intake_kcal / maxIntake) * 100));
                const hasData = d.intake_kcal > 0;
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[10px] text-text-secondary">
                      {hasData ? d.intake_kcal : ""}
                    </span>
                    <div className="w-full bg-surface rounded-t-md relative" style={{ height: "100%" }}>
                      <div
                        className={`absolute bottom-0 w-full rounded-t-md transition-all ${
                          !hasData ? "bg-border" : d.balanced ? "bg-balance-good" : "bg-balance-warn"
                        }`}
                        style={{ height: `${hasData ? heightPct : 4}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-text-secondary whitespace-nowrap">
                      {formatDayLabel(d.date)}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-text-secondary mt-3">
              点線の目安ラインは1日の消費目安({report.tdee}kcal)。緑=バランスが取れた日、黄=純余剰が残った日。
            </p>
          </Card>

          {report.insight && (
            <Card className="mb-4">
              <p className="text-sm font-medium mb-2">今週のひとこと</p>
              <p className="text-sm text-text-secondary leading-relaxed">{report.insight}</p>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
