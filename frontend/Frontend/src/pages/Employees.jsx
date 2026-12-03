import { useState } from "react";
import { api } from "../lib/api";
import { roleLabels } from "../lib/labels";
import { Plus, Pencil, Trash2, Users, Search, Mail, ShieldCheck, Briefcase, X } from "lucide-react";

const initialForm = { full_name: "", email: "", password: "", role: "employee" };

export default function Employees({ employees = [], setEmployees, currentUser }) {
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const payload = {
      full_name: form.full_name.trim(),
      email: form.email.trim(),
    };
    if (!editingId || editingId !== currentUser.id) payload.role = form.role;
    if (form.password) payload.password = form.password;
    try {
      const result = editingId
        ? await api(`/users/${editingId}`, { method: "PUT", body: payload })
        : await api("/users", { method: "POST", body: payload });
      if (editingId) setEmployees((current) => current.map((person) => person.id === editingId ? result.user : person));
      else setEmployees((current) => [...current, result.user].sort((a, b) => a.full_name.localeCompare(b.full_name)));
      setForm(initialForm);
      setEditingId(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function edit(person) {
    setForm({ full_name: person.full_name, email: person.email, password: "", role: person.role });
    setEditingId(person.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deactivate(person) {
    if (!window.confirm(`Désactiver le compte de ${person.full_name} ?`)) return;
    setError("");
    try {
      await api(`/users/${person.id}`, { method: "DELETE" });
      setEmployees((current) => current.filter((item) => item.id !== person.id));
      if (editingId === person.id) cancelEdit();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(initialForm);
  }

  const administrators = employees.filter((person) => person.role === "admin").length;
  const managers = employees.filter((person) => person.role === "project_manager").length;
  const filteredEmployees = employees.filter((person) =>
    `${person.full_name} ${person.email} ${roleLabels[person.role] || person.role}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="page-content employees-page">
      <div className="page-heading"><div><h1>Gestion des employés</h1><p>Créez des comptes et gérez les rôles de votre équipe.</p></div><div className="employees-heading-icon"><Users size={25} /></div></div>
      <div className="employee-stats">
        <div className="employee-stat-card"><div className="employee-stat-icon employee-purple"><Users size={22} /></div><div><p>Total des comptes actifs</p><h2>{employees.length}</h2></div></div>
        <div className="employee-stat-card"><div className="employee-stat-icon employee-pink"><Briefcase size={22} /></div><div><p>Chefs de projet</p><h2>{managers}</h2></div></div>
        <div className="employee-stat-card"><div className="employee-stat-icon employee-blue"><ShieldCheck size={22} /></div><div><p>Administrateurs</p><h2>{administrators}</h2></div></div>
      </div>

      <form className="content-card employee-form" onSubmit={submit}>
        <div className="employee-form-heading"><div><h2>{editingId ? "Modifier un compte" : "Ajouter un membre"}</h2><p>Les mots de passe sont hachés côté serveur avant l’enregistrement.</p></div>{editingId && <button type="button" className="cancel-icon-btn" onClick={cancelEdit} aria-label="Annuler"><X size={19} /></button>}</div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="employee-form-grid">
          <div className="form-field"><label>Nom complet *</label><input value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} maxLength="120" required /></div>
          <div className="form-field"><label>Adresse e-mail *</label><input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></div>
          <div className="form-field"><label>{editingId ? "Nouveau mot de passe (facultatif)" : "Mot de passe initial *"}</label><input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} minLength="10" maxLength="72" autoComplete="new-password" required={!editingId} /></div>
          <div className="form-field"><label>Rôle</label><select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} disabled={editingId === currentUser.id}><option value="employee">Employé</option><option value="project_manager">Chef de projet</option><option value="admin">Administrateur</option></select>{editingId === currentUser.id && <small>Votre propre rôle ne peut pas être modifié ici.</small>}</div>
        </div>
        <div className="employee-form-actions"><button className="primary-btn" type="submit" disabled={saving}><Plus size={18} />{saving ? "Enregistrement…" : editingId ? "Enregistrer les modifications" : "Créer le compte"}</button>{editingId && <button type="button" className="secondary-btn" onClick={cancelEdit}>Annuler</button>}</div>
      </form>

      <section className="content-card employee-list-section">
        <div className="employee-list-heading"><div><h2>Notre équipe</h2><p>{filteredEmployees.length} membre(s) affiché(s)</p></div><div className="employee-search"><Search size={17} /><input type="search" placeholder="Rechercher un membre…" value={search} onChange={(event) => setSearch(event.target.value)} /></div></div>
        {filteredEmployees.length ? <div className="employees-grid">{filteredEmployees.map((person) => (
          <article className="employee-card" key={person.id}>
            <div className="employee-card-top"><div className="employee-avatar">{person.full_name.trim().charAt(0).toUpperCase()}</div><span className={`employee-role ${person.role === "admin" ? "role-admin" : person.role === "project_manager" ? "role-manager" : "role-employee"}`}>{roleLabels[person.role] || person.role}</span></div>
            <h3>{person.full_name}</h3>
            <div className="employee-email"><Mail size={15} /><span>{person.email}</span></div>
            <div className="employee-card-actions"><button type="button" className="edit-btn" onClick={() => edit(person)}><Pencil size={16} />Modifier</button>{person.id !== currentUser.id && <button type="button" className="delete-btn" onClick={() => deactivate(person)}><Trash2 size={16} />Désactiver</button>}</div>
          </article>
        ))}</div> : <div className="employees-empty"><Users size={42} /><h3>{employees.length ? "Aucun résultat trouvé" : "Aucun compte actif"}</h3><p>{employees.length ? "Essayez avec un autre nom ou une autre adresse e-mail." : "Ajoutez le premier membre de l’équipe."}</p></div>}
      </section>
    </div>
  );
}
