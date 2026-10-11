import Link from "next/link";

export default function ComparisonNotFound() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-4 py-10">
      <h1 className="text-xl font-semibold">比較するプレイヤーが見つかりません</h1>
      <p className="mt-3 text-sm text-[var(--muted)]">登録済みのプレイヤーを選んで比較してください。</p>
      <Link href="/compare" prefetch={false} className="cp-button-primary mt-5 inline-flex">プレイヤーを選び直す</Link>
    </main>
  );
}
