// Moderation queue (/mod) — the human side of AI moderation. Lists held /
// removed / reported / appealed targets with their evidence and reason, and
// offers restore / remove / ban / unban. Decisions rest on evidence, never
// on report count alone (Hector 2026-12-24) — the report count is shown as
// context for the reviewer, labelled as a signal.
//
// The admin token is entered here and held in component state ONLY: never
// localStorage/sessionStorage/URL, gone on navigation or reload. Queue data
// is fetched with plain functions (api/queries fetchModQueue/postModAction),
// not the query cache, so neither token nor queue lingers anywhere.
import { useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api/client";
import { fetchModQueue, postModAction } from "../api/queries";
import type { ModAction, ModQueueItem, ModQueueResponse } from "../api/types";
import { useSetPageTitle } from "../lib/pageTitle";

type Phase = "idle" | "loading" | "ready" | "error";

const STATE_COLOR: Record<string, string> = {
  held: "var(--amber)",
  removed: "var(--signal)",
  reported: "var(--cyan)",
  appeal: "#b18cff",
  banned: "var(--signal)",
  live: "var(--grn)",
};

function itemKey(item: ModQueueItem): string {
  return `${item.targetType}:${item.targetId}:${item.state}`;
}

/** Which actions make sense for a state; restore/remove are the core pair. */
function actionsFor(state: string): { action: ModAction; label: string; danger?: boolean }[] {
  const restore = { action: "restore" as ModAction, label: "Restore" };
  const remove = { action: "remove" as ModAction, label: "Remove", danger: true };
  const ban = { action: "ban" as ModAction, label: "Ban author", danger: true };
  const unban = { action: "unban" as ModAction, label: "Unban author" };
  switch (state) {
    case "removed":
      return [restore, ban, unban];
    case "banned":
      return [unban, restore];
    case "held":
    case "appeal":
    case "reported":
    default:
      return [restore, remove, ban];
  }
}

function metricLabel(key: string): string {
  return key.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
}

export function ModQueue() {
  useSetPageTitle("MOD", "Moderation queue");
  const [token, setToken] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [data, setData] = useState<ModQueueResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  // Two-tap confirm for destructive actions: first tap arms, second fires.
  const [armed, setArmed] = useState<string | null>(null);

  async function load(tok: string) {
    setPhase("loading");
    setError(null);
    try {
      const res = await fetchModQueue(tok);
      setData(res);
      setPhase("ready");
    } catch (err) {
      setPhase("error");
      setError(
        err instanceof ApiError && [401, 403, 404].includes(err.status)
          ? "Token rejected (or the admin endpoint is not configured) — check the admin token and try again."
          : err instanceof ApiError
            ? `Queue failed to load (${err.status}): ${err.message}`
            : "Queue failed to load — check your connection and try again.",
      );
    }
  }

  async function act(item: ModQueueItem, action: ModAction) {
    const key =
      item.state === "appeal"
        ? `appeal:${item.targetType}:${item.targetId}:${action}`
        : `${itemKey(item)}:${action}`;
    const destructive = action === "remove" || action === "ban";
    if (destructive && armed !== key) {
      setArmed(key);
      setNotice(`Tap “${action === "ban" ? "Ban author" : "Remove"}” again to confirm — this acts on the evidence above.`);
      return;
    }
    setArmed(null);
    setBusyKey(key);
    setError(null);
    try {
      await postModAction(token, { action, targetType: item.targetType, targetId: item.targetId });
      setNotice(`${action} applied to ${item.targetType} ${item.targetId}. Queue refreshed.`);
      await load(token);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? `Action failed (${err.status}): ${err.message}`
          : "Action failed — check your connection and try again.",
      );
    } finally {
      setBusyKey(null);
    }
  }

  const metrics = Object.entries(data?.metrics ?? {});
  const queue = data?.queue ?? [];
  const appeals = data?.appeals ?? [];

  return (
    <div data-screen="mod" className="pb-16" style={{ animation: "fadeup .3s ease both" }}>
      <h1 className="mb-1 text-[18px] font-bold leading-[1.28] text-ink">Moderation queue</h1>
      <p className="mb-4 max-w-prose text-[13px] leading-[1.55] text-dim">
        Held, removed, reported and appealed content, with the evidence each decision rests on.
        Report count is a signal for review — it never decides an outcome by itself.
      </p>

      <form
        className="mb-4 flex min-w-0 flex-col gap-2 min-[420px]:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (token.trim()) void load(token.trim());
        }}
      >
        <label className="sr-only" htmlFor="mod-token">
          Admin token
        </label>
        <input
          id="mod-token"
          type="password"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Admin token (kept in memory only)"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-line2 bg-surface px-3 font-mono text-[13px] text-ink outline-none placeholder:text-faint focus:border-signal"
        />
        <button
          type="submit"
          disabled={!token.trim() || phase === "loading"}
          className="flex min-h-[44px] flex-none items-center justify-center rounded-[12px] bg-signal px-4 font-mono text-[12.5px] font-bold text-on-signal transition active:scale-[.98] disabled:opacity-50"
        >
          {phase === "loading" ? "Loading…" : data ? "Refresh queue" : "Load queue"}
        </button>
      </form>

      {error && (
        <p role="alert" className="mb-4 rounded-[12px] border border-line2 bg-surface px-3 py-2 text-[13px] leading-[1.5]" style={{ color: "var(--amber)" }}>
          {error}
        </p>
      )}
      {notice && !error && (
        <p role="status" className="mb-4 rounded-[12px] border border-line2 bg-surface px-3 py-2 text-[13px] leading-[1.5] text-dim">
          {notice}
        </p>
      )}

      {phase === "idle" && (
        <p className="text-[13px] leading-[1.55] text-faint">
          Enter the admin token to load the queue. It is never saved — leaving this page forgets it.
        </p>
      )}

      {data && metrics.length > 0 && (
        <section aria-label="Moderation metrics" className="mb-4">
          <div className="grid grid-cols-2 gap-2 min-[560px]:grid-cols-4">
            {metrics.map(([k, v]) => (
              <div key={k} className="min-w-0 rounded-[12px] border border-line bg-surface px-3 py-2">
                <div className="truncate font-mono text-[16px] font-bold text-ink">{String(v)}</div>
                <div className="truncate font-mono text-[9.5px] uppercase tracking-[.5px] text-faint">{metricLabel(k)}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {data && queue.length === 0 && appeals.length === 0 && phase !== "loading" && (
        <p role="status" className="rounded-[12px] border border-line bg-surface px-3 py-3 text-[13px] text-dim">
          Queue clear — nothing held, removed, reported, or appealed right now.
        </p>
      )}

      {data?.byStateReason && data.byStateReason.length > 0 && (
        <section aria-label="Held and removed by reason" className="mb-4 rounded-[12px] border border-line bg-surface px-3 py-2">
          <h2 className="mb-1 font-mono text-[9.5px] uppercase tracking-[.5px] text-faint">by state · reason</h2>
          <ul className="flex min-w-0 flex-col gap-0.5">
            {data.byStateReason.map((r, i) => (
              <li key={i} className="flex min-w-0 items-baseline gap-2 font-mono text-[11.5px] text-dim">
                <span className="flex-none" style={{ color: STATE_COLOR[r.state] ?? "var(--dim)" }}>{r.state}</span>
                <span className="min-w-0 flex-1 truncate">{r.reason}</span>
                <span className="flex-none text-ink">{r.count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {appeals.length > 0 && (
        <section aria-label="Open appeals" className="mb-4">
          <h2 className="mb-2 text-[15px] font-bold text-ink">Open appeals ({appeals.length})</h2>
          <div className="flex min-w-0 flex-col gap-3">
            {appeals.map((a) => (
              <article key={a.id ?? `${a.targetType}:${a.targetId}`} data-mod-appeal className="min-w-0 rounded-[14px] border border-line bg-surface px-4 py-3">
                <p className="mb-1 min-w-0 truncate font-mono text-[10px] text-dim">
                  appeal · {a.targetType} · {a.targetId}
                  {a.created_at ? ` · ${a.created_at}` : ""}
                </p>
                {a.message && (
                  <blockquote className="mb-3 min-w-0 whitespace-pre-wrap text-[13px] leading-[1.55] text-ink" style={{ overflowWrap: "anywhere" }}>
                    {a.message}
                  </blockquote>
                )}
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {(["restore", "remove"] as ModAction[]).map((action) => {
                    const key = `appeal:${a.targetType}:${a.targetId}:${action}`;
                    const isArmed = armed === key;
                    const danger = action === "remove";
                    return (
                      <button
                        key={action}
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() =>
                          void act(
                            { targetType: a.targetType, targetId: a.targetId, state: "appeal" },
                            action,
                          )
                        }
                        className="flex min-h-[44px] min-w-[44px] flex-none items-center justify-center rounded-[10px] border px-3 font-mono text-[12px] font-medium capitalize transition active:scale-[.97] disabled:opacity-50"
                        style={{
                          borderColor: danger ? "var(--signal)" : "var(--line2)",
                          color: danger ? "var(--signal)" : "var(--ink)",
                          background: isArmed ? "color-mix(in srgb, var(--signal) 18%, transparent)" : "transparent",
                        }}
                      >
                        {busyKey === key ? "Working…" : isArmed ? `Confirm ${action}` : action === "restore" ? "Restore (uphold appeal)" : "Remove (deny appeal)"}
                      </button>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="flex min-w-0 flex-col gap-3">
        {queue.map((item) => {
          const state = item.state;
          const evidence = item.evidence ?? null;
          const reports = item.reportCount ?? null;
          const who = item.author ? `author ${item.author.slice(0, 8)}…` : null;
          return (
            <article key={itemKey(item)} data-mod-item className="min-w-0 rounded-[14px] border border-line bg-surface px-4 py-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span
                  className="rounded-[5px] px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[.5px]"
                  style={{ color: STATE_COLOR[state] ?? "var(--dim)", border: `1px solid ${STATE_COLOR[state] ?? "var(--line2)"}` }}
                >
                  {state}
                </span>
                <span className="min-w-0 truncate font-mono text-[10px] text-dim">
                  {item.targetType} · {item.targetId}
                  {item.no != null ? ` · No.${item.no}` : ""}
                </span>
                <span className="ml-auto flex-none font-mono text-[9px] text-faint">
                  {item.ago ? `${item.ago} ago` : (item.created_at ?? "")}
                </span>
              </div>

              {(who || reports !== null || item.openAppeals) && (
                <p className="mb-2 font-mono text-[10.5px] text-faint">
                  {who}
                  {who && reports !== null ? " · " : null}
                  {reports !== null ? <>{reports} report{reports === 1 ? "" : "s"} (signal only)</> : null}
                  {item.openAppeals ? <> · {item.openAppeals} open appeal{item.openAppeals === 1 ? "" : "s"}</> : null}
                </p>
              )}

              {item.reason && (
                <p className="mb-2 text-[12.5px] leading-[1.5] text-dim">
                  <span className="font-mono text-[10px] uppercase tracking-[.5px] text-faint">reason · </span>
                  {item.reason}
                </p>
              )}
              {evidence && (
                <blockquote
                  className="mb-3 max-h-48 min-w-0 overflow-y-auto whitespace-pre-wrap rounded-[10px] border border-line bg-bg2 px-3 py-2 text-[13px] leading-[1.55] text-ink"
                  style={{ overflowWrap: "anywhere" }}
                >
                  {evidence}
                </blockquote>
              )}

              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {actionsFor(state).map(({ action, label, danger }) => {
                  const key = `${itemKey(item)}:${action}`;
                  const isArmed = armed === key;
                  return (
                    <button
                      key={action}
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void act(item, action)}
                      className="flex min-h-[44px] min-w-[44px] flex-none items-center justify-center rounded-[10px] border px-3 font-mono text-[12px] font-medium transition active:scale-[.97] disabled:opacity-50"
                      style={{
                        borderColor: danger ? "var(--signal)" : "var(--line2)",
                        color: danger ? "var(--signal)" : "var(--ink)",
                        background: isArmed ? "color-mix(in srgb, var(--signal) 18%, transparent)" : "transparent",
                      }}
                    >
                      {busyKey === key ? "Working…" : isArmed ? `Confirm ${label.toLowerCase()}` : label}
                    </button>
                  );
                })}
                {item.threadId && (
                  <Link
                    to={`/thread/${item.threadId}${item.no != null ? `#p${item.no}` : ""}`}
                    className="ml-auto flex min-h-[44px] flex-none items-center px-2 font-mono text-[11.5px] text-cyan"
                  >
                    View in thread →
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export default ModQueue;
