// TanStack Query hooks — the ONLY place screens should reach for data. Screens import
// these + api/types, never call `fetch`/`api` directly (see FRONTEND-CONTEXT.md).
//
// Query key convention: `[resource]` or `[resource, id-or-params]`, exported as `qk` so
// mutations can target exactly the caches they touch when invalidating.
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import type { QueryKey } from "@tanstack/react-query";
import { api, QueuedError } from "./client";
import type { AskModel } from "../../../worker/lib/askModels";
import { askAiBody, askNotReady, needsAskKey, type AskAi } from "../lib/askAi";
import { moderationStateOf } from "./types";
import type {
  TopPicks,
  SpaceNewsItem,
  AddCommentResponse,
  TrackerData,
  AskResponse,
  AskRecentResponse,
  BoardThreadsResponse,
  Bootstrap,
  CaseDetail,
  Comment,
  CommentsResponse,
  CreatePostResponse,
  CreateThreadResponse,
  Feed,
  Short,
  RecordDetail,
  RecordFacets,
  TimelineResponse,
  RecordsListResponse,
  SharedAsk,
  Stance,
  ThreadCard,
  ThreadDetail,
  VoteResult,
  VoteTargetType,
  Hub,
  HubSummary,
  Verdict,
  VerdictState,
  PollState,
  ModActionVars,
  ModAppeal,
  ModQueueItem,
  ModQueueResponse,
  ModReportVars,
  ModTargetType,
  CountryArchiveLive,
} from "./types";

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------

export interface RecordsParams {
  archive?: string;
  type?: string;
  /** "1" redacted, "0" unredacted. */
  redacted?: string;
  /** Comma list of record flags that must all hold: ai,text,moments,featured. */
  has?: string;
  /** new | old | recent | az | discussed | release | random | wtf_week | wtf_month; unset = featured first. */
  sort?: string;
  q?: string;
  release?: string;
  agency?: string;
  decade?: string;
  /** Four-digit incident year, e.g. "1947". */
  year?: string;
  /** Several values = any of them (a map place's aliases). */
  location?: string | string[];
  limit?: number;
  offset?: number;
}

export const qk = {
  bootstrap: ["bootstrap"] as const,
  feed: ["feed"] as const,
  shorts: (q: string) => ["shorts", q] as const,
  records: (params: RecordsParams = {}) => ["records", params] as const,
  facets: ["recordFacets"] as const,
  timeline: ["timeline"] as const,
  record: (id: string) => ["record", id] as const,
  hubs: ["hubs"] as const,
  hub: (kind: string, slug: string) => ["hub", kind, slug] as const,
  releases: ["releases"] as const,
  spaceNews: ["top-picks", "space-news"] as const,
  comments: (recordId: string) => ["comments", recordId] as const,
  starter: (recordId: string, lang: string) => ["starter", recordId, lang] as const,
  boardThreads: (boardId: string) => ["boardThreads", boardId] as const,
  threadSearch: (q: string) => ["threadSearch", q] as const,
  // Provider, model and a counter; never the visitor's API key.
  ask: (question: string, ai: AskAi) => ["ask", question, ai.provider, ai.model, ai.rev] as const,
  askModels: (ai: AskAi) => ["askModels", ai.provider, ai.rev] as const,
  askRecent: ["askRecent"] as const,
  sharedAsk: (id: number) => ["sharedAsk", id] as const,
  thread: (id: string) => ["thread", id] as const,
  poll: (slug: string) => ["poll", slug] as const,
  case: (slug: string) => ["case", slug] as const,
  caseComments: (slug: string) => ["caseComments", slug] as const,
  countryArchive: (slug: string) => ["countryArchive", slug] as const,
};

