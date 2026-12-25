const MINUTE = 60_000;
/** Without a sign of the user for this long, it stops: asking renews the session, which would then never end by itself. */
const IDLE = 10 * MINUTE;
const signs = ["pointerdown", "pointermove", "keydown", "scroll"] as const;

/** A minute, twice as long after each failure, 16 at most, and never all the browsers at the same moment. */
export function delay(failures: number, random = Math.random()): number {
  return MINUTE * 2 ** Math.min(failures, 4) * (0.9 + random * 0.2);
}

/** From a route of this site. The status of a refusal is the cause of the error. */
export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(String(response.status), { cause: response.status });
  return response.json();
}

/** Asks again and again while somebody is there to see it. Returns the way to stop it. */
export function poll(ask: () => Promise<void>): () => void {
  const end = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let seenAt = Date.now();
  let dueAt = seenAt + delay(0);
  let asking = false;

  function plan() {
    clearTimeout(timer);
    if (!end.signal.aborted && !asking && !document.hidden) timer = setTimeout(tick, Math.max(0, dueAt - Date.now()));
  }
  async function tick() {
    if (Date.now() - seenAt > IDLE) return;
    asking = true;
    try {
      await ask();
      failures = 0;
    } catch (error) {
      failures++;
      // Signed out, or no longer theirs to see: nothing more to ask for
      if ([401, 404].includes((error as Error).cause as number)) end.abort();
    }
    asking = false;
    dueAt = Date.now() + delay(failures);
    plan();
  }
  function seen() {
    const wasIdle = Date.now() - seenAt > IDLE;
    seenAt = Date.now();
    if (wasIdle) plan();
  }

  for (const sign of signs) document.addEventListener(sign, seen, { passive: true, capture: true, signal: end.signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (!document.hidden) seen();
      plan();
    },
    { signal: end.signal },
  );
  plan();
  return () => {
    end.abort();
    clearTimeout(timer);
  };
}
