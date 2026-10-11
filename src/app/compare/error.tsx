"use client";

import Link from "next/link";

export default function ComparisonError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-4 py-10">
      <section role="alert" className="cp-panel p-6">
        <h1 className="text-xl font-semibold">VS比較を読み込めませんでした</h1>
        <p className="mt-3 text-sm text-[var(--muted)]">接続が一時的に失敗した可能性があります。再試行するか、プレイヤーを選び直してください。</p>
        {error.digest ? <p className="mt-2 font-mono text-xs">エラーID: {error.digest}</p> : null}
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={retry} className="cp-button-primary">再試行</button>
          <Link href="/compare" prefetch={false} className="rounded-md border px-4 py-2 text-sm">プレイヤーを選び直す</Link>
          <Link href="/dashboard" prefetch={false} className="rounded-md border px-4 py-2 text-sm">管理画面へ</Link>
        </div>
      </section>
    </main>
  );
}