export function recordsPath(params: RecordsParams): string {
  const usp = new URLSearchParams();
  if (params.archive) usp.set("archive", params.archive);
  if (params.type) usp.set("type", params.type);
  if (params.q) usp.set("q", params.q);
  for (const k of ["redacted", "has", "sort", "release", "agency", "decade", "year"] as const) if (params[k]) usp.set(k, params[k]);
  for (const v of [params.location ?? []].flat()) if (v) usp.append("location", v);
  if (params.limit != null) usp.set("limit", String(params.limit));
  if (params.offset != null) usp.set("offset", String(params.offset));
  const qs = usp.toString();
  return qs ? `/api/records?${qs}` : "/api/records";
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function useBootstrap() {
  return useQuery({
    queryKey: qk.bootstrap,
    queryFn: () => api.get<Bootstrap>("/api/bootstrap"),
    // archives/boards/stats change slowly; also the presence heartbeat — 5 min matches its window
    staleTime: 5 * 60_000,
  });
}

// index.html starts /api/feed before the bundle loads (homepage LCP image); api.get adopts it.
// The SSR page also embeds the feed payload (#boot-data): the first render
// takes it as initialData, so real clips/cards paint instantly instead of
// skeletons; the query still refreshes in the background on mount.
let bootFeed: Feed | undefined | null;
function readBootFeed(): Feed | undefined {
  if (bootFeed !== undefined) return bootFeed ?? undefined;
  try {
    const raw = document.getElementById("boot-data")?.textContent;
    bootFeed = raw ? (JSON.parse(raw).feed as Feed | undefined) : null;
  } catch {
    bootFeed = null;
  }
  return bootFeed ?? undefined;
}
export function useFeed() {
  return useQuery({ queryKey: qk.feed, queryFn: () => api.get<Feed>("/api/feed"), initialData: readBootFeed() });
}

// Shorts player queue / archive search strip, SHORTS_PAGE at a time (`data` =
// every page loaded so far; `total` = every match; fetchNextPage/hasNextPage for
// more). q="" = every
// Short. Fetched once per session: a refetch that slots in a newly posted Short
// would shift every slide under the viewer mid-watch.
export const SHORTS_PAGE = 60;
export function useShorts(q = "", { enabled = true } = {}) {
  const r = useInfiniteQuery({
    queryKey: qk.shorts(q),
    queryFn: ({ pageParam }) =>
      api.get<{ shorts: Short[]; total: number }>(`/api/shorts?${new URLSearchParams({ ...(q ? { q } : {}), limit: String(SHORTS_PAGE), offset: String(pageParam) })}`),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.shorts.length < SHORTS_PAGE ? undefined : pages.length * SHORTS_PAGE),
    enabled,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const data = useMemo(() => r.data?.pages.flatMap((p) => p.shorts), [r.data]);
  return { ...r, data, total: r.data?.pages[0]?.total };
}

// Toggle this visitor's like on a Short (player-only) → the new state.
export const likeShort = (id: string) => api.post<{ liked: boolean; likes: number }>(`/api/shorts/${encodeURIComponent(id)}/like`);

// `keepPrevious`: keep the old page visible until the new one lands (Archive
// paging/filtering). `enabled`: Doc only fetches a neighbour page on demand.
export function useRecords(params: RecordsParams = {}, { enabled = true, keepPrevious = false } = {}) {
  return useQuery({
    queryKey: qk.records(params),
    queryFn: () => api.get<RecordsListResponse>(recordsPath(params)),
    enabled,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
  });
}

// Archive facet counts, narrowed by the other active filters (faceted search):
// every control shows real numbers live under the current filter context.
export interface FacetParams {
  q?: string; archive?: string; type?: string; agency?: string;
  location?: string[]; decade?: string; year?: string;
  release?: string; has?: string; redacted?: string;
}
export function useFacets(p: FacetParams = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) {
    if (k === "location" || !v) continue;
    sp.set(k, v as string);
  }
  for (const l of p.location ?? []) if (l) sp.append("location", l);
  const qs = sp.toString();
  return useQuery({
    queryKey: [...qk.facets, qs],
    queryFn: () => api.get<RecordFacets>(qs ? `/api/records/facets?${qs}` : "/api/records/facets"),
    staleTime: 5 * 60_000,
  });
}

export function useTimeline() {
  return useQuery({
    queryKey: qk.timeline,
    queryFn: () => api.get<TimelineResponse>("/api/timeline"),
    staleTime: 5 * 60_000,
  });
}

export function useRecord(id: string) {
  return useQuery({
    queryKey: qk.record(id),
    queryFn: () => api.get<RecordDetail>(`/api/records/${id}`),
    enabled: !!id,
  });
}

export function useComments(recordId: string) {
  return useQuery({
    queryKey: qk.comments(recordId),
    queryFn: () => api.get<CommentsResponse>(`/api/records/${recordId}/comments`),
    enabled: !!recordId,
  });
}

// AI discussion starter for quiet doc pages. The caller gates `enabled` on the
// comment count (hidden once discussion is alive); the server caches per
// record+lang, so this fires at most once per quiet page view.
export function useDiscussionStarter(recordId: string, lang: string, enabled: boolean) {
  return useQuery({
    queryKey: qk.starter(recordId, lang),
    queryFn: () =>
      api.get<{ question: string | null; cached?: boolean }>(
        `/api/records/${recordId}/starter?lang=${encodeURIComponent(lang)}`,
      ),
    enabled: enabled && !!recordId,
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });
}

// "Rewrite with the model I picked": only on a tap, so a page view never spends the reader's key.
export function useRewriteStarter(recordId: string, lang: string) {
  return useMutation({
    mutationFn: (ai: AskAi) =>
      api.post<{ question: string }>(`/api/records/${recordId}/starter`, { lang, ai: askAiBody(ai) }),
  });
}

export function useBoardThreads(boardId: string) {
  return useQuery({
    queryKey: qk.boardThreads(boardId),
    queryFn: () => api.get<BoardThreadsResponse>(`/api/boards/${boardId}/threads`),
    enabled: !!boardId,
  });
}

// Global search over thread title/OP/replies; the Worker ignores q < 2 chars,
// so don't even ask. Previous results stay up while the next query loads.
export function useSearchThreads(q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: qk.threadSearch(term),
    queryFn: () => api.get<{ threads: ThreadCard[] }>(`/api/threads?q=${encodeURIComponent(term)}`),
    enabled: term.length >= 2,
    placeholderData: keepPreviousData,
  });
}

