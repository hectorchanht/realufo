// lib/commentTree — reply structure recovered from >>N quotes.
import { describe, it, expect } from "vitest";
import { ancestorsOf, buildCommentTree, type TreePost } from "../lib/commentTree";

const p = (no: number, body = "", isOp = false): TreePost => ({ no, body, isOp });
const nos = (nodes: { no: number }[]) => nodes.map((n) => n.no);

describe("buildCommentTree", () => {
  it("unquoted posts are roots in thread order; OP is a root", () => {
    const t = buildCommentTree([p(1001, "op", true), p(1002, "hi"), p(1003, "yo")]);
    expect(nos(t.roots)).toEqual([1001, 1002, 1003]);
    expect(t.roots.every((r) => r.depth === 0 && r.parentNo === null)).toBe(true);
  });

  it("a post nests under the first earlier post it quotes", () => {
    const t = buildCommentTree([
      p(1001, "op", true),
      p(1002, ">>1001 agreed"),
      p(1003, ">>1002 >>1001 nested"),
      p(1004, ">>1001 also top"),
    ]);
    expect(nos(t.roots)).toEqual([1001]);
    expect(nos(t.byNo.get(1001)!.children)).toEqual([1002, 1004]);
    expect(nos(t.byNo.get(1002)!.children)).toEqual([1003]);
    expect(t.byNo.get(1003)!.depth).toBe(2);
    expect(t.byNo.get(1003)!.parentNo).toBe(1002);
  });

  it("descendantCount counts the whole subtree, not just direct children", () => {
    const t = buildCommentTree([
      p(1001, "op", true),
      p(1002, ">>1001 a"),
      p(1003, ">>1002 b"),
      p(1004, ">>1003 c"),
      p(1005, ">>1001 d"),
    ]);
    expect(t.byNo.get(1001)!.descendantCount).toBe(4);
    expect(t.byNo.get(1002)!.descendantCount).toBe(2);
    expect(t.byNo.get(1004)!.descendantCount).toBe(0);
  });

  it("self-quotes, forward-quotes and missing quotes never become parents", () => {
    const t = buildCommentTree([
      p(1001, ">>1002 forward quote", true),
      p(1002, ">>1002 self quote"),
      p(1003, ">>9999 not in thread"),
      p(1004, ">>1004 >>9999 >>1002 first valid quote wins"),
    ]);
    // OP stays root despite quoting; self/missing quotes stay roots.
    expect(nos(t.roots)).toEqual([1001, 1002, 1003]);
    expect(t.byNo.get(1004)!.parentNo).toBe(1002);
  });

  it("mutual quotes cannot cycle: the later post nests under the earlier", () => {
    const t = buildCommentTree([p(1001, ">>1002", true), p(1002, ">>1001")]);
    expect(nos(t.roots)).toEqual([1001]);
    expect(t.byNo.get(1002)!.parentNo).toBe(1001);
    expect(ancestorsOf(t, 1002)).toEqual([1001]);
  });

  it("OP is a root even when it is not first and quotes an earlier post", () => {
    const t = buildCommentTree([p(1001, "early"), p(1002, ">>1001 op body", true), p(1003, ">>1002 reply")]);
    expect(nos(t.roots)).toEqual([1001, 1002]);
    expect(t.byNo.get(1003)!.parentNo).toBe(1002);
  });

  it("every post appears exactly once, even with duplicate Nos", () => {
    const posts = [p(1001, "op", true), p(1002, "a"), p(1002, ">>1001 dup"), p(1003, ">>1002 child")];
    const t = buildCommentTree(posts);
    const seen: number[] = [];
    const walk = (n: (typeof t.roots)[number]) => {
      seen.push(n.no);
      n.children.forEach(walk);
    };
    t.roots.forEach(walk);
    expect(seen.sort()).toEqual([1001, 1002, 1002, 1003]);
    // Quotes of a duplicated No. attach to the first occurrence.
    expect(t.byNo.get(1002)!.children.map((c) => c.no)).toEqual([1003]);
  });

  it("a long quote chain builds without recursion limits", () => {
    const posts = [p(1000, "op", true)];
    for (let i = 1; i <= 2000; i++) posts.push(p(1000 + i, `>>${1000 + i - 1} chain`));
    const t = buildCommentTree(posts);
    expect(t.roots).toHaveLength(1);
    expect(t.byNo.get(1000)!.descendantCount).toBe(2000);
    expect(t.byNo.get(3000)!.depth).toBe(2000);
  });

  it("empty thread → empty forest", () => {
    const t = buildCommentTree([]);
    expect(t.roots).toEqual([]);
    expect(t.byNo.size).toBe(0);
  });
});

describe("ancestorsOf", () => {
  const t = buildCommentTree([
    p(1001, "op", true),
    p(1002, ">>1001 a"),
    p(1003, ">>1002 b"),
    p(1004, ">>1003 c"),
    p(1005, "root"),
  ]);

  it("returns ancestors root-first, excluding the post itself", () => {
    expect(ancestorsOf(t, 1004)).toEqual([1001, 1002, 1003]);
    expect(ancestorsOf(t, 1002)).toEqual([1001]);
  });

  it("roots and unknown Nos have no ancestors", () => {
    expect(ancestorsOf(t, 1001)).toEqual([]);
    expect(ancestorsOf(t, 1005)).toEqual([]);
    expect(ancestorsOf(t, 9999)).toEqual([]);
  });
});
