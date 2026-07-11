# 「食べたら終わり」じゃなくて「食べたらどうする」まで面倒を見るアプリを作った話

## はじめに

カロリー管理アプリはたくさんある。写真を撮ればAIが解析してくれるアプリも増えてきた。でも大抵は「記録して終わり」で、そこから先——「じゃあ今日はどうすればいいのか」は結局自分で考えないといけない。

カロリーは分かっても、それを運動にどう換算すればいいのか分からない。「ラーメン食べたら◯分歩けばいい」みたいな感覚を持っている人はそう多くない。

そこで、**食事の写真を撮ると、AIがカロリーを概算した上でその場に「相殺するための運動」まで処方してくれる**アプリを作った。

→ **Tonton**: https://tonton-dy7.pages.dev

---

## どんなアプリか

1. 食事の写真を撮る
2. Claude Visionが品目・カロリー・PFC(たんぱく質/脂質/炭水化物)をレンジで概算
3. 品目や量が違えばスライダーで補正
4. その場で「相殺運動」を提案(早歩き◯分、階段昇降◯分、etc)
5. やった運動は記録、今日・週間のバランスを可視化

**差別化のポイントは「カロリー逆算」**。しかも摂取した分を全部運動で消させるようなことはしない。基礎代謝(BMR)と活動代謝(TDEE)を引いた「今日の純粋な余剰分」だけを相殺対象にする。ラーメンを食べても、その日ちゃんと動いていれば「相殺の必要なし」と出る。

ほかにも:

- **食べる前モード**: 食べる前に撮影して「食べたらどうなるか」を先に確認できる。記録は確定させず、プレビューだけ。
- **対話コーチ**: 「ラーメン我慢したくない」「膝が悪いから走れない」といった相談に答える。解析結果と当日のバランスを文脈として渡してあるので、その日の状況を踏まえた返答になる。
- **週次レポート**: 過去7日のバランス達成日数・運動消費量をグラフで表示。Claudeが一言コメントもつける。

---

## 技術スタック

- **フロント**: Vite + React + TypeScript + Tailwind CSS
- **バックエンド**: Cloudflare Pages Functions(サーバーレス)
- **DB**: Cloudflare D1
- **AI**: Claude API — 解析は `claude-sonnet`、対話コーチの安全性判断は `claude-opus` を使い分け
- **PWA化 → Android化**: manifest.json + Service Worker → Bubblewrap(TWA)でAPK/AABをビルド

ゴルフスイング分析アプリと同じ構成。この構成、インフラコストがほぼゼロなので個人開発と相性がいい。

---

## 実装のポイント

### 1. Offset Engine — 数値はサーバーで計算、Claudeに幻覚させない

運動の提案自体は「どれを選ぶか・どんな順番か・励ましコメント」だけをClaudeに任せて、kcalや分数といった**数値は必ずサーバー側の式で計算**する。LLMに数値計算をさせると微妙にズレることがあるので、ここは徹底して分離した。

```ts
// kcal/min = METs × 3.5 × 体重kg / 200
function calculateKcalPerMinute(mets: number, weightKg: number): number {
  return (mets * 3.5 * weightKg) / 200;
}

// 純余剰 = 摂取 - TDEE（マイナスにはしない）
function calculateNetSurplus(intakeKcal: number, tdee: number): number {
  return Math.max(0, Math.round(intakeKcal - tdee));
}
```

候補の運動リストと計算済みの数値をプロンプトに渡し、「この中から3つ選んで順番とコメントだけ考えて、数値は変更しないで」と明示的に指示する。

### 2. Playwrightで実機検証していて見つけたバグ

UIのスクリーンショットを撮るために実際にアプリを動かしていたら、確定した食事の純余剰が実際の2倍近い数値で表示される不具合に気づいた。原因は単純で、「食事を保存」→「相殺運動を計算」という処理順にしていたところ、計算時点で**保存済みの合計にその食事のkcalをもう一度加算**していた。

```ts
// Before: 保存してから計算 → 二重加算
await saveMeal(input);
const offset = await getOffset(input.kcal_final); // 既に保存済みの分＋もう一度加算

// After: 計算してから保存
const offset = await getOffset(input.kcal_final);
await saveMeal(input);
```

モックデータでの動作確認だけだと気づけなかったタイプのバグで、実際に一連の操作をブラウザで動かして初めて気づいた。地味だけど大事な工程。

### 3. 安全設計 — カロリー系アプリだからこそ

カロリー・ダイエット系のアプリは摂食障害を助長しうるという問題意識があり、プロダクト要件として明文化した。

- 極端な食事制限は勧めない(BMR未満の摂取目標を提示しない)
- 「食べた罪を運動で償う」という罰する表現を禁止
- 体重ではなく「バランスが取れた日」を可視化
- 対話コーチには摂食障害が疑われる相談には専門家受診を促すセーフティプロンプトを設計

コーチのシステムプロンプトはこの部分だけ Opus で設計し、安定運用は Sonnet に任せる、というモデルの使い分けをしている。

### 4. PWA化してAndroidアプリにした話

Webアプリのままでもいいのだが、「アプリっぽく使いたい」というニーズに応えるためTWA(Trusted Web Activity)でAPK化した。これが地味に沼だった。

- Bubblewrap CLIの対話プロンプト(inquirer)は非TTY環境からの自動応答が不安定で、`expect`で自動化してもプロンプトを二重に拾って入力が壊れる
- 署名鍵のパスワード入力だけは `BUBBLEWRAP_KEYSTORE_PASSWORD` / `BUBBLEWRAP_KEY_PASSWORD` 環境変数で完全にスキップできると分かり、これが一番確実だった
- twa-manifest.json は対話initに頼らず `TwaManifest.fromWebManifest(url)` をコードから直接呼んで生成する方が安定する

最終的に署名付きAPK/AABのビルドに成功。Digital Asset Links(`/.well-known/assetlinks.json`)を本体サイトに置くことで、URLバー無しのフル画面起動にも対応した。

---

## アーキテクチャ

```
[ブラウザ/TWA]
  写真 → Canvas でリサイズ → base64
           ↓ POST /api/analyze
[Cloudflare Pages Functions]
  Claude Vision へストリーミング解析依頼
           ↓
  Offset Engine（サーバー計算 + Claudeは選定のみ）
           ↓
  D1 に保存（meals / workouts / daily_summary）
           ↓
[ブラウザ]
  相殺運動を表示 → 「やった」で記録 → サマリ更新
```

---

## 開発期間とコスト

- MVP実装からPhase2機能・PWA化・APK化まで概ね1日で通し
- インフラコストはほぼ無料枠内(Cloudflare Pages / D1)。Claude APIのみ従量課金

---

## 今後

- Stripe課金(無料は1日3枚まで、有料で無制限＋週次レポート等)
- 帳消しストリーク(体重ではなく「バランスが取れた日」を積み上げる仕組み)
- Google Play Console登録・内部テスト配布

---

## 使ってみてください

**Tonton**: https://tonton-dy7.pages.dev

フィードバックお待ちしています。「こういう運動も出してほしい」「ここが使いにくい」などお気軽にどうぞ。

#個人開発 #AI #Claude #Cloudflare #ダイエット #ヘルスケア #TypeScript #React