// Each ask costs money: fetch once per question and picked model, never retry automatically.
// A picked model goes by POST: its key must not be in a URL. No key yet = nothing is asked.
export function useAsk(question: string, ai: AskAi) {
  return useQuery({
    queryKey: qk.ask(question, ai),
    queryFn: () => {
      const picked = askAiBody(ai);
      return picked
        ? api.post<AskResponse>("/api/ask", { q: question, ai: picked })
        : api.get<AskResponse>(`/api/ask?q=${encodeURIComponent(question)}`);
    },
    enabled: !!question && !askNotReady(ai),
    staleTime: Infinity,
    retry: false,
  });
}

// The models the picked provider offers now (conv-697), or its own reason why not.
export function useAskModels(ai: AskAi) {
  return useQuery({
    queryKey: qk.askModels(ai),
    queryFn: () => api.post<{ models: AskModel[] }>("/api/ask/models", { provider: ai.provider, apiKey: ai.keys[ai.provider] }),
    enabled: !needsAskKey(ai),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

// Free (no AI): mounted only in Ask mode, so a short staleTime refreshes it each
// time the answer card closes.
export function useAskRecent() {
  return useQuery({
    queryKey: qk.askRecent,
    queryFn: () => api.get<AskRecentResponse>("/api/ask/recent"),
    staleTime: 30_000,
    retry: false,
  });
}

// A shared answer never changes and costs nothing to fetch.
export function useSharedAsk(id: number | null) {
  return useQuery({
    queryKey: qk.sharedAsk(id ?? 0),
    queryFn: () => api.get<SharedAsk>(`/api/asks/${id}`),
    enabled: id != null,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useThread(id: string) {
  return useQuery({
    queryKey: qk.thread(id),
    queryFn: () => api.get<ThreadDetail>(`/api/threads/${id}`),
    enabled: !!id,
  });
}

export function useCase(slug: string) {
  return useQuery({
    queryKey: qk.case(slug),
    queryFn: () => api.get<CaseDetail>(`/api/cases/${slug}`),
    enabled: !!slug,
  });
}

export function useCountryArchive(slug: string) {
  return useQuery({
    queryKey: qk.countryArchive(slug),
    queryFn: () => api.get<CountryArchiveLive>(`/api/country/${slug}`),
    enabled: !!slug,
    staleTime: 5 * 60_000, // catalog syncs on the crawler's cadence, not per visit
  });
}

export function useCaseComments(slug: string) {
  return useQuery({
    queryKey: qk.caseComments(slug),
    queryFn: () => api.get<CommentsResponse>(`/api/cases/${slug}/comments`),
    enabled: !!slug,
  });
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

// The asker shares (or unshares) their own answered question; the reply carries its page URL.
export function useShareAsk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; public: boolean }) =>
      api.post<{ public: boolean; url: string }>(`/api/ask/${vars.id}/public`, { public: vars.public }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.askRecent }),
  });
}

export function useAddComment(recordId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: string; stance?: Stance; handle?: string; images?: File[] }) =>
      api.post<AddCommentResponse>(`/api/records/${recordId}/comments`, withImages(vars)),
    onSuccess: (data) => {
      // Held/removed by moderation: don't paint it as live — the composer
      // toast explains, and the refetch below shows whatever is public.
      const st = moderationStateOf(data); if (st === "held" || st === "removed") return;
      queryClient.setQueryData<CommentsResponse>(qk.comments(recordId), (old) => ({
        comments: [data.comment, ...(old?.comments ?? [])],
      }));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: qk.comments(recordId) });
      void queryClient.invalidateQueries({ queryKey: qk.record(recordId) });
    },
  });
}

