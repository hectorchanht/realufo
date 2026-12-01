import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { seedTestDB } from "./helpers";
import { nextCandidate, withinBudget, costOf, mediaFor, sqlTime, isManual, rankHeroes, HERO_PICKS, requestAutoShowcase, SHOWCASE_REQUEST } from "../lib/xpick";
import { inAnyTopic } from "../lib/topics";

beforeAll(async () => {
  await seedTestDB(env.DB);
  await env.DB.prepare("UPDATE bot_settings SET value='0' WHERE key='paused_picks'").run(); // migration 0038 seeds picks paused
});

const T = (iso: string) => new Date(iso + "Z");
const NOW = T("2026-10-10T15:00:00"); // pick slot open, highlight slot closed
// Pin the bot schedule/budget these tests were written for: the cloudflare:test env
// carries wrangler.jsonc's production vars (X_PICK_HOURS="15,18,21", X_DAILY_MAX="4"
// since bfa2884), which would turn "later the same day" into a fresh pick slot.
const BOT = { X_PICK_HOURS: "14", X_DAILY_MAX: "3", X_MONTHLY_USD_CAP: "10" };
const E = (extra: Record<string, unknown> = {}) => ({ ...env, ...BOT, X_SINCE: "2026-10-01", ...extra }) as any;

async function rec(id: string, kind: string, opts: { archive?: string; doc_date?: string; created?: string; thumb?: boolean } = {}) {
  const archive = opts.archive ?? "wargov";
  await env.DB.prepare(
    "INSERT INTO records(id,archive,kind,title,doc_date,status,created_at) VALUES (?,?,?,?,?,'live',?)"
  ).bind(id, archive, kind, `Title ${id}`, opts.doc_date ?? null, opts.created ?? "2026-09-01 00:00:00").run();
  if (opts.thumb) {
    await env.DB.prepare("INSERT INTO assets(record_id,role,cdn_url,mime) VALUES (?,'thumb',?,'image/jpeg')")
      .bind(id, `https://assets.realufo.org/thumbs/${archive}/${id}.jpg`).run();
    await env.MEDIA.put(`thumbs/${archive}/${id}.jpg`, new Uint8Array(100));
  }
}
const clip = (id: string, archive = "wargov", bytes = 100) => env.MEDIA.put(`clips/${archive}/${id}.mp4`, new Uint8Array(bytes));
const posted = (stream: string, ref: string, at: Date, cost = 0.015, status = "posted") =>
  env.DB.prepare("INSERT INTO x_posts(stream,ref,text,ai,cost_usd,status,created_at) VALUES (?,?,'t',0,?,?,?)")
    .bind(stream, ref, cost, status, sqlTime(at)).run();

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM x_posts").run();
  await env.DB.prepare("DELETE FROM threads WHERE id LIKE 'XT-%'").run(); // before records: FK
  await env.DB.prepare("DELETE FROM assets WHERE record_id LIKE 'XT-%'").run();
  await env.DB.prepare("DELETE FROM record_text WHERE record_id LIKE 'XT-%'").run();
  await env.DB.prepare("DELETE FROM records WHERE id LIKE 'XT-%'").run();
  // seed rows get created_at = real now, which would look like fresh releases
  await env.DB.prepare("UPDATE records SET created_at='2020-01-01 00:00:00'").run();
  const listed = await env.MEDIA.list({ prefix: "clips/" });
  for (const o of listed.objects) await env.MEDIA.delete(o.key);
});

