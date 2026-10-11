import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ComparisonLauncher } from "./comparison-launcher";
import Loading from "../app/compare/loading";
import ErrorPage from "../app/compare/error";
import NotFound from "../app/compare/not-found";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/osu/modes", () => import("../lib/osu/modes"));
const players = [{ osuUserId: 1, username: "Alice" }, { osuUserId: 2, username: "Bob" }];

describe("VS comparison navigation", () => {
  it("labels the selectors and starts with distinct opponents in the requested mode", () => {
    const html = renderToStaticMarkup(<ComparisonLauncher players={players} initialLeftOsuId={2} initialMode="mania" />);
    for (const label of ["プレイヤー1", "プレイヤー2", "モード"]) expect(html).toContain(`aria-label="${label}"`);
    expect(html).toContain('value="2" selected=""');
    expect(html).toContain('value="1" selected=""');
    expect(html).toContain('value="mania" selected=""');
    expect(html).toContain('aria-busy="false"');
  });

  it("retains profile comparison with a locked player", () => {
    const html = renderToStaticMarkup(<ComparisonLauncher players={players} initialLeftOsuId={1} lockLeft />);
    expect(html).toContain('aria-label="比較する相手"');
    expect(html).not.toContain('aria-label="プレイヤー1"');
  });

  it("explains when there are not enough players", () => {
    expect(renderToStaticMarkup(<ComparisonLauncher players={players.slice(0, 1)} />)).toContain("2人以上必要");
  });

  it("shows a loading announcement with a working escape route", () => {
    const html = renderToStaticMarkup(<Loading />);
    expect(html).toContain('role="status"');
    expect(html).toContain("読み込んでいます");
    expect(html).toContain('href="/dashboard"');
  });

  it("offers recovery without exposing a raw server error", () => {
    const html = renderToStaticMarkup(<ErrorPage error={Object.assign(new Error("sensitive connection string"), { digest: "VS123" })} retry={vi.fn()} />);
    expect(html).toContain("VS123");
    expect(html).toContain("再試行");
    expect(html).toContain('href="/compare"');
    expect(html).not.toContain("sensitive connection string");
  });

  it("lets outdated player links return to player selection", () => {
    expect(renderToStaticMarkup(<NotFound />)).toContain('href="/compare"');
  });
});
