import { useState } from "react";
import { Button } from "../components/ui/Button";
import type { CoachMessage } from "../lib/types";

interface Props {
  messages: CoachMessage[];
  sending: boolean;
  onSend: (text: string) => void;
  onClose: () => void;
}

export function CoachPage({ messages, sending, onSend, onClose }: Props) {
  const [input, setInput] = useState("");

  const submit = () => {
    const text = input.trim();
    if (!text || sending) return;
    onSend(text);
    setInput("");
  };

  return (
    <div className="max-w-md mx-auto p-4 pb-4 flex flex-col h-screen">
      <div className="flex items-center justify-between mb-3">
        <h1 className="font-bold text-lg">コーチに相談</h1>
        <button onClick={onClose} className="text-sm text-text-secondary underline">
          閉じる
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 mb-3">
        {messages.length === 0 && (
          <p className="text-sm text-text-secondary text-center mt-8">
            この食事について、気になることを聞いてみましょう。
            <br />
            （例:「ラーメン我慢したくない」「膝が悪いから走れない」）
          </p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${
                m.role === "user" ? "bg-accent text-white" : "bg-white border border-border"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {sending && <div className="text-sm text-text-secondary">考え中...</div>}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
          placeholder="メッセージを入力"
          className="flex-1 border border-border rounded-full px-4 py-2 text-sm"
        />
        <Button onClick={submit} disabled={sending || !input.trim()}>
          送信
        </Button>
      </div>
    </div>
  );
}