describe("release candidates", () => {
  it("one summary per new war.gov release, linked to its archive filter, once settled 2h", async () => {
    await rec("XT-R1", "pdf", { doc_date: "10/8/26", created: "2026-10-10 06:10:00" });
    await rec("XT-R2", "video", { doc_date: "10/8/26", created: "2026-10-10 06:20:00" });
    await clip("XT-R2");
    expect((await nextCandidate(E(), T("2026-10-10T07:00:00")))?.stream).not.toBe("release"); // < 2h old
    const c = await nextCandidate(E(), T("2026-10-10T09:00:00"));
    expect(c).toMatchObject({ stream: "release", kinds: { pdf: 1, video: 1 } });
    if (c?.stream !== "release") throw 0;
    expect(c.ref).toBe("wargov:2026-10-08"); // stable: a late file with an earlier date can't renumber it
    expect(c.link).toMatch(/^https:\/\/realufo\.org\/archive\?release=\d+$/);
    expect(c.media).toEqual({ key: "clips/wargov/XT-R2.mp4", mime: "video/mp4", size: 100 });
  });
  it("never announces releases when X_SINCE is unset, or ones older than X_SINCE", async () => {
    await rec("XT-R3", "pdf", { doc_date: "10/9/26", created: "2026-10-10 06:00:00" });
    expect((await nextCandidate(E({ X_SINCE: "" }), NOW))?.stream).not.toBe("release");
    expect((await nextCandidate(E({ X_SINCE: "2026-10-11" }), NOW))?.stream).not.toBe("release");
  });
  it("groups other archives by archive + ingest day", async () => {
    await rec("XT-A1", "image", { archive: "aaro", created: "2026-10-10 06:00:00" });
    const c = await nextCandidate(E(), NOW);
    expect(c).toMatchObject({ stream: "release", ref: "aaro:2026-10-10", link: "https://realufo.org/archive?archive=aaro" });
  });
  it("skips a release already in x_posts", async () => {
    await rec("XT-A2", "pdf", { archive: "aaro", created: "2026-10-10 06:00:00" });
    await posted("release", "aaro:2026-10-10", NOW);
    expect((await nextCandidate(E(), NOW))?.stream).not.toBe("release");
  });
});

describe("gate on: a bot stream with an open job is skipped", () => {
  it("offers the next stream instead of re-drafting the busy one; gate off unchanged", async () => {
    const clear = async () => { await env.DB.prepare("DELETE FROM bot_job_versions").run(); await env.DB.prepare("DELETE FROM bot_jobs").run(); };
    await clear();
    await rec("XT-A3", "pdf", { archive: "aaro", created: "2026-10-10 06:00:00" });
    await rec("XT-V3", "video");
    await clip("XT-V3");
    await env.DB.prepare("INSERT INTO bot_jobs(kind,stream,ref,status,payload) VALUES ('post','release','aaro:2026-10-09','post_wait','{}')").run();
    expect((await nextCandidate(E(), NOW))?.stream).toBe("release"); // gate off: as before
    expect(await nextCandidate(E({ FEATURE_GATE: "on" }), NOW)).toMatchObject({ stream: "pick", ref: "XT-V3" });
    await env.DB.prepare("UPDATE bot_jobs SET status='skipped'").run(); // closed: the stream is free again
    expect((await nextCandidate(E({ FEATURE_GATE: "on" }), NOW))?.stream).toBe("release");
    await clear();
  });
});

describe("showcase (X_FORCE_SHOWCASE)", () => {
  it("posts the operator video + text for a live record, once, only if the video exists", async () => {
    await rec("XT-S1", "video");
    const early = T("2026-10-10T08:00:00");
    const S = { X_FORCE_SHOWCASE: "XT-S1", X_SHOWCASE_TEXT: "only 3 of 289 frames 👀" };
    expect(await nextCandidate(E(S), early)).toBeNull(); // no showcase video uploaded yet
    await env.MEDIA.put("showcase/wargov/XT-S1.mp4", new Uint8Array(50));
    const c = await nextCandidate(E(S), early);
    expect(c).toMatchObject({ stream: "showcase", ref: "XT-S1", text: "only 3 of 289 frames 👀", media: { key: "showcase/wargov/XT-S1.mp4", mime: "video/mp4" } });
    const { draft } = await import("../lib/xcopy");
    expect((await draft(env as any, c!)).text).toBe("only 3 of 289 frames 👀\nhttps://realufo.org/doc/XT-S1");
    await posted("showcase", "XT-S1", early);
    expect(await nextCandidate(E(S), early)).toBeNull(); // once per record
    expect(await nextCandidate(E({ X_FORCE_SHOWCASE: "XT-S1" }), early)).toBeNull(); // no text, no post
  });
});

