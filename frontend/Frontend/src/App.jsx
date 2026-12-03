import { useEffect, useState } from "react";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./context/useAuth";
import { api } from "./lib/api";
import { roleLabels } from "./lib/labels";
import Login from "./pages/login";
import Dashboard from "./pages/Dashbord";
import Projects from "./pages/Projects";
import Tasks from "./pages/Tasks";
import Employees from "./pages/Employees";
import Signup from "./pages/Signup";
import Sidebar from "./compenents/Sidebar";
import Navbar from "./compenents/Navbar";
import "./App.css";

const authPaths = ["/login", "/signup"];

function authPageFromPath(pathname) {
  return pathname === "/login" ? "login" : "signup";
}

function Workspace({ theme, onToggleTheme }) {
  const { user, logout } = useAuth();
  const [authPage, setAuthPage] = useState(() => authPageFromPath(window.location.pathname));
  const [activePage, setActivePage] = useState("dashboard");
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [team, setTeam] = useState([]);
  const [loadedUserId, setLoadedUserId] = useState(null);
  const [loadError, setLoadError] = useState({ userId: null, message: "" });
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    function syncAuthPath() {
      const pathname = window.location.pathname;
      if (user) {
        if (authPaths.includes(pathname)) window.history.replaceState(null, "", "/");
        return;
      }

      if (!authPaths.includes(pathname)) window.history.replaceState(null, "", "/signup");
      setAuthPage(authPageFromPath(window.location.pathname));
    }

    syncAuthPath();
    window.addEventListener("popstate", syncAuthPath);
    return () => window.removeEventListener("popstate", syncAuthPath);
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    async function load() {
      try {
        const requests = [api("/projects"), api("/tasks")];
        if (user.role === "admin" || user.role === "project_manager") {
          requests.push(api("/users"));
        }
        const [projectResult, taskResult, userResult] = await Promise.all(requests);
        if (!active) return;
        setProjects(projectResult.projects);
        setTasks(taskResult.tasks);
        setTeam(userResult?.users || []);
        setLoadedUserId(user.id);
        setLoadError({ userId: user.id, message: "" });
      } catch (error) {
        if (active) setLoadError({ userId: user.id, message: error.message });
      }
    }
    load();
    return () => { active = false; };
  }, [user, reloadCount]);

  function navigateAuth(page) {
    window.history.pushState(null, "", `/${page}`);
    setAuthPage(page);
  }

  if (!user) {
    const authProps = { theme, onToggleTheme };
    return authPage === "login"
      ? <Login {...authProps} onSignup={() => navigateAuth("signup")} />
      : <Signup {...authProps} onLogin={() => navigateAuth("login")} />;
  }

  const isAdmin = user.role === "admin";
  const canManage = isAdmin || user.role === "project_manager";
  const employees = team.filter((person) => person.role === "employee");
  const managers = team.filter((person) => person.role === "project_manager");
  const displayUser = { ...user, name: user.full_name, role: roleLabels[user.role] || user.role };
  const visibleLoadError = loadError.userId === user.id ? loadError.message : "";

  function retryLoad() {
    setLoadError({ userId: null, message: "" });
    setReloadCount((count) => count + 1);
  }

  function renderPage() {
    if (loadedUserId !== user.id && !visibleLoadError) {
      return <div className="content-card app-loading">Chargement des données depuis la base…</div>;
    }
    if (visibleLoadError && loadedUserId !== user.id) {
      return (
        <section className="content-card app-error" role="alert">
          <h2>Les données n’ont pas pu être chargées</h2>
          <p>{visibleLoadError}</p>
          <button className="primary-btn" type="button" onClick={retryLoad}>Réessayer</button>
        </section>
      );
    }

    switch (activePage) {
      case "projects":
        return (
          <Projects
            projects={projects}
            setProjects={setProjects}
            employees={employees}
            managers={managers}
            canManage={canManage}
            isAdmin={isAdmin}
          />
        );
      case "tasks":
        return (
          <Tasks
            tasks={tasks}
            setTasks={setTasks}
            employees={employees}
            projects={projects}
            canManage={canManage}
          />
        );
      case "employees":
        return isAdmin ? (
          <Employees employees={team} setEmployees={setTeam} currentUser={user} />
        ) : null;
      case "dashboard":
      default:
        return <Dashboard projects={projects} tasks={tasks} employees={employees} canManage={canManage} />;
    }
  }

  return (
    <div className="app-layout">
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        user={displayUser}
        logout={logout}
      />
      <main className="main-area">
        <Navbar user={displayUser} theme={theme} onToggleTheme={onToggleTheme} />
        {visibleLoadError && <p className="workspace-error" role="alert">{visibleLoadError}</p>}
        {renderPage()}
      </main>
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState("light");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function toggleTheme() {
    setTheme((currentTheme) => currentTheme === "dark" ? "light" : "dark");
  }

  return (
    <AuthProvider>
      <Workspace theme={theme} onToggleTheme={toggleTheme} />
    </AuthProvider>
  );
}
