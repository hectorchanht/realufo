// TypeScript mirrors of every shape returned by worker/routes/*.ts.
// Source of truth: docs/superpowers/FRONTEND-CONTEXT.md ("API" section), cross-checked
// against the actual route handlers + db/schema.sql (columns are SQLite rows spread with
// `...row`, so `redacted`/`is_op`/`online` etc. are the raw 0|1 integers, not booleans).
//
// Two RecordCard shapes: see the "RecordCard" section below — GET /api/feed and
// GET /api/records return DIFFERENT projections of the same `records` table row.

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

export type RecordKind = "pdf" | "image" | "video";
export type Stance = "believer" | "skeptic" | "analyst" | "neutral" | null;
export type VoteTargetType = "thread" | "post" | "comment";

// ---------------------------------------------------------------------------
// GET /api/bootstrap
// ---------------------------------------------------------------------------

export interface Archive {
  id: string;
  label: string;
  flag: string;
  accent: string;
  count: number;
  coord: string;
}

/** Full `boards` row (as returned by bootstrap and GET /api/boards/:id/threads). */
export interface Board {
  id: string;
  slug: string;
  name: string;
  desc: string;
  accent: string;
  icon: string;
  online: number; // 0|1
  thread_count: number;
}

export interface Stats {
  records: number;
  archives: number;
  countries: number;
  videos: number;
  onlineNow: number;
  threads: number;
  postsToday: number;
  yearsCovered: number;
  byDecade: Array<[label: string, n: number]>;
  topLocations: Array<[label: string, n: number]>;
}

export interface TickerItem {
  kind: string;
  board: string;
  text: string;
  ago: string;
}

export interface Sighting {
  id: number;
  name: string;
  lat: number;
  lng: number;
  accent: string;
  case_slug: string | null;
}

/** A real map spot (worker/lib/places.ts): file count summed over its raw D1 `location` values. */
export interface MapPlace {
  name: string;
  /** null = off-world (Moon, low Earth orbit) — shown as a chip, not a dot. */
  lat: number | null;
  lng: number | null;
  values: string[];
  count: number;
  /** Live location-hub slug, when one covers this place. */
  hub: string | null;
}

/** Slim case projection used in bootstrap's `cases[]` (map pins / case chips). */
export interface CaseLite {
  slug: string;
  name: string;
  /** Traditional Chinese title; null when untranslated. */
  name_zh?: string | null;
  accent: string;
  coord: string;
  lede?: string;
}

export interface Bootstrap {
  archives: Archive[];
  boards: Board[];
  stats: Stats;
  ticker: TickerItem[];
  sightings: Sighting[];
  places?: MapPlace[];
  /** Files with a location the map has no spot for ("Various", new values). */
  unmappedFiles?: number;
  cases: CaseLite[];
  /** Server feature flags. `ask` shows the Archive ASK toggle. */
  features?: { ask: boolean; push?: boolean };
}

// ---------------------------------------------------------------------------
// RecordCard — two distinct projections of the `records` table.
//
//   FeedRecordCard  ← GET /api/feed            (featured[])   has commentN
//   ListRecordCard  ← GET /api/records          (records[])    has location, incident_date, doc_date
//
// They share the same base columns; each adds fields the other endpoint doesn't select.
// Modeled as two named interfaces (rather than one interface with everything optional)
// so a component that only ever renders one of the two lists gets full, non-optional typing;
// `RecordCard` is the union for the rare spot that needs to handle either.
// ---------------------------------------------------------------------------

interface RecordCardBase {
  id: string;
  archive: string;
  agency: string;
  title: string;
  summary: string;
  kind: RecordKind;
  redacted: number; // 0|1
  thumb: string | null;
  duration?: number | null; // video length in seconds (full asset); null/absent = unknown
  crop?: string | null; // video's black-bar crop "w:h:x:y" (see Asset.crop)
  oneLiner?: string | null; // TL;DR joke (Spec 7); null/absent until generated
}

/** RecordCard shape from GET /api/feed → `featured[]`. */
export interface FeedRecordCard extends RecordCardBase {
  commentN: number;
  verdictN: number;
}