// Optimistically flips `mine` (the split stays hidden until the server answers
// with the tally); rolls back on error (not when queued offline). Same verdict again = clear.
export function useCastVerdict(recordId: string) {
  const queryClient = useQueryClient();
  const key = qk.record(recordId);
  return useMutation({
    mutationFn: (verdict: Verdict) =>
      api.post<Required<VerdictState>>(`/api/records/${encodeURIComponent(recordId)}/verdict`, { verdict }),
    onMutate: async (verdict) => {
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<RecordDetail>(key);
      if (prev) {
        const v = prev.verdicts ?? { mine: null, total: 0 };
        queryClient.setQueryData<RecordDetail>(key, { ...prev, verdicts: { ...v, mine: v.mine === verdict ? null : verdict } });
      }
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev && !(e instanceof QueuedError)) queryClient.setQueryData(key, ctx.prev);
    },
    onSuccess: (data) => {
      queryClient.setQueryData<RecordDetail>(key, (old) => (old ? { ...old, verdicts: data } : old));
    },
  });
}

// Story poll (Spec 9). 404 = the story has no poll → no retry, the card hides.
export function usePoll(slug: string) {
  return useQuery({
    queryKey: qk.poll(slug),
    queryFn: () => api.get<PollState>(`/api/articles/${encodeURIComponent(slug)}/poll`),
    enabled: !!slug,
    retry: false,
  });
}

export function useCastPoll(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (opt: number) => api.post<PollState>(`/api/articles/${encodeURIComponent(slug)}/poll`, { opt }),
    onSuccess: (data) => queryClient.setQueryData(qk.poll(slug), data),
  });
}

export function useAddCaseComment(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: string; stance?: Stance; handle?: string; images?: File[] }) =>
      api.post<AddCommentResponse>(`/api/cases/${slug}/comments`, withImages(vars)),
    onSuccess: (data) => {
      const st = moderationStateOf(data); if (st === "held" || st === "removed") return; // see useAddComment
      queryClient.setQueryData<CommentsResponse>(qk.caseComments(slug), (old) => ({
        comments: [data.comment, ...(old?.comments ?? [])],
      }));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: qk.caseComments(slug) });
    },
  });
}

// With images, send the same fields as multipart form data (one `image` field
// per file, up to the server's MAX_IMAGES); otherwise JSON.
function withImages(vars: { images?: File[] } & Record<string, unknown>): unknown {
  if (!vars.images?.length) {
    const { images: _drop, ...rest } = vars;
    return rest;
  }
  const f = new FormData();
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined || k === "images") continue;
    f.set(k, String(v));
  }
  for (const file of vars.images) f.append("image", file);
  return f;
}

