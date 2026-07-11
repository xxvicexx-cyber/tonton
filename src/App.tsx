import { useEffect, useState } from "react";
import { LandingPage } from "./pages/LandingPage";
import { HomePage } from "./pages/HomePage";
import { ProfilePage } from "./pages/ProfilePage";
import { AnalyzingPage } from "./pages/AnalyzingPage";
import { ResultPage, type ConfirmedMealInput } from "./pages/ResultPage";
import { CoachPage } from "./pages/CoachPage";
import { WeeklyReportPage } from "./pages/WeeklyReportPage";
import {
  analyzeMeal,
  coachChat,
  fetchProfile,
  getOffset,
  getSummary,
  getWeeklyReport,
  saveMeal,
  saveProfile,
  saveWorkout,
} from "./lib/api";
import { encodeImageForUpload } from "./lib/image";
import type {
  AnalyzeResult,
  AppPage,
  CoachMessage,
  DailySummary,
  OffsetExercise,
  OffsetResult,
  Profile,
  WeeklyReport,
} from "./lib/types";

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function App() {
  const [page, setPage] = useState<AppPage>("landing");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [summary, setSummary] = useState<DailySummary | null>(null);

  const [captureMode, setCaptureMode] = useState<"after" | "pre">("after");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [analyzeResult, setAnalyzeResult] = useState<AnalyzeResult | null>(null);
  const [offset, setOffset] = useState<OffsetResult | null>(null);
  const [offsetLoading, setOffsetLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logged, setLogged] = useState(false);
  const [savedMealId, setSavedMealId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([]);
  const [coachSending, setCoachSending] = useState(false);

  const [weeklyReport, setWeeklyReport] = useState<WeeklyReport | null>(null);
  const [weeklyLoading, setWeeklyLoading] = useState(false);

  const refreshSummary = async () => {
    try {
      setSummary(await getSummary(todayStr()));
    } catch {
      /* サマリ取得失敗は非致命的（プロフィール未登録時など） */
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const p = await fetchProfile();
        setProfile(p);
        if (p) {
          setPage("home");
          await refreshSummary();
        }
      } finally {
        setProfileLoaded(true);
      }
    })();
  }, []);

  const handleSaveProfile = async (p: Profile) => {
    await saveProfile(p);
    setProfile(p);
    setPage("home");
    await refreshSummary();
  };

  const handleFileSelect = async (file: File, mode: "after" | "pre") => {
    setError(null);
    setOffset(null);
    setAnalyzeResult(null);
    setLogged(false);
    setCaptureMode(mode);
    try {
      const encoded = await encodeImageForUpload(file);
      setImagePreview(encoded.dataUrl);
      setPage("analyzing");
      const result = await analyzeMeal(encoded.base64, encoded.mediaType);
      setAnalyzeResult(result);
      setPage("result");
    } catch (err) {
      setError(err instanceof Error ? err.message : "解析に失敗しました");
      setPage("home");
    }
  };

  const handleConfirm = async (input: ConfirmedMealInput) => {
    setSaving(true);
    setError(null);
    try {
      // オフセット計算は「まだ保存されていない今日の食事」を前提に今日の合計へ加算するため、
      // 保存(saveMeal)より先に呼ぶこと（順序を入れ替えると二重加算になる）。
      setOffsetLoading(true);
      const summaryLine = input.items.map((it) => it.name).join("、");
      const offsetResult = await getOffset(input.kcal_final, summaryLine);
      setOffset(offsetResult);
      const { id } = await saveMeal({ ...input, eaten_at: new Date().toISOString() });
      setSavedMealId(id);
      await refreshSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
      setOffsetLoading(false);
    }
  };

  // 食べる前モード: 保存せずに相殺運動だけプレビューする
  const handlePreview = async (input: ConfirmedMealInput) => {
    setError(null);
    setOffsetLoading(true);
    try {
      const summaryLine = input.items.map((it) => it.name).join("、");
      const offsetResult = await getOffset(input.kcal_final, summaryLine);
      setOffset(offsetResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "計算に失敗しました");
    } finally {
      setOffsetLoading(false);
    }
  };

  // 食べる前モードのプレビュー後、実際に食べたことを記録する
  const handleLogAfterPreview = async (input: ConfirmedMealInput) => {
    setSaving(true);
    setError(null);
    try {
      const { id } = await saveMeal({ ...input, eaten_at: new Date().toISOString() });
      setSavedMealId(id);
      await refreshSummary();
      setLogged(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  const handleLogWorkout = async (ex: OffsetExercise) => {
    await saveWorkout({
      meal_id: savedMealId ?? undefined,
      exercise: ex.label,
      mets: ex.mets,
      minutes: ex.minutes,
      kcal_burned: ex.kcal,
      done_at: new Date().toISOString(),
    });
    await refreshSummary();
  };

  const handleDiscard = () => {
    setAnalyzeResult(null);
    setOffset(null);
    setImagePreview(null);
    setLogged(false);
    setSavedMealId(null);
    setPage("home");
  };

  const handleOpenCoach = () => {
    setCoachMessages([]);
    setPage("coach");
  };

  const handleCoachSend = async (text: string) => {
    const next: CoachMessage[] = [...coachMessages, { role: "user", content: text }];
    setCoachMessages(next);
    setCoachSending(true);
    try {
      const reply = await coachChat(next, { analyzeResult: analyzeResult ?? undefined, summary: summary ?? undefined });
      setCoachMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch (err) {
      setCoachMessages((prev) => [
        ...prev,
        { role: "assistant", content: "すみません、応答に失敗しました。もう一度お試しください。" },
      ]);
      console.error(err);
    } finally {
      setCoachSending(false);
    }
  };

  const handleOpenWeekly = async () => {
    setPage("weekly");
    setWeeklyLoading(true);
    try {
      setWeeklyReport(await getWeeklyReport());
    } catch (err) {
      setError(err instanceof Error ? err.message : "週次レポートの取得に失敗しました");
    } finally {
      setWeeklyLoading(false);
    }
  };

  const handleRetake = () => {
    setAnalyzeResult(null);
    setOffset(null);
    setImagePreview(null);
    setLogged(false);
    setSavedMealId(null);
    setPage("home");
  };

  if (!profileLoaded) {
    return <div className="min-h-screen flex items-center justify-center text-text-secondary">読み込み中...</div>;
  }

  return (
    <div className="min-h-screen">
      {error && (
        <div className="bg-balance-over text-white text-sm text-center py-2 px-4">{error}</div>
      )}

      {page === "landing" && <LandingPage onStart={() => setPage("profile")} />}

      {page === "profile" && <ProfilePage initial={profile} onSave={handleSaveProfile} />}

      {page === "home" && (
        <HomePage
          summary={summary}
          onFileSelect={handleFileSelect}
          onOpenProfile={() => setPage("profile")}
          onOpenWeekly={handleOpenWeekly}
        />
      )}

      {page === "analyzing" && <AnalyzingPage imagePreview={imagePreview} />}

      {page === "result" && analyzeResult && (
        <ResultPage
          mode={captureMode}
          imagePreview={imagePreview}
          analyzeResult={analyzeResult}
          offset={offset}
          offsetLoading={offsetLoading}
          saving={saving}
          logged={logged}
          onConfirm={handleConfirm}
          onPreview={handlePreview}
          onLogAfterPreview={handleLogAfterPreview}
          onOpenCoach={handleOpenCoach}
          onRetake={handleRetake}
          onDiscard={handleDiscard}
          onLogWorkout={handleLogWorkout}
        />
      )}

      {page === "weekly" && (
        <WeeklyReportPage
          report={weeklyReport}
          loading={weeklyLoading}
          onClose={() => setPage("home")}
        />
      )}

      {page === "coach" && (
        <CoachPage
          messages={coachMessages}
          sending={coachSending}
          onSend={handleCoachSend}
          onClose={() => {
            setPage("home");
            refreshSummary();
          }}
        />
      )}
    </div>
  );
}