/** RecordCard shape from GET /api/records → `records[]`. */
export interface ListRecordCard extends RecordCardBase {
  location: string | null;
  incident_date: string | null;
  doc_date: string | null;
  /** WTF leaderboard: unexplained votes inside the sort window (wtf_week|wtf_month). */
  wtfCount?: number;
  /** Searching (`q`): best-matching page of the file's own text, with an excerpt. */
  match?: { page: number; text: string } | null;
}

/** Union of both RecordCard projections — narrow with `"commentN" in card` or `"location" in card`. */
export type RecordCard = FeedRecordCard | ListRecordCard;

/** A 9:16 short clip from GET /api/feed → `clips[]` (≤30 s MP4 on the CDN). */
export interface Short {
  id: string;
  title: string | null;
  thumb: string | null;
  clip: string;
  showcase?: boolean;
  /** Player-only likes; `liked` = this visitor's. `comments` = the record's comment count. */
  likes?: number;
  liked?: boolean;
  comments?: number;
}

export interface Feed {
  featured: FeedRecordCard[];
  hot: ThreadCard[];
  /** Optional: older cached responses predate it. */
  clips?: Short[];
}

export interface RecordsListResponse {
  count: number;
  records: ListRecordCard[];
}

/** GET /api/records/facets — archive filter options with global counts. */
export interface RecordFacets {
  releases: { no: number; date: string; count: number }[];
  /** Per records.kind ("pdf", "video", "image"). */
  kinds: { name: string; count: number }[];
  /** All-types total in the same faceted context as `kinds` (the "All" chip's count). Optional: older cached responses predate it. */
  total?: number;
  agencies: { name: string; count: number }[];
  decades: { decade: number; count: number }[];
  locations: { name: string; count: number }[];
  flags: Record<"redacted" | "unredacted" | "ai" | "text" | "moments" | "featured", number>;
  /** Every live Short (the archive "Shorts" type chip). Optional: older cached responses predate it. */
  shorts?: number;
}

/** GET /api/timeline — sighting counts per incident year (from records.incident_date). */
export interface TimelineResponse {
  years: { year: number; count: number }[];
  /** Records with a parseable incident year. */
  dated: number;
  /** Records without a parseable incident year. */
  undated: number;
  peak: { year: number; count: number } | null;
  min: number | null;
  max: number | null;
}

// ---------------------------------------------------------------------------
// GET /api/records/:id — full record + assets + promoted threads
// ---------------------------------------------------------------------------

/** Full `records` row (`SELECT * FROM records`), as returned inside RecordDetail. */
export interface RecordFull {
  id: string;
  archive: string;
  agency: string;
  agency_full: string | null;
  title: string;
  summary: string | null;
  incident_date: string | null;
  location: string | null;
  doc_date: string | null;
  kind: RecordKind;
  redacted: number; // 0|1
  featured: number; // 0|1
  virin: string | null;
  source_url: string | null;
  source_site: string | null;
  retrieved_at: string | null;
  license: string | null;
  status: "pending" | "fetched" | "processed" | "live" | "failed";
  checksum: string | null;
  created_at: string;
  ai_moments?: string | null; // JSON written by crawler/ingest/moments.py
}

export interface Asset {
  role: "thumb" | "full" | "original";
  cdn_url: string | null;
  mime: string | null;
  width: number | null;
  height: number | null;
  crop?: string | null; // video's black-bar crop "w:h:x:y" (cropdetect); '' = none, null = unprobed
}

/** One row of RecordDetail's `promotedThreads[]` — a thread that was "promoted" from this record. */
export interface PromotedThread {
  id: string;
  no: number;
  title: string;
  stance: Stance;
  votes: number;
  source_record_id: string | null;
  boardSlug: string;
  accent: string;
}

/** An operator-written article this record is evidence in (e.g. a look-alike pair). */
export interface Article {
  slug: string;
  title: string;
  image_url: string | null;
  /** Site thread the article is published as (OP = story, replies = evidence). */
  thread_id: string | null;
  /** Each record's best moment (seconds into its video) or PDF page, and a close-up. */
  evidence: { id: string; t: number | null; page?: number | null; label: string; image_url: string | null }[];
}

