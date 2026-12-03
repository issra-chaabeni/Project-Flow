
import React from "react";
import {
  LayoutDashboard,
  FolderKanban,
  ClipboardList,
  Users,
  LogOut
} from "lucide-react";

export default function Sidebar({ activePage, setActivePage, user, logout }) {
  const menu = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "projects", label: "Projets", icon: FolderKanban },
    { id: "tasks", label: "Tâches", icon: ClipboardList },
    ...(user?.role === "Administrateur"
      ? [{ id: "employees", label: "Employés", icon: Users }]
      : [])
  ];

  return (
    <aside className="sidebar">
      <div className="brand">
        <img className="brand-logo" src="/brand-mark.svg" alt="" aria-hidden="true" />
        <div>
          <h2>Project<span>Flow</span></h2>
          <small>Gestion de projets</small>
        </div>
      </div>

      <p className="menu-label">MENU PRINCIPAL</p>

      <nav className="sidebar-nav">
        {menu.map(item => {
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              className={`nav-link ${activePage === item.id ? "active" : ""}`}
              onClick={() => setActivePage(item.id)}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <div className="user-mini">
          <div className="avatar">
            {(user?.name || user?.email || "U").charAt(0).toUpperCase()}
          </div>

          <div className="user-info">
            <strong>{user?.name || user?.email || "Utilisateur"}</strong>
            <small>{user?.role || "Utilisateur"}</small>
          </div>
        </div>

        <button className="logout-link" onClick={logout}>
          <LogOut size={18} />
          <span>Déconnexion</span>
        </button>
      </div>
    </aside>
  );
}