export function useCreateThread() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      board: string;
      title?: string;
      op_body: string;
      stance?: Stance;
      handle?: string;
      source_record_id?: string;
      case_slug?: string;
      images?: File[];
      /** Name of an existing upload to reuse (promoted comment's image). */
      image_ref?: string;
      /** Opt-in reply-notification email for the OP. */
      notify_email?: string;
    }) => api.post<CreateThreadResponse>("/api/threads", withImages(vars)),
    onSettled: (data, _err, vars) => {
      void queryClient.invalidateQueries({ queryKey: qk.feed });
      if (data) {
        void queryClient.invalidateQueries({ queryKey: qk.boardThreads(data.thread.board_id) });
      }
      if (vars.case_slug) void queryClient.invalidateQueries({ queryKey: qk.case(vars.case_slug) });
    },
  });
}

export function useReply(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      body: string;
      stance?: Stance;
      handle?: string;
      source_record_id?: string;
      images?: File[];
      /** Opt-in reply-notification email (thread posts only). */
      notify_email?: string;
    }) => api.post<CreatePostResponse>(`/api/threads/${threadId}/posts`, withImages(vars)),
    onSuccess: (data) => {
      const st = moderationStateOf(data); if (st === "held" || st === "removed") return; // see useAddComment
      queryClient.setQueryData<ThreadDetail>(qk.thread(threadId), (old) =>
        old
          ? {
              ...old,
              posts: [...old.posts, data.post],
              thread: { ...old.thread, reply_count: old.thread.reply_count + 1 },
            }
          : old,
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: qk.thread(threadId) });
    },
  });
}

// ---------------------------------------------------------------------------
// useVote — optimistic vote toggle.
//
// Vote counts live denormalized on whatever cached object currently displays them
// (a ThreadCard/ThreadFull, a Post, a Comment, or a PromotedThread — all of which carry
// `{id, votes}`), possibly nested several levels deep inside a query's cached payload
// (e.g. `thread.posts[i]`, `feed.hot[i]`, `record.promotedThreads[i]`). Rather than hand
// -enumerate every shape, `patchVotesDeep` walks a cached value and rewrites the node
// whose `id` matches, leaving everything else referentially untouched (so components
// watching unrelated data don't re-render).
//
// The API is a plain toggle (`{voted, votes}`) with no server-tracked "did *I* vote"
// exposed anywhere except that response, so the "have I voted" flip direction is tracked
// client-side in localStorage (`ufo_voted`) — populated from each vote response and read
// back before the next optimistic flip on the same target.
// ---------------------------------------------------------------------------

interface VotableEntity {
  id: string;
  votes: number;
}

function isVotable(x: unknown): x is VotableEntity {
  return (
    !!x &&
    typeof x === "object" &&
    typeof (x as Record<string, unknown>).id === "string" &&
    typeof (x as Record<string, unknown>).votes === "number"
  );
}

function patchVotesDeep<T>(
  data: T,
  targetId: string,
  patch: (votes: number) => Partial<VotableEntity>,
  depth = 0,
): T {
  if (depth > 6 || data == null || typeof data !== "object") return data;
  if (Array.isArray(data)) {
    let changed = false;
    const next = data.map((item) => {
      const patched = patchVotesDeep(item, targetId, patch, depth + 1);
      if (patched !== item) changed = true;
      return patched;
    });
    return (changed ? next : data) as T;
  }
  const obj = data as Record<string, unknown>;
  let out: Record<string, unknown> = obj;
  let changed = false;
  if (isVotable(obj) && obj.id === targetId) {
    out = { ...obj, ...patch(obj.votes as number) };
    changed = true;
  }
  for (const key of Object.keys(out)) {
    const val = out[key];
    if (val && typeof val === "object") {
      const patched = patchVotesDeep(val, targetId, patch, depth + 1);
      if (patched !== val) {
        if (out === obj) out = { ...obj };
        out[key] = patched;
        changed = true;
      }
    }
  }
  return (changed ? out : data) as T;
}

// Only query caches that can plausibly contain a votable node are scanned/patched —
// keeps the walk cheap and avoids touching unrelated caches like ['bootstrap'].
const VOTABLE_RESOURCES = new Set(["feed", "record", "comments", "boardThreads", "thread", "caseComments", "threadSearch", "hub"]);

function votableQueries(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.getQueriesData<unknown>({
    predicate: (q) => VOTABLE_RESOURCES.has(String(q.queryKey[0])),
  });
}

