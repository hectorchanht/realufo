// A few views of one panel: the Astryx tabs (one Tab stop, ←/→/Home/End move, the
// choice follows a click, Enter or Space) in the app's own button looks. The caller
// puts role="tabpanel", aria-label and `panelId` on what the tabs change.
import { Tab, TabList } from "@astryxdesign/core";

interface ViewTabsProps<T extends string> {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  panelId: string;
  /** Button look from index.css, e.g. "btn btn-tab". */
  look: string;
  className?: string;
}

export function ViewTabs<T extends string>({ label, value, options, onChange, panelId, look, className = "" }: ViewTabsProps<T>) {
  return (
    <TabList role="tablist" aria-label={label} value={value} onChange={(v) => onChange(v as T)} overflow="visible" className={`view-tabs ${className}`}>
      {options.map(([id, text]) => (
        <Tab key={id} value={id} label={text} panelId={panelId} className={look} />
      ))}
    </TabList>
  );
}