describe("forced pick (X_FORCE_PICK)", () => {
  it("posts the named record outside pick slots, once, and only if live", async () => {
    await rec("XT-F1", "video");
    await clip("XT-F1");
    const early = T("2026-10-10T08:00:00"); // no pick slot reached
    expect(await nextCandidate(E(), early)).toBeNull();
    const c = await nextCandidate(E({ X_FORCE_PICK: "NOPE, XT-F1" }), early);
    expect(c).toMatchObject({ stream: "pick", ref: "XT-F1", media: { key: "clips/wargov/XT-F1.mp4" } });
    await posted("pick", "XT-F1", early);
    expect(await nextCandidate(E({ X_FORCE_PICK: "XT-F1" }), early)).toBeNull(); // already posted
  });

  it("never falls through to the bot's own picks once the forced record is posted", async () => {
    await rec("XT-F2", "video"); await clip("XT-F2");
    await rec("XT-F3", "video"); await clip("XT-F3"); // unapproved, and the pick slot is open
    await posted("pick", "XT-F2", T("2026-10-09T15:00:00")); // yesterday: today's slot is still open
    expect(await nextCandidate(E({ X_FORCE_PICK: "XT-F2" }), NOW)).toBeNull();
    expect(await nextCandidate(E({ X_FORCE_SHOWCASE: "XT-F2", X_SHOWCASE_TEXT: "t" }), NOW)).toBeNull();
  });
});

describe("daily pick", () => {
  it("prefers a video that has a clip, once per UTC day after 14:00", async () => {
    await rec("XT-V1", "video");
    await clip("XT-V1");
    expect(await nextCandidate(E(), T("2026-10-10T13:00:00"))).toBeNull();
    const c = await nextCandidate(E(), NOW);
    expect(c).toMatchObject({ stream: "pick", ref: "XT-V1", link: "https://realufo.org/doc/XT-V1", media: { key: "clips/wargov/XT-V1.mp4", mime: "video/mp4" } });
    await posted("pick", "XT-V1", NOW);
    expect(await nextCandidate(E(), T("2026-10-10T18:00:00"))).toBeNull();
  });
  it("X_PICK_HOURS spreads several picks across the day, one per passed slot", async () => {
    for (const v of ["XT-P1", "XT-P2", "XT-P3", "XT-P4"]) { await rec(v, "video"); await clip(v); }
    const env = E({ X_PICK_HOURS: "15,18,21" });
    const at = (h: string) => T(`2026-10-10T${h}:00:00`);
    expect(await nextCandidate(env, at("14"))).toBeNull();
    const first = await nextCandidate(env, at("15"));
    expect(first?.stream).toBe("pick");
    await posted("pick", first!.ref, at("15"));
    expect(await nextCandidate(env, at("16"))).toBeNull();      // slot 1 used, slot 2 not yet
    const second = await nextCandidate(env, at("18"));
    expect(second?.stream).toBe("pick");
    await posted("pick", second!.ref, at("18"));
    const third = await nextCandidate(env, at("21"));
    expect(third?.stream).toBe("pick");
    await posted("pick", third!.ref, at("21"));
    expect(await nextCandidate(env, at("23"))).toBeNull();      // 3 of 3 done
  });
  it("skips records whose title is the 'original title not published' placeholder", async () => {
    await rec("XT-V3", "video");
    await env.DB.prepare("UPDATE records SET title='AARO video · DOD_1 (original title not published)' WHERE id='XT-V3'").run();
    await clip("XT-V3");
    const c = await nextCandidate(E(), NOW);
    expect(c?.ref).not.toBe("XT-V3");
  });
  it("falls back to an image/pdf with its thumb when no clip is left", async () => {
    await rec("XT-I1", "image", { thumb: true });
    const c = await nextCandidate(E(), NOW);
    expect(c?.stream).toBe("pick");
    if (c?.stream !== "pick") throw 0;
    expect(["image", "pdf"]).toContain(c.record.kind);
  });
});

describe("highlight", () => {
  it("top-voted recent thread after 20:00, media only from its source record", async () => {
    await posted("pick", "already", T("2026-10-10T14:00:00"));
    await rec("XT-V2", "video");
    await clip("XT-V2");
    await env.DB.prepare(
      "INSERT INTO threads(id,title,op_body,votes,source_record_id,created_at) VALUES ('XT-T1','Odd lights','body text',99999,'XT-V2',?)"
    ).bind(sqlTime(T("2026-10-09T10:00:00"))).run();
    expect(await nextCandidate(E(), T("2026-10-10T19:00:00"))).toBeNull();
    const c = await nextCandidate(E({ X_HIGHLIGHT_MIN_VOTES: "5" }), T("2026-10-10T21:00:00"));
    expect(c).toMatchObject({ stream: "highlight", ref: "XT-T1", thread: { title: "Odd lights", votes: 99999 }, media: { key: "clips/wargov/XT-V2.mp4" } });
  });
});