const VOTED_MAP_KEY = "ufo_voted";

function votedMapGet(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(VOTED_MAP_KEY) ?? "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

function votedMapSet(key: string, voted: boolean) {
  try {
    const map = votedMapGet();
    map[key] = voted;
    localStorage.setItem(VOTED_MAP_KEY, JSON.stringify(map));
  } catch {
    /* private-mode/quota errors: voted-state just won't persist, non-fatal */
  }
}

function votedKey(targetType: VoteTargetType, targetId: string) {
  return `${targetType}:${targetId}`;
}

/** This browser's own record of whether it voted on a target. */
export function isVotedLocally(targetType: VoteTargetType, targetId: string): boolean {
  return !!votedMapGet()[votedKey(targetType, targetId)];
}

interface VoteMutationVars {
  target_type: VoteTargetType;
  target_id: string;
}

interface VoteMutationContext {
  previous: Array<[QueryKey, unknown]>;
  wasVoted: boolean;
  key: string;
}

export function useVote() {
  const queryClient = useQueryClient();
  return useMutation<VoteResult, Error, VoteMutationVars, VoteMutationContext>({
    mutationFn: (vars) => api.post<VoteResult>("/api/votes", vars),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ predicate: (q) => VOTABLE_RESOURCES.has(String(q.queryKey[0])) });

      const key = votedKey(vars.target_type, vars.target_id);
      const wasVoted = !!votedMapGet()[key];
      const delta = wasVoted ? -1 : 1;
      votedMapSet(key, !wasVoted);

      const previous: Array<[QueryKey, unknown]> = [];
      for (const [queryKey, data] of votableQueries(queryClient)) {
        const patched = patchVotesDeep(data, vars.target_id, (votes) => ({ votes: votes + delta }));
        if (patched !== data) {
          previous.push([queryKey, data]);
          queryClient.setQueryData(queryKey, patched);
        }
      }
      return { previous, wasVoted, key };
    },
    onError: (err, _vars, ctx) => {
      // Queued offline: the outbox applies this toggle on flush, so keep the optimistic state.
      if (!ctx || err instanceof QueuedError) return;
      for (const [queryKey, data] of ctx.previous) queryClient.setQueryData(queryKey, data);
      votedMapSet(ctx.key, ctx.wasVoted);
    },
    onSuccess: (data, vars) => {
      votedMapSet(votedKey(vars.target_type, vars.target_id), data.voted);
      for (const [queryKey, cur] of votableQueries(queryClient)) {
        const patched = patchVotesDeep(cur, vars.target_id, () => ({ votes: data.votes }));
        if (patched !== cur) queryClient.setQueryData(queryKey, patched);
      }
    },
    onSettled: (_data, err, _vars, ctx) => {
      // An offline refetch would serve the SW-cached (pre-vote) count over the optimistic one.
      if (err instanceof QueuedError) return;
      for (const [queryKey] of ctx?.previous ?? []) {
        void queryClient.invalidateQueries({ queryKey, exact: true });
      }
    },
  });
}

// Re-exported so screens can import a single Comment-shaped type alongside the hook
// without a second import from ./types when they only need this one.
export type { Comment };

export function useHubs() {
  return useQuery({ queryKey: qk.hubs, queryFn: () => api.get<{ hubs: HubSummary[] }>("/api/hubs") });
}

export function useReleases() {
  return useQuery({ queryKey: qk.releases, queryFn: () => api.get<TrackerData>("/api/releases") });
}

