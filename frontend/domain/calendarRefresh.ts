// Coalesce changes during an active feed request. A disconnect is also a
// version change, even if the new version is the initial empty string.
export function calendarRefreshQueue(refresh: () => Promise<void>) {
  let latest = "";
  let applied = "";
  let running = false;
  let disposed = false;
  return {
    dispose() { disposed = true; },
    async update(version: string) {
      latest = version;
      if (running || disposed) return;
      running = true;
      try {
        while (!disposed && applied !== latest) {
          const requested = latest;
          try {
            await refresh();
            applied = requested;
          } catch {
            if (requested === latest) break;
          }
        }
      } finally { running = false; }
    },
  };
}
