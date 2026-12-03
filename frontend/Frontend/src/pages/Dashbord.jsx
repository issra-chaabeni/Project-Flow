
import React from "react";
import {
  FolderKanban,
  ClipboardList,
  Users,
  CheckCircle,
  Clock,
  AlertCircle
} from "lucide-react";
import { projectStatusLabels, taskStatusLabels } from "../lib/labels";

export default function Dashboard({ projects = [], tasks = [], employees = [], canManage = false }) {
  const completedTasks = tasks.filter(
    t => t.status === "completed"
  ).length;

  const pendingTasks = tasks.filter(
    t => t.status !== "completed"
  ).length;

  const activeProjects = projects.filter(
    p => p.status === "in_progress"
  ).length;

  const stats = [
    { title: "Total projets", value: projects.length, icon: FolderKanban, color: "purple" },
    { title: "Total tâches", value: tasks.length, icon: ClipboardList, color: "pink" },
    ...(canManage ? [{ title: "Employés", value: employees.length, icon: Users, color: "blue" }] : []),
    { title: "Tâches terminées", value: completedTasks, icon: CheckCircle, color: "green" }
  ];

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Bienvenue sur votre espace de gestion ProjectFlow.</p>
        </div>
        <span className="dashboard-date">
          Espace de travail
        </span>
      </div>

      <div className="stats-grid">
        {stats.map((stat, index) => {
          const Icon = stat.icon;

          return (
            <div className="stat-card" key={index}>
              <div className={`stat-icon ${stat.color}`}>
                <Icon size={25} />
              </div>
              <div>
                <p>{stat.title}</p>
                <h2>{stat.value}</h2>
              </div>
            </div>
          );
        })}
      </div>

      <div className="dashboard-grid">
        <section className="content-card">
          <div className="card-heading">
            <h2>Projets actifs</h2>
            <FolderKanban size={22} />
          </div>

          <div className="project-total">
            {activeProjects}
            <span>projets en cours</span>
          </div>

          {projects.slice(0, 4).map(project => (
            <div className="simple-item" key={project.id}>
              <div>
                <strong>{project.name}</strong>
                <p>{project.description || "Aucune description"}</p>
              </div>
                <span className="status">{projectStatusLabels[project.status] || project.status}</span>
            </div>
          ))}

          {projects.length === 0 && (
            <p className="empty-message">
              Aucun projet pour le moment.
            </p>
          )}
        </section>

        <section className="content-card">
          <div className="card-heading">
            <h2>État des tâches</h2>
            <ClipboardList size={22} />
          </div>

          <div className="task-summary">
            <Clock size={20} />
            <span>En attente</span>
            <strong>{pendingTasks}</strong>
          </div>

          <div className="task-summary">
            <CheckCircle size={20} />
            <span>Terminées</span>
            <strong>{completedTasks}</strong>
          </div>

          <div className="task-summary">
            <AlertCircle size={20} />
            <span>Total</span>
            <strong>{tasks.length}</strong>
          </div>
        </section>
      </div>

      <section className="content-card recent-tasks">
        <div className="card-heading">
          <h2>Dernières tâches</h2>
          <ClipboardList size={22} />
        </div>

        {tasks.slice(0, 5).map(task => (
          <div className="simple-item" key={task.id}>
            <div>
              <strong>{task.title}</strong>
              <p>Responsable : {task.assignee_name || "Non attribué"}</p>
            </div>
            <span className="status">{taskStatusLabels[task.status] || task.status}</span>
          </div>
        ))}

        {tasks.length === 0 && (
          <p className="empty-message">
            Aucune tâche enregistrée.
          </p>
        )}
      </section>
    </div>
  );
}
