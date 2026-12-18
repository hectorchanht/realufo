// Credit seam (conv-556, Dawn-App-Playbook §G "Credit from commit details"): this repo's
// history has Claude Code co-authors, so the /about manifesto line may never give the
// creator sole credit. Fails if "built by one creator" returns without AI beside it.
import { describe, expect, it } from "vitest";
import { ABOUT_HTML } from "../lib/about";

describe("about page credit", () => {
  it("names the AI co-builder beside the creator", () => {
    expect(ABOUT_HTML).toMatch(/built by one creator with AI/);
    expect(ABOUT_HTML).not.toMatch(/built by one creator,/);
  });
});
