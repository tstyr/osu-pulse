"use client";

import { Activity, RefreshCw } from "lucide-react";
import dynamic from "next/dynamic";
import useSWR from "swr";
import { useState } from "react";
import { MODE_LABELS, OSU_MODES, type OsuMode } from "@/lib/osu/modes";
import { liveRequestOptions, requestJson } from "@/lib/client/request-json";
import { RefreshNotice } from "@/components/control-panel/refresh-notice";

import type { PlayerStatisticsDataset } from "@/lib/control/statistics";

const PlayerStatistics = dynamic(
  () => import("@/components/control-panel/player-statistics").then((module) => module.PlayerStatistics),
  {
    ssr: false,
    loading: () => <StatisticsLoading label="グラフを準備しています" />,
  },
);

function StatisticsLoading({ label = "統計データを読み込んでいます" }: { label?: string }) {
  return (
    <div role="status" aria-busy="true" className="cp-panel grid min-h-[420px] place-items-center p-8 text-center">
      <div>
        <Activity className="mx-auto size-7 animate-pulse text-[#0051c3]" />
        <p className="mt-4 text-sm font-semibold text-[#303846]">{label}</p>
        <p className="mt-1 text-[10px] text-[#7d8795]">選択したモードの全プレイヤー履歴を、小分けに集計しています。</p>
      </div>
    </div>
  );
}

export function PlayerStatisticsLoader() {
  const [mode, setMode] = useState<OsuMode>("osu");
  const { data: dataset, error, isValidating, mutate } = useSWR<PlayerStatisticsDataset>(
    `/api/control/statistics?mode=${mode}`, requestJson,
    { ...liveRequestOptions, revalidateOnFocus: false, revalidateOnReconnect: false, errorRetryCount: 1, dedupingInterval: 60_000 },
  );
  const retry = () => { void mutate().catch(() => undefined); };
  return <>
    <nav aria-label="統計のモード" className="mb-4 flex flex-wrap gap-2">
      {OSU_MODES.map((item) => <button type="button" key={item} aria-pressed={mode === item} onClick={() => setMode(item)} className={`rounded-md border px-4 py-2 text-sm ${mode === item ? "bg-[var(--surface-selected)] font-semibold" : "bg-[var(--panel)]"}`}>{MODE_LABELS[item]}</button>)}
    </nav>
    <RefreshNotice error={error} retry={retry} />
    {dataset ? <>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-3 text-xs text-[#6f7a8c]">
        <span role="status">{dataset.mode !== mode ? `${MODE_LABELS[mode]}を読み込み中（${MODE_LABELS[dataset.mode]}を表示中） · ` : ""}集計 {new Date(dataset.generatedAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })} JST</span>
        <button type="button" onClick={retry} disabled={isValidating} className="inline-flex items-center gap-2 rounded border px-3 py-2 disabled:opacity-50">
          <RefreshCw className={`size-3.5 ${isValidating ? "animate-spin" : ""}`} />統計を更新
        </button>
      </div>
      <PlayerStatistics dataset={dataset} mode={dataset.mode} />
    </> : !error ? <StatisticsLoading /> : null}
  </>;
}
