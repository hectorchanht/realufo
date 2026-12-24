// Expandable comment tree (Hector 2026-12-24: comments expand/collapse like
// X/YouTube). The forum has no explicit parent column — reply structure is
// recovered from the imageboard quote convention already in every body:
// a post's parent is the FIRST post it quotes (">>N", in body order) that is
// a real earlier post in this thread. Everything else (no quote, quote of a
// missing/later/self post) is a root, shown at the top level like a YouTube
// top-level comment. The OP is always a root — it *is* the thread.
//
// Pure + total: any post list yields a forest containing every post exactly
// once. Cycles are impossible by construction (a parent always sits earlier
// in the list than its child, so parent chains strictly decrease), and
// self-quotes / forward-quotes can never become a parent.
import { quotedNos } from "./quoteLinks";

/** The minimum a post needs to take part in the tree (api/types Post fits). */
export interface TreePost {
  no: number;
  body: string;
  isOp?: boolean;
}

export interface CommentNode<T extends TreePost = TreePost> {
  post: T;
  no: number;
  /** Parent post No., or null for a root. */
  parentNo: number | null;
  /** 0 for roots, +1 per nesting level. */
  depth: number;
  /** Direct replies, in thread (post) order. */
  children: CommentNode<T>[];
  /** Every reply below this node (children + their subtrees). */
  descendantCount: number;
}

export interface CommentTree<T extends TreePost = TreePost> {
  /** Top-level nodes (OP + unquoted posts), in thread order. */
  roots: CommentNode<T>[];
  /** No. → node, for deep links / quote jumps. First post wins on a duplicate No. */
  byNo: Map<number, CommentNode<T>>;
}

export function buildCommentTree<T extends TreePost>(posts: readonly T[]): CommentTree<T> {
  // First occurrence of each No. is the quotable target (Nos are unique in
  // practice; a duplicate later post can still parent onto the first).
  const indexByNo = new Map<number, number>();
  posts.forEach((p, i) => {
    if (!indexByNo.has(p.no)) indexByNo.set(p.no, i);
  });

  const nodes: CommentNode<T>[] = posts.map((post) => ({
    post,
    no: post.no,
    parentNo: null,
    depth: 0,
    children: [],
    descendantCount: 0,
  }));

  const roots: CommentNode<T>[] = [];
  posts.forEach((post, i) => {
    const node = nodes[i];
    let parent: CommentNode<T> | null = null;
    if (!post.isOp) {
      for (const q of quotedNos(post.body)) {
        const qi = indexByNo.get(q);
        // Earlier in the thread only: rejects self-quotes (qi === i),
        // forward-quotes (qi > i, incl. would-be cycles) and quotes of
        // posts that aren't in this thread at all. A later valid quote in
        // the same body still gets its chance to be the parent.
        if (qi !== undefined && qi < i) {
          parent = nodes[qi];
          break;
        }
      }
    }
    if (parent) {
      node.parentNo = parent.no;
      node.depth = parent.depth + 1;
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  });

  // Descendant counts, iterative post-order (a long quote chain must not
  // blow the call stack).
  const order: CommentNode<T>[] = [];
  const stack = [...roots];
  while (stack.length) {
    const n = stack.pop()!;
    order.push(n);
    stack.push(...n.children);
  }
  for (let i = order.length - 1; i >= 0; i--) {
    const n = order[i];
    n.descendantCount = n.children.reduce((sum, c) => sum + 1 + c.descendantCount, 0);
  }

  const byNo = new Map<number, CommentNode<T>>();
  for (const n of nodes) if (!byNo.has(n.no)) byNo.set(n.no, n);
  return { roots, byNo };
}

/**
 * Ancestor Nos of `no`, root-first, excluding `no` itself — exactly the set
 * a deep link (#p<no>) or quote jump must expand to reveal the post.
 * Unknown No. → []. The visited guard is belt-and-braces: parent chains
 * already strictly decrease (see header), so this cannot loop.
 */
export function ancestorsOf<T extends TreePost>(tree: CommentTree<T>, no: number): number[] {
  const out: number[] = [];
  const seen = new Set<number>([no]);
  let cur = tree.byNo.get(no)?.parentNo ?? null;
  while (cur !== null && !seen.has(cur)) {
    seen.add(cur);
    out.push(cur);
    cur = tree.byNo.get(cur)?.parentNo ?? null;
  }
  return out.reverse();
}
