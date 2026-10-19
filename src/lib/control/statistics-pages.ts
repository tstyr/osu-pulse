/** Read bounded indexed batches, without imposing a total history limit. */
export async function readStatisticsPages<T extends { id: string }>(read: (after: string | undefined, limit: number) => Promise<T[]>, size = 2000) {
  const rows: T[] = [];
  let after: string | undefined;
  for (;;) {
    const page = await read(after, size);
    if (!page.length) return rows;
    const next = page.at(-1)!.id;
    if (after && next <= after) throw new Error("Statistics cursor did not advance");
    rows.push(...page);
    if (page.length < size) return rows;
    after = next;
  }
}
