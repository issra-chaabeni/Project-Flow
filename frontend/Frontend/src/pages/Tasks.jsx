import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { priorityLabels, taskStatusLabels } from "../lib/labels";
import {
  Plus, Pencil, Trash2, ClipboardList, Clock, CheckCircle, AlertCircle,
  CalendarDays, Search, X,
} from "lucide-react";

const initialForm = {
  title: "",
  description: "",
  project_id: "",
  assigned_to: "",
  priority: "medium",
  status: "not_started",
  due_date: "",
};

export default function Tasks({ tasks = [], setTasks, projects = [], canManage }) {
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [memberData, setMemberData] = useState({ projectId: null, values: [] });
  const [memberLoadError, setMemberLoadError] = useState({ projectId: null, message: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const members = memberData.projectId === form.project_id ? memberData.values : [];
  const visibleMemberError = memberLoadError.projectId === form.project_id ? memberLoadError.message : "";

  useEffect(() => {
    let active = true;
    if (!canManage || !form.project_id) return undefined;
    api(`/projects/${form.project_id}/members`)
      .then((result) => { if (active) setMemberData({ projectId: form.project_id, values: result.members }); })
      .catch((requestError) => { if (active) setMemberLoadError({ projectId: form.project_id, message: requestError.message }); });
    return () => { active = false; };
  }, [canManage, form.project_id]);

  async function refreshTasks() {
    setTasks((await api("/tasks")).tasks);
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.title.trim()) return;
    if (!editingId && !form.project_id) {
      setError("Choisissez le projet auquel rattacher cette tâche.");
      return;
    }
    setError("");
    setSaving(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      assigned_to: form.assigned_to || null,
      priority: form.priority,
      status: form.status,
      due_date: form.due_date || null,
    };
    if (!editingId) payload.project_id = form.project_id;
    try {
      if (editingId) await api(`/tasks/${editingId}`, { method: "PUT", body: payload });
      else await api("/tasks", { method: "POST", body: payload });
      await refreshTasks();
      setForm(initialForm);
      setEditingId(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function edit(task) {
    setForm({
      title: task.title || "",
      description: task.description || "",
      project_id: task.project_id,
      assigned_to: task.assigned_to || "",
      priority: task.priority || "medium",
      status: task.status || "not_started",
      due_date: task.due_date || "",
    });
    setEditingId(task.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(id) {
    if (!window.confirm("Voulez-vous vraiment supprimer cette tâche ?")) return;
    setError("");
    try {
      await api(`/tasks/${id}`, { method: "DELETE" });
      setTasks((current) => current.filter((task) => task.id !== id));
      if (editingId === id) cancelEdit();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function updateStatus(task, status) {
    setError("");
    try {
      await api(`/tasks/${task.id}/status`, { method: "PATCH", body: { status } });
      await refreshTasks();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(initialForm);
  }

  const todoCount = tasks.filter((task) => task.status === "not_started").length;
  const progressCount = tasks.filter((task) => task.status === "in_progress").length;
  const completedCount = tasks.filter((task) => task.status === "completed").length;
  const filteredTasks = tasks.filter((task) => {
    const matchesSearch = `${task.title} ${task.description || ""} ${task.project_name || ""} ${task.assignee_name || ""}`.toLowerCase().includes(search.toLowerCase());
    return matchesSearch && (filterStatus === "all" || task.status === filterStatus);
  });

  return (
    <div className="page-content tasks-page">
      <div className="page-heading"><div><h1>Gestion des tâches</h1><p>Planifiez, attribuez et suivez vos tâches.</p></div><div className="tasks-heading-icon"><ClipboardList size={25} /></div></div>
      <div className="task-stats-grid">
        <div className="task-stat-card"><div className="task-stat-icon task-purple"><ClipboardList size={22} /></div><div><p>Total des tâches</p><h2>{tasks.length}</h2></div></div>
        <div className="task-stat-card"><div className="task-stat-icon task-orange"><Clock size={22} /></div><div><p>À faire</p><h2>{todoCount}</h2></div></div>
        <div className="task-stat-card"><div className="task-stat-icon task-blue"><AlertCircle size={22} /></div><div><p>En cours</p><h2>{progressCount}</h2></div></div>
        <div className="task-stat-card"><div className="task-stat-icon task-green"><CheckCircle size={22} /></div><div><p>Terminées</p><h2>{completedCount}</h2></div></div>
      </div>

      {canManage && (
        <form className="content-card task-form" onSubmit={submit}>
          <div className="task-form-heading"><div><h2>{editingId ? "Modifier la tâche" : "Nouvelle tâche"}</h2><p>Chaque tâche est liée à un projet et, si besoin, à un membre de son équipe.</p></div>{editingId && <button type="button" className="cancel-icon-btn" onClick={cancelEdit} aria-label="Annuler"><X size={19} /></button>}</div>
          {(error || visibleMemberError) && <p className="form-error" role="alert">{error || visibleMemberError}</p>}
          <div className="task-form-grid">
            <div className="form-field"><label>Titre de la tâche *</label><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength="200" required /></div>
            <div className="form-field"><label>Projet associé *</label><select value={form.project_id} onChange={(event) => setForm({ ...form, project_id: event.target.value, assigned_to: "" })} required disabled={Boolean(editingId)}><option value="">Choisir un projet</option>{projects.map((project) => <option key={project.id} value={project.id} disabled={project.status === "completed"}>{project.name}</option>)}</select></div>
            <div className="form-field full-field"><label>Description</label><textarea rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength="10000" /></div>
            <div className="form-field"><label>Responsable</label><select value={form.assigned_to} onChange={(event) => setForm({ ...form, assigned_to: event.target.value })}><option value="">Non attribué</option>{members.map((member) => <option key={member.id} value={member.id}>{member.full_name}</option>)}</select></div>
            <div className="form-field"><label>Priorité</label><select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>{Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="form-field"><label>Statut</label><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{Object.entries(taskStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="form-field"><label>Date limite</label><input type="date" value={form.due_date} onChange={(event) => setForm({ ...form, due_date: event.target.value })} /></div>
          </div>
          <div className="task-form-actions"><button className="primary-btn" type="submit" disabled={saving}><Plus size={18} />{saving ? "Enregistrement…" : editingId ? "Enregistrer les modifications" : "Ajouter la tâche"}</button>{editingId && <button type="button" className="secondary-btn" onClick={cancelEdit}>Annuler</button>}</div>
        </form>
      )}

      {!canManage && error && <p className="form-error" role="alert">{error}</p>}
      <section className="content-card task-list-section">
        <div className="task-list-heading"><div><h2>Mes tâches</h2><p>{filteredTasks.length} tâche(s) affichée(s)</p></div><div className="task-search"><Search size={17} /><input type="search" placeholder="Rechercher une tâche…" value={search} onChange={(event) => setSearch(event.target.value)} /></div></div>
        <div className="task-filters">{[{ value: "all", label: "Toutes" }, ...Object.entries(taskStatusLabels).map(([value, label]) => ({ value, label }))].map((status) => <button type="button" key={status.value} className={`task-filter-btn ${filterStatus === status.value ? "selected" : ""}`} onClick={() => setFilterStatus(status.value)}>{status.label}</button>)}</div>
        {filteredTasks.length ? (
          <div className="tasks-grid">
            {filteredTasks.map((task) => (
              <article className="task-card" key={task.id}>
                <div className="task-card-top"><div className="task-card-icon"><ClipboardList size={21} /></div><span className={`task-status ${task.status === "completed" ? "task-status-done" : task.status === "in_progress" ? "task-status-progress" : "task-status-todo"}`}>{taskStatusLabels[task.status] || task.status}</span></div>
                <h3>{task.title}</h3>
                <p className="task-description">{task.description || "Aucune description disponible."}</p>
                <div className="task-details"><p><strong>Projet :</strong> {task.project_name || "Non défini"}</p><p><strong>Responsable :</strong> {task.assignee_name || "Non attribué"}</p></div>
                <div className="task-card-bottom"><span className={`task-priority ${task.priority === "high" || task.priority === "urgent" ? "priority-high" : task.priority === "low" ? "priority-low" : "priority-medium"}`}>Priorité : {priorityLabels[task.priority] || task.priority}</span><span className="task-date"><CalendarDays size={14} />{task.due_date || "Sans échéance"}</span></div>
                <div className="task-card-actions">
                  {canManage ? <><button type="button" className="edit-btn" onClick={() => edit(task)}><Pencil size={16} />Modifier</button><button type="button" className="delete-btn" onClick={() => remove(task.id)}><Trash2 size={16} />Supprimer</button></> : <label className="task-status-update">Mettre à jour le statut<select value={task.status} onChange={(event) => updateStatus(task, event.target.value)}>{Object.entries(taskStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
                </div>
              </article>
            ))}
          </div>
        ) : <div className="tasks-empty"><ClipboardList size={42} /><h3>{tasks.length === 0 ? "Aucune tâche enregistrée" : "Aucune tâche trouvée"}</h3><p>{tasks.length === 0 ? "Les tâches liées à vos projets apparaîtront ici." : "Modifiez votre recherche ou votre filtre."}</p></div>}
      </section>
    </div>
  );
}