describe("highlight opt-in", () => {
  it("is off unless X_HIGHLIGHT_MIN_VOTES is set (votes are forgeable by one person)", async () => {
    await posted("pick", "already", T("2026-10-10T14:00:00"));
    await env.DB.prepare("INSERT INTO threads(id,title,op_body,votes,created_at) VALUES ('XT-T2','t','b',99999,?)")
      .bind(sqlTime(T("2026-10-09T10:00:00"))).run();
    expect(await nextCandidate(E({ X_HIGHLIGHT_MIN_VOTES: "" }), T("2026-10-10T21:00:00"))).toBeNull();
  });
});

describe("mediaFor", () => {
  it("skips thumbs over X's 5 MB image limit", async () => {
    await rec("XT-BIG", "image", { thumb: true });
    await env.MEDIA.put("thumbs/wargov/XT-BIG.jpg", new Uint8Array(5 * 1024 * 1024 + 1));
    expect(await mediaFor(E(), { id: "XT-BIG", archive: "wargov", kind: "image" })).toBeNull();
  });
});

describe("budget", () => {
  it("costs: URL $0.20, plain $0.015, +$0.015 with media", () => {
    const m = { key: "k", mime: "video/mp4", size: 1 };
    expect(costOf({ stream: "release", ref: "r", label: "", link: "", kinds: {}, titles: [], media: null })).toBeCloseTo(0.2);
    expect(costOf({ stream: "pick", ref: "p", record: {} as any, link: "https://realufo.org/doc/p", media: m })).toBeCloseTo(0.215);
    expect(costOf({ stream: "highlight", ref: "h", thread: {} as any, media: m })).toBeCloseTo(0.03);
  });
  it("enforces the daily max and monthly cap; failed rows don't count", async () => {
    await posted("pick", "a", NOW);
    await posted("pick", "b", NOW);
    await posted("pick", "f", NOW, 5, "failed");
    expect(await withinBudget(E(), 0.015, NOW)).toBe(true);
    await posted("pick", "c", NOW);
    expect(await withinBudget(E(), 0.015, NOW)).toBe(false); // 3/day
    expect(await withinBudget(E({ X_DAILY_MAX: "10", X_MONTHLY_USD_CAP: "0.05" }), 0.015, NOW)).toBe(false); // 0.045+0.015 > 0.05
  });
  it("counts story-poll posts in the monthly $ cap", async () => {
    await env.DB.prepare("INSERT OR IGNORE INTO articles(slug,title,body) VALUES ('budget-poll','T','B')").run();
    await env.DB.prepare("INSERT INTO poll_social(slug,platform,status,cost_usd,created_at) VALUES ('budget-poll','x','posted',0.05,?)")
      .bind(sqlTime(NOW)).run();
    expect(await withinBudget(E({ X_MONTHLY_USD_CAP: "0.06" }), 0.015, NOW, true)).toBe(false); // 0.05 + 0.015 > 0.06
    await env.DB.prepare("DELETE FROM poll_social WHERE slug='budget-poll'").run();
  });
});

