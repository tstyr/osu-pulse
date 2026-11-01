import { describe, expect, it, vi } from "vitest";
import { createPanelWriter } from "./music-panel-writer";

describe("serialized panel edits", () => {
  it("does not overlap timer/button edits and recovers after an edit failure", async () => {
    const write = createPanelWriter();
    const target = "message-id";
    let finish!: (value: boolean) => void;
    const first = write(target, () => new Promise((resolve) => { finish = resolve; }));
    const next = vi.fn(async () => true);
    const second = write(target, next);
    await Promise.resolve(); await Promise.resolve();
    expect(next).not.toHaveBeenCalled();
    finish(true);
    await Promise.all([first, second]);
    expect(next).toHaveBeenCalledTimes(1);
    await expect(write(target, async () => { throw new Error("deleted"); })).rejects.toThrow("deleted");
    await expect(write(target, async () => true)).resolves.toBe(true);
  });
});
