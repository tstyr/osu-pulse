/** Serialize edits from buttons, 15s progress refresh and the lyrics ticker. */
export function createPanelWriter() {
  const pending = new Map<string, Promise<boolean>>();
  return (target: string, write: () => Promise<boolean>) => {
    const previous = pending.get(target) ?? Promise.resolve(true);
    const result = previous.catch(() => false).then(write);
    pending.set(target, result);
    void result.finally(() => { if (pending.get(target) === result) pending.delete(target); }).catch(() => undefined);
    return result;
  };
}