// Spec 009 step 2: the newest war.gov release's hero records, one a day after the announcement.
describe("release hero picks", () => {
  const REL = "12/28/26"; // newer than any seed release
  const pages = (id: string, n: number) =>
    env.DB.prepare("INSERT INTO record_text(record_id,pages,total_pages) VALUES (?,'[]',?)").bind(id, n).run();
  const announce = (at: Date) => posted("release", "wargov:2026-12-28", at);
  const DAY2 = T("2026-12-30T03:00:00"); // before any pick slot: hero picks skip it
  async function release() {
    await rec("XT-H1", "pdf", { doc_date: REL, thumb: true }); await pages("XT-H1", 40);
    await rec("XT-H2", "pdf", { doc_date: REL, thumb: true }); await pages("XT-H2", 300);
    await rec("XT-H3", "pdf", { doc_date: REL }); await pages("XT-H3", 900); // no thumb/clip: ranks last
    await rec("XT-H4", "pdf", { doc_date: REL, thumb: true }); await pages("XT-H4", 40);
    await env.DB.prepare("UPDATE records SET title='AAWSAP DIRD study' WHERE id='XT-H4'").run(); // topic hub breaks the 40-page tie
  }

  it("waits for the announcement, then picks the top-ranked record on a later day, outside the pick slots", async () => {
    await release();
    expect(await nextCandidate(E(), DAY2)).toBeNull(); // no announcement yet
    await announce(T("2026-12-30T00:00:00"));
    expect(await nextCandidate(E(), DAY2)).toBeNull(); // announced today: picks start tomorrow
    await env.DB.prepare("UPDATE x_posts SET created_at='2026-12-29 09:00:00' WHERE stream='release'").run();
    const c = await nextCandidate(E(), DAY2);
    expect(c).toMatchObject({ stream: "pick", ref: "XT-H2", manual: true, hero: "wargov:2026-12-28", link: "https://realufo.org/doc/XT-H2" });
    expect(isManual(c!)).toBe(true); // skips the daily count; the monthly $ cap still applies
  });

  it("one a day, newest release only, and never more than 1 + HERO_PICKS posts per release", async () => {
    await release();
    await announce(T("2026-12-29T09:00:00"));
    await posted("pick", "XT-H2", T("2026-12-30T01:00:00"));
    expect(await nextCandidate(E(), DAY2)).toBeNull(); // today's hero already out
    const d3 = T("2026-12-31T03:00:00");
    expect((await nextCandidate(E(), d3))?.ref).toBe("XT-H4"); // tie on pages, topic hub wins
    await posted("pick", "XT-H4", d3);
    await posted("pick", "XT-H1", T("2027-01-01T03:00:00"), 0.2, "failed"); // failed: not counted (and, as for any pick, not re-offered)
    const d4 = T("2027-01-01T06:00:00");
    expect((await nextCandidate(E(), d4))?.ref).toBe("XT-H3");
    await posted("pick", "XT-H3", d4);
    expect(HERO_PICKS).toBe(3);
    await rec("XT-H5", "pdf", { doc_date: REL, thumb: true }); // still unposted, but the release is done
    expect(await nextCandidate(E(), T("2027-01-02T03:00:00"))).toBeNull(); // 3 picks posted: stop
    // once a newer release lands, the older one gets no more hero picks: the new one is announced first
    await env.DB.prepare("DELETE FROM x_posts WHERE stream='pick'").run();
    await rec("XT-H9", "pdf", { doc_date: "12/31/26", created: "2026-12-31 06:00:00" });
    expect(await nextCandidate(E(), T("2027-01-02T03:00:00"))).toMatchObject({ stream: "release", ref: "wargov:2026-12-31" });
    await posted("release", "wargov:2026-12-31", T("2027-01-02T03:00:00"));
    expect(await nextCandidate(E(), T("2027-01-02T06:00:00"))).toBeNull(); // old release's XT-H1/H5 never offered, new one waits a day
    expect((await nextCandidate(E(), T("2027-01-03T03:00:00")))?.ref).toBe("XT-H9");
  });

  it("skips a record that already has a showcase post", async () => {
    await release();
    await announce(T("2026-12-29T09:00:00"));
    await posted("showcase", "XT-H2", T("2026-12-29T10:00:00"));
    expect((await nextCandidate(E(), DAY2))?.ref).toBe("XT-H4");
  });

  it("ranking: media first, then pages, then topic hub, then id", () => {
    const r = (id: string, pages: number | null, thumb = 1, title = "x") => ({ id, title, summary: null, agency: null, pages, thumb });
    const order = rankHeroes([r("A", 900, 0), r("B", 10), r("C", 50), r("D", 10, 1, "AAWSAP report"), r("E", null, 0)], new Set(["A"]));
    expect(order.map((x) => x.id)).toEqual(["A", "C", "D", "B", "E"]); // A has a clip
    expect(inAnyTopic({ id: "z", title: "Project Blue Book card" })).toBe(true);
    expect(inAnyTopic({ id: "CIA-UAP-D022", summary: "an office for nuclear matters" })).toBe(false); // excluded id
    expect(inAnyTopic({ id: "DOW-UAP-D017", title: "memo" })).toBe(true); // included id
    expect(inAnyTopic({ id: "z", title: "Weather balloon memo" })).toBe(false);
  });
});

