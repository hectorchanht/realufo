// Dark/light switch for TopNav (desktop) and AppBar (mobile). Theme state +
// persistence live in ThemeProvider; this is just the reachable control.
import { IconButton } from "@astryxdesign/core";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "../theme/useTheme";
import AstryxScope from "./AstryxScope";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <AstryxScope className="flex-none">
      <IconButton
        label={`Switch to ${next} mode`}
        tooltip={`Switch to ${next} mode`}
        variant="secondary"
        onClick={() => setTheme(next)}
        className={className}
        icon={theme === "dark" ? <Sun size={15} strokeWidth={2} aria-hidden="true" /> : <Moon size={15} strokeWidth={2} aria-hidden="true" />}
      />
    </AstryxScope>
  );
}
