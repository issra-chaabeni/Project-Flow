import { Moon, Sun } from "lucide-react";

export default function ThemeToggle({ theme, onToggleTheme, floating = false, compact = false }) {
  const isDark = theme === "dark";
  const Icon = isDark ? Sun : Moon;
  const action = isDark ? "Passer en mode clair" : "Passer en mode sombre";

  return (
    <button
      className={`theme-toggle${floating ? " theme-toggle-floating" : ""}${compact ? " theme-toggle-compact" : ""}`}
      type="button"
      onClick={onToggleTheme}
      aria-label={action}
      aria-pressed={isDark}
      title={action}
    >
      <Icon size={18} aria-hidden="true" />
      <span>{isDark ? "Mode clair" : "Mode sombre"}</span>
    </button>
  );
}
