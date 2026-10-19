import { expect, it, vi } from "vitest";
import { readStatisticsPages } from "./statistics-pages";

it("reads all pages without an overall history cap", async () => {
  const records = Array.from({ length: 5321 }, (_, index) => ({ id: String(index).padStart(6, "0") }));
  const read = vi.fn(async (after: string | undefined, limit: number) => records.filter((row) => !after || row.id > after).slice(0, limit));
  expect(await readStatisticsPages(read)).toEqual(records);
  expect(read.mock.calls.map((call) => call[0])).toEqual([undefined, "001999", "003999"]);
  expect(read.mock.calls.every((call) => call[1] === 2000)).toBe(true);
});
it("handles empty datasets and exact batch boundaries", async () => {
  expect(await readStatisticsPages(async () => [])).toEqual([]);
  const read = vi.fn().mockResolvedValueOnce([{ id: "a" }, { id: "b" }]).mockResolvedValueOnce([]);
  expect(await readStatisticsPages(read, 2)).toHaveLength(2);
  expect(read).toHaveBeenCalledTimes(2);
});
it("fails instead of looping when a cursor doesn't advance", async () => {
  await expect(readStatisticsPages(async () => [{ id: "a" }], 1)).rejects.toThrow("did not advance");
});