/** Quality-filtered PDF text (crawler ingest.fulltext), capped ~30k chars. */
export interface FullText {
  pages: { n: number; text: string }[];
  /** true when readable text continues in the original file */
  truncated: boolean;
  total_pages: number;
  /** AI paragraph from crawler ingest.summaries; null until generated. */
  aiSummary?: string | null;
  /** Section summaries of the map-reduce AI summary; null for one-section files. */
  aiSections?: { from: number; to: number; text: string }[] | null;
}

export type HubKind = "release" | "topic" | "agency" | "location" | "decade";
export type { TopicBlock } from "../../../worker/lib/topics";
export interface HubSummary {
  kind: HubKind;
  slug: string;
  label: string;
  count: number;
  /** Agency/location hubs: raw values they cover, for mapping Archive filters. */
  values?: string[];
}
/** AI "What stands out" (crawler ingest.highlights), re-checked by the Worker. */
export interface HubHighlightPick { id: string; why: string; title: string; thumb: string | null; kind: RecordKind }
export interface HubHighlights { lede: string; picks: HubHighlightPick[] }
export interface Hub {
  kind: HubKind;
  slug: string;
  title: string;
  intro: string;
  stats: { files: number; pdf: number; video: number; image: number; from: string | null; to: string | null };
  records: ListRecordCard[];
  siblings: HubSummary[];
  /** Releases only: neighbouring release numbers. */
  prev?: string | null;
  next?: string | null;
  highlights?: HubHighlights | null;
  /** Releases only: what's new, dated prev/next, FAQ (worker/routes/releases.ts). */
  release?: import("../../../worker/lib/releases").ReleaseBlock | null;
  /** Topics only: background, sources, related stories (worker/routes/hubs.ts). */
  topic?: import("../../../worker/lib/topics").TopicBlock | null;
  /** Topics only: data-written FAQ, also emitted as FAQPage JSON-LD by the Worker. */
  faq?: import("../../../worker/lib/releases").FaqItem[] | null;
  /** Pagination: records is the current page's slice of total files. */
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
export type { FaqItem, NextWindow, ReleaseBlock, ReleaseInfo, TrackerData } from "../../../worker/lib/releases";
/** Hub slugs this record's facts link to (only hubs that exist). */
export type HubLinks = Partial<Record<HubKind, string>>;

/** Spec 6 file verdicts. `tally` is only present once this visitor has voted. */
export type Verdict = "explained" | "unexplained" | "more_data";
export interface VerdictTally { explained: number; unexplained: number; more_data: number }
export interface VerdictState { mine: Verdict | null; total: number; tally?: VerdictTally }

/** Spec 9 story poll. tally only after you vote; social = native polls (X, Threads), public. */
export interface PollSocial { platform: "x" | "threads"; counts: number[]; total: number; closed: boolean }
export interface PollState { q: string; opts: string[]; mine: number | null; total: number; tally?: number[]; social: PollSocial[] }

/** Spec 7 TL;DR: 3 factual bullets + a deadpan one-liner; cardUrl = share PNG. */
export interface Tldr { bullets: string[]; oneLiner: string; cardUrl: string | null }

export interface RecordDetail {
  record: RecordFull;
  assets: Asset[];
  promotedThreads: PromotedThread[];
  articles?: Article[];
  /** Neighbours in the id series (NASA-UAP-D029 ← D030 → D031). */
  series?: { prev: string | null; next: string | null; prevTitle?: string | null; nextTitle?: string | null; prevKind?: RecordKind | null; nextKind?: RecordKind | null };
  /** war.gov release this file came out in (null for other archives). */
  release?: { no: number; date: string } | null;
  /** Files sharing this one's location / period / release / agency (each file in one group only). */
  related?: RelatedGroup[];
  /** Null until extracted; empty pages when no page passed the OCR filter. */
  fullText?: FullText | null;
  tldr?: Tldr | null;
  hubs?: HubLinks;
  topics?: { slug: string; label: string }[];
  citedIn?: { slug: string; title: string }[];
  /** Per-visitor verdict state (GET /api/records/:id only, never pre-rendered). */
  verdicts?: VerdictState;
}

export interface RelatedGroup {
  key: "media" | "topic" | "location" | "period" | "release" | "agency";
  label: string;
  records: ListRecordCard[];
}

// ---------------------------------------------------------------------------
// GET/POST /api/records/:id/comments
// ---------------------------------------------------------------------------

export interface Comment {
  id: string;
  no: number;
  body: string;
  handle: string | null;
  stance: Stance;
  votes: number;
  created_at: string;
  ago: string;
  /** `"!" + handle` when a handle was given, else null — display-ready label. */
  handleShow: string | null;
  /** Uploaded image (same-origin /api/u/… or the R2 CDN), else null. */
  image_url?: string | null;
  /** All uploaded images, in attach order (first == image_url). */
  image_urls?: string[];
}

export interface CommentsResponse {
  comments: Comment[];
}

export interface AddCommentResponse {
  comment: Comment;
  /** Present when moderation held/removed the new comment (see Moderation). */
  moderation?: ModerationNotice;
  modState?: ModState;
  reason?: string | null;
}

// ---------------------------------------------------------------------------
// Threads / posts
// ---------------------------------------------------------------------------

/**
 * ThreadCard: the projection used in board thread listings and /api/feed's `hot[]`.
 * `tags` is parsed to `string[]` by /api/boards/:id/threads and /api/threads/:id, BUT
 * /api/feed's `hot[]` mapping does NOT JSON.parse it (worker quirk) — it can arrive as
 * the raw JSON-encoded string there. Treat `tags` defensively (check `Array.isArray`).
 */
export interface ThreadCard {
  id: string;
  no: number;
  board_id: string;
  boardSlug: string;
  accent: string;
  title: string;
  op_body: string;
  stance: Stance;
  reply_count: number;
  img_count: number;
  votes: number;
  hot: number; // 0|1
  ago: string;
  tags?: string[] | string;
  /** Card image: first uploaded post image, else the source record's thumb. */
  thumb?: string | null;
}

export interface BoardThreadsResponse {
  board: Board;
  threads: ThreadCard[];
}

/** Full `threads` row (as returned inside GET /api/threads/:id's `thread`). */
export interface ThreadFull extends ThreadCard {
  op_handle: string | null;
  op_id: string;
  mins: number | null;
  source_record_id: string | null;
  case_slug: string | null;
  created_at: string;
  tags: string[]; // parsed here (unlike the feed-hot ThreadCard quirk above)
}

/** The `sourceRecord` chip on a thread's detail page ("◂ from record"), or null. */
export interface ThreadSourceRecord {
  id: string;
  agency: string;
  title: string;
  kind: RecordKind;
  thumb: string | null;
}

/**
 * Post: a reply row inside GET /api/threads/:id's `posts[]`.
 * The 201 response from POST /api/threads/:id/posts echoes a SUBSET of these fields
 * (no `reply_to`, no `is_op`, no `handleShow` — see CreatePostResponse below);
 * `reply_to`/`is_op`/`handleShow` are marked optional here to cover both.
 */
export interface Post {
  id: string;
  no: number;
  thread_id: string;
  body: string;
  handle: string | null;
  stance: Stance;
  votes: number;
  source_record_id: string | null;
  image_kind: string | null;
  image_label: string | null;
  image_url?: string | null; // same-origin URL of a user-uploaded image
  image_urls?: string[]; // all uploaded images, in attach order (first == image_url)
  reply_to?: string[]; // parsed from JSON; present on GET, absent on the POST echo
  is_op?: number; // 0|1 raw column; present on GET, absent on the POST echo
  isOp: boolean; // computed convenience boolean, present on both
  byOp?: boolean; // a reply posted from the OP's browser (server-side hash match)
  created_at: string;
  ago: string;
  handleShow?: string | null;
  /** Moderation state when the create echo carries it on the post itself. */
  modState?: ModState;
  reason?: string | null;
}

export interface ThreadDetail {
  thread: ThreadFull;
  sourceRecord: ThreadSourceRecord | null;
  sourceCase?: { slug: string; name: string; accent: string } | null;
  posts: Post[];
}

/**
 * Shape of `thread` in the 201 response from POST /api/threads. Distinct from
 * ThreadFull because the created-thread echo omits `hot`, `mins`, `case_slug`.
 */
export interface NewThread {
  id: string;
  no: number;
  board_id: string;
  boardSlug: string;
  accent: string;
  title: string;
  stance: Stance;
  op_body: string;
  op_handle: string | null;
  op_id: string;
  tags: string[];
  votes: number;
  reply_count: number;
  img_count: number;
  source_record_id: string | null;
  created_at: string;
  ago: string;
}

export interface CreateThreadResponse {
  thread: NewThread;
  /** Present when moderation held/removed the new thread (see Moderation). */
  moderation?: ModerationNotice;
  modState?: ModState;
  reason?: string | null;
}

export interface CreatePostResponse {
  post: Post;
  /** Present when moderation held/removed the new post (see Moderation). */
  moderation?: ModerationNotice;
  modState?: ModState;
  reason?: string | null;
}

// ---------------------------------------------------------------------------
// Moderation (AI mod + report signal + admin queue)
//
// Wire contract (worker/routes/moderation.ts, snake_case like the rest of
// the API):
//   POST /api/mod/report {target_type, target_id, reason} — a signal only;
//     report count alone never removes anything, decisions rest on evidence.
//   GET  /api/mod/queue  (Bearer ADMIN_TOKEN; wrong/unset token → 404)
//     → {items, appeals, metrics} — normalized to ModQueueResponse in
//     api/queries fetchModQueue, so screens see one stable shape.
//   POST /api/mod/action {action, target_type, target_id} (Bearer)
// Held/removed creates carry `moderation: {state, reason, appeal?}` on the
// create response (modState/reason kept as tolerated aliases).
// ---------------------------------------------------------------------------

export type ModTargetType = "post" | "comment" | "thread";
export type ModReportReason = "spam" | "harassment" | "doxxing" | "other";
export type ModState = "visible" | "held" | "removed" | (string & {});
export type ModAction = "restore" | "remove" | "ban" | "unban";

/** The `moderation` notice on a create response. */
export interface ModerationNotice {
  state: ModState;
  reason?: string | null;
  /** How to appeal, present when state !== "visible". */
  appeal?: string;
}

type CreateModFields = {
  moderation?: ModerationNotice;
  modState?: ModState;
  reason?: string | null;
};

/** Held/removed state of a create response, whichever alias it arrived as. */
export function moderationStateOf(data?: CreateModFields | null): ModState | undefined {
  return data?.moderation?.state ?? data?.modState;
}
export function moderationReasonOf(data?: CreateModFields | null): string | null | undefined {
  return data?.moderation?.reason ?? data?.reason;
}

export interface ModReportVars {
  targetType: ModTargetType;
  targetId: string;
  reason: ModReportReason;
}

/** One held/removed/reported row of the mod queue (normalized in queries.ts). */
export interface ModQueueItem {
  targetType: ModTargetType;
  targetId: string;
  /** held | removed | reported … */
  state: string;
  /** Why it was held/removed, when the backend records one. */
  reason?: string | null;
  /** The content itself — the evidence the decision rests on. */
  evidence?: string | null;
  /** Report signal volume — context for the reviewer, never the verdict. */
  reportCount?: number | null;
  openAppeals?: number | null;
  /** Hashed author id, when known (ban/unban resolve through the target). */
  author?: string | null;
  /** Where to read it in context, when known (thread targets). */
  threadId?: string | null;
  no?: number | null;
  ago?: string | null;
  created_at?: string | null;
}

/** One open appeal against a held/removed target. */
export interface ModAppeal {
  id?: string;
  targetType: ModTargetType;
  targetId: string;
  message?: string | null;
  created_at?: string | null;
}

export interface ModQueueResponse {
  queue: ModQueueItem[];
  appeals: ModAppeal[];
  /** Scalar counters for the summary strip; values rendered as-is. */
  metrics: Record<string, number | string>;
  /** Held/removed breakdown by state + reason, when the backend sends it. */
  byStateReason?: { state: string; reason: string; count: number }[];
}

export interface ModActionVars {
  action: ModAction;
  targetType: ModTargetType;
  targetId: string;
}

// ---------------------------------------------------------------------------
// Votes
// ---------------------------------------------------------------------------

export interface VoteResult {
  voted: boolean;
  votes: number;
}

// ---------------------------------------------------------------------------
// Cases
// ---------------------------------------------------------------------------

export interface Case {
  slug: string;
  name: string;
  archive: string;
  archive_label: string;
  accent: string;
  coord: string;
  lede: string;
  pull: string;
  pull_cite: string;
  status: string;
}

/** The "◂ from record" style related-thread chip on a case detail page, or null. */
export interface RelatedThread {
  id: string;
  title: string;
  boardSlug: string;
  accent: string;
  ago: string;
}

export interface CaseThread extends RelatedThread {
  replies: number;
}

export interface CaseDetail {
  case: Case;
  /** Fact-checked story with resolved sources (worker/routes/cases.ts storyView). */
  story?: import("../../../worker/lib/caseStories").StoryView | null;
  threads?: CaseThread[];
  relatedThread: RelatedThread | null;
}

// ---------------------------------------------------------------------------
// Error shape (any non-2xx response body)
// ---------------------------------------------------------------------------

export interface ApiError {
  error: string;
}

// GET /api/ask (Spec 3)
export interface AskSource {
  n: number;
  record_id: string;
  title: string;
  page: number; // 0 = record card, else 1-based PDF page
  kind: RecordKind;
  thumb: string | null;
  /** Set when the match was the file's AI summary / AI key moments, not its own text. */
  ai?: "summary" | "moments";
  /** Hubs this source links to; absent on answers from before hub pages. */
  hubs?: HubLinks;
}
export interface AskResponse {
  /** The question as asked (original case); absent on answers cached before it existed. */
  question?: string;
  answer: string;
  sources: AskSource[];
  cached: boolean;
  /** The model that wrote it; absent on answers from before models could be picked. */
  model?: { provider: string; model: string };
  /** This ask's ask_log row, for sharing; null when the log write was rate-limited. */
  log_id?: number | null;
}

/** GET /api/ask/recent — questions their askers shared, newest first. */
export interface AskRecent {
  id: number;
  question: string;
  sources: number;
  asked_at: string;
  /** The shared answer's page; null for rows shared before answers were stored. */
  url: string | null;
}
/** GET /api/asks/:id — a shared answer, frozen when it was asked (Spec 8). */
export interface SharedAsk {
  id: number;
  question: string;
  answer: string;
  sources: AskSource[];
  model?: { provider: string; model: string };
  asked_at: string;
  url: string;
}
export interface AskRecentResponse {
  recent: AskRecent[];
}

// Top-picks API (worker/lib/toppicks/core.ts PickResult). status: fresh = live
// upstream data; stale = last-good copy while upstream fails; fallback = no
// data (items []), the UI hides the block.
export type TopPicks<T> = {
  source: string;
  status: "fresh" | "stale" | "fallback";
  items: T[];
  reason?: string;
  fetchedAt: string | null;
};

// worker/lib/toppicks/spaceflightNews.ts NewsItem
export type SpaceNewsItem = {
  id: string;
  title: string;
  url: string;
  site: string;
  summary: string;
  image: string | null;
  publishedAt: string;
};

/** GET /api/country/:slug (worker/routes/country.ts) — live merged catalog
 *  for one /archive/<slug> country archive. */
export interface CountryArchiveLive {
  slug: string;
  count: number;
  lastChecked: string | null;
  lastChanged: string | null;
  status: string | null;
  records: {
    id: string;
    title: string;
    summary: string | null;
    date: string | null;
    classification: string | null;
    region: string | null;
    agency: string | null;
    href: string | null;
  }[];
}
