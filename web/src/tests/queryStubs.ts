// Idle stand-ins for the write hooks of ../api/queries, for a screen test that mocks the module but never posts:
//   vi.mock("../api/queries", async () => ({ ...(await import("./queryStubs")).idleWrites, useFeed: … }));
import { vi } from "vitest";

const idle = () => ({ mutate: vi.fn(), isPending: false });

export const idleWrites = {
  useVote: idle,
  useAddComment: idle,
  useDiscussionStarter: () => ({ data: undefined, isLoading: false }),
  useRewriteStarter: () => ({ ...idle(), error: null }),
};
