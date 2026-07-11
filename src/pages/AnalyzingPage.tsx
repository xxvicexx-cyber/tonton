export function AnalyzingPage({ imagePreview }: { imagePreview: string | null }) {
  return (
    <div className="max-w-md mx-auto p-4 flex flex-col items-center justify-center min-h-[70vh] gap-4">
      {imagePreview && (
        <img src={imagePreview} alt="解析中の食事" className="w-48 h-48 object-cover rounded-2xl opacity-70" />
      )}
      <div className="animate-pulse text-accent font-medium">解析中...</div>
      <p className="text-sm text-text-secondary text-center">
        品目とカロリーを概算しています。もうすぐです。
      </p>
    </div>
  );
}
