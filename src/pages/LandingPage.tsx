import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";

interface Props {
  onStart: () => void;
}

const DIFFERENTIATORS = [
  {
    icon: "🔄",
    title: "カロリー逆算",
    body: "「食べたら終わり」ではなく、その場で相殺運動を提案。全部を運動で消す必要はありません。今日の「純余剰」分だけが対象です。",
  },
  {
    icon: "💬",
    title: "相談できるコーチ",
    body: "「ラーメン我慢したくない」「膝が悪いから走れない」——記録するだけでなく、状況に合わせて一緒に考えます。",
  },
  {
    icon: "🚶",
    title: "続けられる処方だけ",
    body: "体力レベルや使える時間、避けたい運動を登録。フルマラソン分の運動のような、続かないメニューは出しません。",
  },
];

export function LandingPage({ onStart }: Props) {
  return (
    <div className="max-w-md mx-auto px-5 pt-14 pb-10">
      <div className="text-center mb-10">
        <div className="text-6xl mb-4">🐷</div>
        <h1 className="text-3xl font-bold mb-2">Tonton</h1>
        <p className="text-lg text-text-primary font-medium">撮って、相殺。</p>
        <p className="text-sm text-text-secondary mt-3 leading-relaxed">
          食事の写真を1枚撮るだけで、AIがカロリーを概算し、
          <br />
          その場であなた専用の「相殺運動」を処方します。
        </p>
      </div>

      <div className="space-y-3 mb-8">
        {DIFFERENTIATORS.map((d) => (
          <Card key={d.title} className="flex gap-3 items-start">
            <span className="text-2xl leading-none">{d.icon}</span>
            <div>
              <p className="font-semibold text-sm mb-1">{d.title}</p>
              <p className="text-xs text-text-secondary leading-relaxed">{d.body}</p>
            </div>
          </Card>
        ))}
      </div>

      <Button onClick={onStart} className="w-full text-base py-3">
        はじめる
      </Button>

      <div className="mt-6 space-y-1.5 text-center">
        <p className="text-xs text-text-secondary">
          極端な食事制限は勧めません。体重ではなく「バランス」を大切にします。
        </p>
        <p className="text-xs text-text-secondary">写真は解析後すぐに破棄され、保存されません。</p>
      </div>
    </div>
  );
}
