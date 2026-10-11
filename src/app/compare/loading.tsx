import Link from "next/link";

export default function ComparisonLoading() {
  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-10 sm:px-7">
      <Link href="/dashboard" prefetch={false} className="text-sm text-[var(--accent)]">← 管理画面へ</Link>
      <h1 className="mt-6 text-3xl font-semibold">VS比較</h1>
      <p role="status" className="mt-3 text-sm text-[var(--muted)]">保存済みのプレイヤー情報・比較データを読み込んでいます…</p>
      <div aria-hidden="true" className="mt-6 grid gap-4 sm:grid-cols-2">
        {[0, 1].map((index) => <div key={index} className="cp-panel h-44 bg-[var(--surface)]" />)}
        <div className="cp-panel h-80 bg-[var(--surface)] sm:col-span-2" />
      </div>
    </main>
  );
}
