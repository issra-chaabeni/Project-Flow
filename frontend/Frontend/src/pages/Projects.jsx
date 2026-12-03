import { useState } from "react";
import { api } from "../lib/api";
import { projectStatusLabels, roleLabels } from "../lib/labels";
import {
  Plus, Pencil, Trash2, FolderKanban, CalendarDays, X, Search, Users,
} from "lucide-react";

const initialForm = {
  name: "",
  description: "",
  start_date: "",
  end_date: "",
  status: "not_started",
  manager_id: "",
};

function ProjectMembers({ project, employees, canManage }) {
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState([]);
  const [memberId, setMemberId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || members.length) return;
    setLoading(true);
    setError("");
    try {
      setMembers((await api(`/projects/${project.id}/members`)).members);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function addMember(event) {
    event.preventDefault();
    if (!memberId) return;
    setError("");
    try {
      await api(`/projects/${project.id}/members`, {
        method: "POST",
        body: { user_id: memberId },
      });
      setMembers((await api(`/projects/${project.id}/members`)).members);
      setMemberId("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function removeMember(id) {
    setError("");
    try {
      await api(`/projects/${project.id}/members/${id}`, { method: "DELETE" });
      setMembers((current) => current.filter((member) => member.id !== id));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div className="project-members">
      <button className="secondary-btn" type="button" onClick={toggle}>
        <Users size={15} /> {open ? "Masquer l’équipe" : "Gérer l’équipe"}
      </button>
      {open && (
        <div className="project-members-panel">
          {error && <p className="form-error" role="alert">{error}</p>}
          {loading ? <p>Chargement des membres…</p> : (
            <>
              {members.length ? members.map((member) => (
                <div className="project-member-row" key={member.id}>
                  <span>{member.full_name} <small>{roleLabels[member.role]}</small></span>
                  {canManage && <button type="button" className="delete-btn" onClick={() => removeMember(member.id)}>Retirer</button>}
                </div>
              )) : <p>Aucun membre pour le moment. Ajoutez des employés pour leur affecter des tâches.</p>}
              {canManage && (
                <form className="project-member-add" onSubmit={addMember}>
                  <select aria-label="Choisir un employé" value={memberId} onChange={(event) => setMemberId(event.target.value)} required>
                    <option value="">Choisir un employé</option>
                    {employees.filter((employee) => !members.some((member) => member.id === employee.id)).map((employee) => (
                      <option key={employee.id} value={employee.id}>{employee.full_name}</option>
                    ))}
                  </select>
                  <button className="primary-btn" type="submit" disabled={!memberId}>Ajouter</button>
                </form>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function Projects({ projects = [], setProjects, employees = [], managers = [], canManage, isAdmin }) {
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function refreshProjects() {
    setProjects((await api("/projects")).projects);
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) return;
    setError("");
    setSaving(true);
    const payload = {
      ...form,
      name: form.name.trim(),
      description: form.description.trim() || null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      ...(isAdmin ? { manager_id: form.manager_id || null } : {}),
    };
    if (!isAdmin) delete payload.manager_id;
    try {
      if (editingId) await api(`/projects/${editingId}`, { method: "PUT", body: payload });
      else await api("/projects", { method: "POST", body: payload });
      await refreshProjects();
      setForm(initialForm);
      setEditingId(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function edit(project) {
    setForm({
      name: project.name || "",
      description: project.description || "",
      start_date: project.start_date || "",
      end_date: project.end_date || "",
      status: project.status || "not_started",
      manager_id: project.manager_id || "",
    });
    setEditingId(project.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(id) {
    if (!window.confirm("Voulez-vous vraiment supprimer ce projet ?")) return;
    setError("");
    try {
      await api(`/projects/${id}`, { method: "DELETE" });
      setProjects((current) => current.filter((project) => project.id !== id));
      if (editingId === id) cancelEdit();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(initialForm);
  }

  const filteredProjects = projects.filter((project) =>
    `${project.name} ${project.description || ""}`.toLowerCase().includes(search.toLowerCase())
  );
  const inProgress = projects.filter((project) => project.status === "in_progress").length;
  const completed = projects.filter((project) => project.status === "completed").length;

  return (
    <div className="page-content projects-page">
      <div className="page-heading">
        <div><h1>Gestion des projets</h1><p>Organisez, gérez et suivez vos projets.</p></div>
        <div className="projects-heading-icon"><FolderKanban size={25} /></div>
      </div>

      <div className="project-stats">
        <div className="project-stat-card"><div className="project-stat-icon purple-bg"><FolderKanban size={22} /></div><div><p>Total des projets</p><h2>{projects.length}</h2></div></div>
        <div className="project-stat-card"><div className="project-stat-icon blue-bg"><CalendarDays size={22} /></div><div><p>Projets en cours</p><h2>{inProgress}</h2></div></div>
        <div className="project-stat-card"><div className="project-stat-icon green-bg"><FolderKanban size={22} /></div><div><p>Projets terminés</p><h2>{completed}</h2></div></div>
      </div>

      {canManage && (
        <form className="content-card project-form" onSubmit={submit}>
          <div className="project-form-heading">
            <div><h2>{editingId ? "Modifier le projet" : "Nouveau projet"}</h2><p>Les changements sont enregistrés dans PostgreSQL.</p></div>
            {editingId && <button type="button" className="cancel-icon-btn" onClick={cancelEdit} aria-label="Annuler la modification"><X size={19} /></button>}
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="project-form-grid">
            <div className="form-field"><label>Nom du projet *</label><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength="160" required /></div>
            <div className="form-field"><label>Date de début</label><input type="date" value={form.start_date} onChange={(event) => setForm({ ...form, start_date: event.target.value })} /></div>
            <div className="form-field"><label>Date de fin</label><input type="date" value={form.end_date} onChange={(event) => setForm({ ...form, end_date: event.target.value })} /></div>
            <div className="form-field"><label>Statut du projet</label><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{Object.entries(projectStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            {isAdmin && <div className="form-field"><label>Chef de projet</label><select value={form.manager_id} onChange={(event) => setForm({ ...form, manager_id: event.target.value })}><option value="">Non attribué</option>{managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.full_name}</option>)}</select></div>}
            <div className="form-field full-field"><label>Description</label><textarea rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength="10000" /></div>
          </div>
          <div className="project-form-actions"><button className="primary-btn" type="submit" disabled={saving}><Plus size={18} />{saving ? "Enregistrement…" : editingId ? "Enregistrer les modifications" : "Ajouter le projet"}</button>{editingId && <button type="button" className="secondary-btn" onClick={cancelEdit}>Annuler</button>}</div>
        </form>
      )}

      {!canManage && error && <p className="form-error" role="alert">{error}</p>}
      <section className="content-card project-list-section">
        <div className="project-list-heading"><div><h2>Mes projets</h2><p>{projects.length} projet(s) enregistré(s)</p></div><div className="project-search"><Search size={17} /><input type="search" placeholder="Rechercher…" value={search} onChange={(event) => setSearch(event.target.value)} /></div></div>
        {filteredProjects.length ? (
          <div className="projects-grid">
            {filteredProjects.map((project) => (
              <article className="project-card" key={project.id}>
                <div className="project-card-top"><div className="project-card-icon"><FolderKanban size={22} /></div><span className={`project-status ${project.status === "completed" ? "status-completed" : project.status === "on_hold" ? "status-pending" : "status-progress"}`}>{projectStatusLabels[project.status] || project.status}</span></div>
                <h3>{project.name}</h3>
                {project.manager_name && <p className="project-description">Responsable : {project.manager_name}</p>}
                <p className="project-description">{project.description || "Aucune description disponible."}</p>
                <div className="project-deadline"><CalendarDays size={16} /><span>Échéance : {project.end_date || "Non définie"}</span></div>
                {canManage && <ProjectMembers project={project} employees={employees} canManage={canManage} />}
                {canManage && <div className="project-card-actions"><button type="button" className="edit-btn" onClick={() => edit(project)}><Pencil size={16} />Modifier</button><button type="button" className="delete-btn" onClick={() => remove(project.id)}><Trash2 size={16} />Supprimer</button></div>}
              </article>
            ))}
          </div>
        ) : <div className="projects-empty"><FolderKanban size={42} /><h3>{projects.length === 0 ? "Aucun projet pour le moment" : "Aucun résultat trouvé"}</h3><p>{projects.length === 0 ? "Les projets chargés depuis la base apparaîtront ici." : "Essayez avec un autre nom de projet."}</p></div>}
      </section>
    </div>
  );
}