// Spec 009 step 3: the Worker names the auto-showcase target, ingest renders it, the cron posts it once.
describe("release auto-showcase", () => {
  const REL = "12/28/26";
  const DAY2 = T("2026-12-30T03:00:00");
  const text = (id: string, n: number, ai: string | null) =>
    env.DB.prepare("INSERT INTO record_text(record_id,pages,total_pages,ai_summary) VALUES (?,'[]',?,?)").bind(id, n, ai).run();
  async function release(ai: string | null = "A 2009 contractor report on the Utah ranch.", thumb = true) {
    await rec("XT-S7", "pdf", { doc_date: REL, thumb }); await text("XT-S7", 500, ai);
    await rec("XT-S8", "pdf", { doc_date: REL, thumb: true }); await text("XT-S8", 20, "Short memo.");
    await posted("release", "wargov:2026-12-28", T("2026-12-29T09:00:00"));
  }
  const render = async (id = "XT-S7", t = "A 2009 report on the Utah ranch 👀") => {
    await env.MEDIA.put(`showcase/wargov/${id}.mp4`, new Uint8Array(70));
    await env.MEDIA.put(`showcase/wargov/${id}.auto.json`, JSON.stringify({ text: t }));
  };
  beforeEach(async () => {
    for (const k of [SHOWCASE_REQUEST, "showcase/wargov/XT-S7.mp4", "showcase/wargov/XT-S7.auto.json", "showcase/wargov/XT-S8.mp4", "showcase/wargov/XT-S8.auto.json"])
      await env.MEDIA.delete(k);
  });

  it("requests the top hero, then posts the rendered Short once, ahead of hero picks", async () => {
    await release();
    expect(await requestAutoShowcase(E())).toMatchObject({ id: "XT-S7", archive: "wargov", release: "wargov:2026-12-28" });
    expect(await (await env.MEDIA.get(SHOWCASE_REQUEST))!.json()).toMatchObject({ id: "XT-S7" });
    expect((await nextCandidate(E(), DAY2))?.stream).toBe("pick"); // not rendered yet: the hero pick goes instead
    await render();
    const c = await nextCandidate(E(), DAY2);
    expect(c).toMatchObject({ stream: "showcase", ref: "XT-S7", text: "A 2009 report on the Utah ranch 👀", media: { key: "showcase/wargov/XT-S7.mp4" } });
    expect(isManual(c!)).toBe(true);
    await posted("showcase", "XT-S7", DAY2);
    expect((await nextCandidate(E(), DAY2))?.stream).not.toBe("showcase"); // once
    expect(await requestAutoShowcase(E())).toBeNull(); // the release has its showcase: no new request
  });

  it("a hand-made showcase in the release wins; no request before the announcement", async () => {
    await rec("XT-S7", "pdf", { doc_date: REL, thumb: true }); await text("XT-S7", 500, "Report.");
    expect(await requestAutoShowcase(E())).toBeNull(); // not announced
    await posted("release", "wargov:2026-12-28", T("2026-12-29T09:00:00"));
    await render();
    await posted("showcase", "XT-S8-hand", T("2026-12-29T10:00:00")).catch(() => 0);
    await rec("XT-S8", "pdf", { doc_date: REL, thumb: true });
    await env.DB.prepare("UPDATE x_posts SET ref='XT-S8' WHERE stream='showcase'").run(); // hand-made post for another file of the release
    expect(await requestAutoShowcase(E())).toBeNull();
    expect((await nextCandidate(E(), DAY2))?.stream).not.toBe("showcase");
  });

  it("no AI summary or no thumb on the top hero: no showcase (hero picks only)", async () => {
    await release(null);
    expect(await requestAutoShowcase(E())).toBeNull();
    await render();
    expect((await nextCandidate(E(), DAY2))?.stream).toBe("pick");
  });
});
