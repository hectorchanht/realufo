import { Button } from "@astryxdesign/core";
import { RefreshCw } from "lucide-react";
import { useRouteError } from "react-router-dom";
import AstryxScope from "./AstryxScope";

// Lazy screen chunks 404 after a deploy (old hashed filename) → offer a reload.
const CHUNK_RE = /dynamically imported module|Importing a module script failed|Failed to fetch|error loading dynamically/i;

export function RouteError() {
  const err = useRouteError();
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const stale = CHUNK_RE.test(msg);
  return (
    <div data-screen="route-error" role="alert" className="px-5 py-16 text-center font-mono text-[12px] text-faint">
      {stale ? "a newer version of the site is live." : "something broke on this page."}
      <div className="mt-4">
        <AstryxScope>
          <Button label="reload" variant="secondary" size="sm" onClick={() => window.location.reload()} icon={<RefreshCw size={13} strokeWidth={2} aria-hidden="true" />} />
        </AstryxScope>
      </div>
    </div>
  );
}
