import type { ReactNode } from "react";

/**
 * The Astryx theme scope for one control subtree (a form, a toolbar
 * cluster). Wrap controls only — never whole panels: the Dawn theme's
 * reset layer restyles headings/prose inside [data-astryx-theme].
 * Mode + brand mapping live in theme/astryx-scope.css.
 */
export default function AstryxScope({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={className ? `astryx-scope ${className}` : "astryx-scope"} data-astryx-theme="dawn">
      {children}
    </div>
  );
}