// Top-picks: Spaceflight News headlines (worker/routes/topPicks.ts). Supplementary,
// so no retries and a long staleTime: a failure just hides the block.
export function useSpaceNews() {
  return useQuery({
    queryKey: qk.spaceNews,
    queryFn: () => api.get<TopPicks<SpaceNewsItem>>("/api/top-picks/space-news"),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useHub(kind: string, slug: string, page = 1) {
  return useQuery({
    queryKey: [...qk.hub(kind, slug), page],
    queryFn: () => api.get<Hub>(`/api/hubs/${kind}/${encodeURIComponent(slug)}${page > 1 ? `?page=${page}` : ""}`),
    enabled: !!slug,
    retry: false,
  });
}

// ---------------------------------------------------------------------------
// Moderation (report signal + admin queue)
//
// A report is a signal, never a verdict: POST /api/mod/report only queues
// the target for evidence-based re-judging — report count alone removes
// nothing. The queue/action endpoints take the admin Bearer token, which
// the mod screen holds in memory only; these plain functions (not cached
// queries) keep admin data and the token out of the query cache entirely.
// Wire shapes are snake_case (worker/routes/moderation.ts); normalization
// to the camelCase screen types happens here and nowhere else.
// ---------------------------------------------------------------------------

export async function appealModeration(targetType: ModTargetType, targetId: string): Promise<void> {
  await api.post("/api/mod/appeal", { target_type: targetType, target_id: targetId, message: "Please re-check the evidence — this should be restored." });
}

export function useReportPost() {
  return useMutation({
    mutationFn: (vars: ModReportVars) =>
      api.post<{ ok?: boolean; reported?: boolean; state?: string }>("/api/mod/report", {
        target_type: vars.targetType,
        target_id: vars.targetId,
        reason: vars.reason,
      }),
  });
}

interface ModQueueWire {
  items?: Array<Record<string, unknown>>;
  queue?: Array<Record<string, unknown>>;
  appeals?: Array<Record<string, unknown>>;
  metrics?: Record<string, unknown>;
}

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" ? v : null);

function normalizeQueueItem(r: Record<string, unknown>): ModQueueItem {
  const targetType = (str(r.target_type) ?? str(r.targetType) ?? "post") as ModTargetType;
  const targetId = str(r.target_id) ?? str(r.targetId) ?? str(r.id) ?? "";
  return {
    targetType,
    targetId,
    state: (str(r.mod_state) ?? str(r.modState) ?? str(r.state) ?? str(r.status) ?? "reported").toLowerCase(),
    reason: str(r.mod_reason) ?? str(r.reason),
    evidence: str(r.evidence) ?? str(r.body) ?? str(r.excerpt) ?? str(r.title),
    reportCount: num(r.reports) ?? num(r.reportCount) ?? num(r.report_count),
    openAppeals: num(r.open_appeals) ?? num(r.openAppeals),
    author: str(r.actor_id) ?? str(r.author) ?? str(r.handle),
    threadId: str(r.thread_id) ?? str(r.threadId) ?? (targetType === "thread" ? targetId : null),
    no: num(r.no),
    ago: str(r.ago),
    created_at: str(r.created_at),
  };
}

function normalizeAppeal(r: Record<string, unknown>): ModAppeal {
  return {
    id: str(r.id) ?? undefined,
    targetType: (str(r.target_type) ?? str(r.targetType) ?? "post") as ModTargetType,
    targetId: str(r.target_id) ?? str(r.targetId) ?? "",
    message: str(r.message),
    created_at: str(r.created_at),
  };
}

export async function fetchModQueue(token: string): Promise<ModQueueResponse> {
  const wire = await api.authed.get<ModQueueWire>("/api/mod/queue", token);
  const metrics: Record<string, number | string> = {};
  let byStateReason: ModQueueResponse["byStateReason"];
  for (const [k, v] of Object.entries(wire.metrics ?? {})) {
    if (k === "by_state_reason" && Array.isArray(v)) {
      byStateReason = v.map((row) => {
        const r = row as Record<string, unknown>;
        return {
          state: str(r.mod_state) ?? str(r.state) ?? "",
          reason: str(r.reason) ?? "(none)",
          count: num(r.c) ?? num(r.count) ?? 0,
        };
      });
    } else if (typeof v === "number" || typeof v === "string") {
      metrics[k] = v;
    }
  }
  return {
    queue: (wire.items ?? wire.queue ?? []).map(normalizeQueueItem),
    appeals: (wire.appeals ?? []).map(normalizeAppeal),
    metrics,
    byStateReason,
  };
}

export function postModAction(token: string, vars: ModActionVars): Promise<{ ok?: boolean }> {
  return api.authed.post<{ ok?: boolean }>("/api/mod/action", token, {
    action: vars.action,
    target_type: vars.targetType,
    target_id: vars.targetId,
  });
}
