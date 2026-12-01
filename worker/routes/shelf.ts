// GET /api/shelf/queue — depth of the Reading Shelf's daily schedule (2 titles/day).
// Read by .github/workflows/shelf-queue.yml, which opens an issue when the queue runs low.
import { json } from "../lib/json";
import { shelfQueue } from "../lib/affiliate";

export const shelfQueueApi = () => json({ ok: true, ...shelfQueue() });
