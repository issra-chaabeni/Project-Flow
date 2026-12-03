
import React from "react";
import { Bell, Search } from "lucide-react";
import ThemeToggle from "./ThemeToggle";

export default function Navbar({ user, theme, onToggleTheme }) {
  return (
    <header className="navbar">
      <div className="search-box">
        <Search size={18} />
        <input
          type="search"
          placeholder="Rechercher un projet, une tâche..."
        />
      </div>

      <div className="navbar-user">
        <ThemeToggle theme={theme} onToggleTheme={onToggleTheme} compact />
        <button
          className="notification-btn"
          aria-label="Notifications"
          type="button"
        >
          <Bell size={20} />
          <span className="notification-dot"></span>
        </button>

        <div className="navbar-avatar">
          {(user?.name || user?.email || "U").charAt(0).toUpperCase()}
        </div>

        <div className="navbar-user-info">
          <strong>{user?.name || user?.email || "Utilisateur"}</strong>
          <small>{user?.role || "Utilisateur"}</small>
        </div>
      </div>
    </header>
  );
}
