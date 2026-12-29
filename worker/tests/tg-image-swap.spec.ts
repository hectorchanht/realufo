// "換張圖": the owner asks for a new image, sends a photo as a reply, then approves.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import worker from "../index";
import { seedTestDB } from "./helpers";
import { createJob, getJob, setMessages } from "../lib/jobs";

const OFF = Object.fromEntries(["FB", "IG", "THREADS", "BSKY", "YT", "TIKTOK", "TG"].map((s) => ["FEATURE_SOCIAL_" + s, "off"]));
const E = {
  ...env, ...OFF, FEATURE_PUSH: "off", X_POLLS: "", FEATURE_X: "dry", FEATURE_GATE: "on", X_MONTHLY_USD_CAP: "10",
  X_API_KEY: "k", X_API_SECRET: "s", X_ACCESS_TOKEN: "t", X_ACCESS_SECRET: "ts",
  TELEGRAM_BOT_TOKEN: "T0K", TELEGRAM_OWNER_ID: "777", TELEGRAM_WEBHOOK_SECRET: "hook",
  AI: { run: async () => ({ response: '{"intent":"edit","field":"image","value":"","confidence":0.9}' }) },
} as any;
const OLD = { key: "thumbs/swap-old.jpg", mime: "image/jpeg", size: 3 };
const NEW_KEY = "portal/pick/SWAP-1-v2.jpg";

let sent: { method: string; body: any; id: number }[] = [];
const hook = (message: object) =>
  worker.fetch(new Request("https://realufo.org/__tg", {
    method: "POST", headers: { "x-telegram-bot-api-secret-token": "hook", "content-type": "application/json" },
    body: JSON.stringify({ message: { message_id: 200, from: { id: 777 }, chat: { id: 777 }, ...message } }),
  }), E, {} as any);
const sendPhoto = (to: number) => hook({ photo: [{ file_id: "small" }, { file_id: "big" }], reply_to_message: { message_id: to } });
const mk = async () => {
  const text = "Look\nhttps://realufo.org/doc/SWAP-1";
  const j = (await createJob(E, { kind: "post", stream: "pick", ref: "SWAP-1", status: "post_wait", caption: text, media: OLD,
    payload: { x: { stream: "pick", ref: "SWAP-1", text, ai: false, media: OLD, cost: 0.2 } } }))!;
  await setMessages(E, j.id, [101]);
  return j.id;
};

beforeAll(() => seedTestDB(env.DB));
beforeEach(async () => {
  for (const t of ["bot_job_versions", "bot_jobs", "social_posts", "x_posts"]) await env.DB.prepare(`DELETE FROM ${t}`).run();
  await env.MEDIA.put(OLD.key, "old");
  await env.MEDIA.delete(NEW_KEY);
  sent = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
    const url = String(u);
    if (url === "https://api.telegram.org/file/botT0K/photos/big.jpg") return new Response("new-image");
    if (!url.startsWith("https://api.telegram.org/")) throw new Error("unexpected fetch " + url);
    const method = url.split("/").pop()!;
    const body = init.body instanceof FormData ? Object.fromEntries(init.body as any) : JSON.parse(init.body);
    if (method === "getFile") return new Response(JSON.stringify({ ok: true, result: { file_path: `photos/${body.file_id}.jpg` } }));
    const id = 300 + sent.length;
    sent.push({ method, body, id });
    return new Response(JSON.stringify({ ok: true, result: { message_id: id } }));
  });
});
afterEach(() => vi.restoreAllMocks());

describe("image swap", () => {
  it("a photo nobody asked for changes nothing", async () => {
    const id = await mk();
    await sendPhoto(101);
    expect(await getJob(E, id)).toMatchObject({ version: 1, media: OLD });
    expect(await env.MEDIA.head(NEW_KEY)).toBeNull();
  });

  it("asked for, then sent on the preview: the largest size is stored and a new version waits for approval", async () => {
    const id = await mk();
    await hook({ text: "換張圖", reply_to_message: { message_id: 101 } });
    expect(await getJob(E, id)).toMatchObject({ version: 1, payload: { awaitingImage: true } });
    await sendPhoto(101);
    expect(await getJob(E, id)).toMatchObject({
      status: "post_wait", version: 2, media: { key: NEW_KEY, mime: "image/jpeg", size: 9 }, payload: { awaitingImage: false },
    });
    expect(await (await env.MEDIA.get(NEW_KEY))!.text()).toBe("new-image");
  });

  // BUG (2026-12-29, not fixed here): the prompt says "reply to this message", but its message id is never
  // stored in tg_msgs, so that reply is answered "preview out of date". Drop .fails together with the fix.
  it.fails("the photo is accepted as a reply to the bot's own prompt, as the prompt asks", async () => {
    const id = await mk();
    await hook({ text: "換張圖", reply_to_message: { message_id: 101 } });
    await sendPhoto(sent.filter((s) => s.method === "sendMessage").at(-1)!.id);
    expect((await getJob(E, id))!.version).toBe(2);
  });

  // BUG (2026-12-29, not fixed here): approve() publishes payload.x.media, which the swap never updates, so the
  // preview shows the new image and X gets the old one. Drop .fails together with the fix.
  it.fails("approving after a swap publishes the new image", async () => {
    const id = await mk();
    await hook({ text: "換張圖", reply_to_message: { message_id: 101 } });
    await sendPhoto(101);
    await worker.fetch(new Request("https://realufo.org/__tg", {
      method: "POST", headers: { "x-telegram-bot-api-secret-token": "hook", "content-type": "application/json" },
      body: JSON.stringify({ callback_query: { id: "c", from: { id: 777 }, data: `ok:${id}:2`, message: { message_id: 101, chat: { id: 777 } } } }),
    }), E, {} as any);
    const x = await env.DB.prepare("SELECT * FROM x_posts WHERE ref='SWAP-1'").first<any>();
    expect(JSON.stringify(x)).toContain(NEW_KEY);
  });
});
