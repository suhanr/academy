import type { BuilderStore, Draft } from "./store";

// Work the server does not have yet (a question without its answer, the last words before the
// browser was closed) is also written down in this browser, and is back when the course is opened
// here again.

/** Raise the number when the form of a quiz or practice changes: copies in the old form are then left alone. */
const FORM = 1;

/**
 * Keeps a copy of the store's drafts. Returns how to stop and forget it, for a deleted course.
 *
 * Of several tabs with the same course only one looks after the copy, or each would erase the
 * work of the others. When it is closed, the next one takes over what it left. Without `locks`
 * (a page without https) there is no copy.
 */
export function keepDrafts(store: BuilderStore): () => void {
  const key = `builder-drafts-${FORM}:${store.id}`;
  const over = new AbortController();
  void navigator.locks
    ?.request(key, { signal: over.signal }, () => {
      store.restore(read(key));
      let written: unknown;
      const write = () => {
        const { drafts } = store.state;
        if (drafts === written) return;
        written = drafts;
        try {
          if (Object.keys(drafts).length > 0) localStorage.setItem(key, JSON.stringify(drafts));
          else localStorage.removeItem(key);
        } catch {
          // The browser gives no room: the work is still on the page.
        }
      };
      write();
      const stop = store.subscribe(write);
      return new Promise<void>((done) =>
        over.signal.addEventListener("abort", () => {
          stop();
          localStorage.removeItem(key);
          done();
        }),
      );
    })
    .catch(() => undefined);
  return () => over.abort();
}

function read(key: string): Record<string, Draft> {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, Draft> | null) ?? {};
  } catch {
    return {};
  }
}
