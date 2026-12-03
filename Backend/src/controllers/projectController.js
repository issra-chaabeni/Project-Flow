const { query, transaction } = require('../db');
const { HttpError } = require('../middleware/errors');

const projectStatuses = ['not_started', 'in_progress', 'completed', 'on_hold'];
const projectColumns = `p.*, u.full_name AS manager_name,
  (SELECT count(*)::int FROM tasks t WHERE t.project_id = p.id) AS task_count,
  (SELECT count(*)::int FROM tasks t WHERE t.project_id = p.id AND t.status = 'completed') AS completed_task_count`;

function canManage(user, project) {
  return user.role === 'admin' || (user.role === 'project_manager' && project.manager_id === user.id);
}

async function getVisibleProject(user, id) {
  const result = await query(
    `SELECT ${projectColumns} FROM projects p LEFT JOIN users u ON u.id = p.manager_id WHERE p.id = $1`, [id]
  );
  const project = result.rows[0];
  if (!project) throw new HttpError(404, 'Projet introuvable.');
  if (user.role === 'employee') {
    const member = await query('SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2', [id, user.id]);
    if (!member.rowCount) throw new HttpError(404, 'Projet introuvable.');
  } else if (!canManage(user, project)) {
    throw new HttpError(404, 'Projet introuvable.');
  }
  return project;
}

async function list(req, res) {
  const user = req.user;
  if (user.role === 'employee' && req.query.manager_id) throw new HttpError(403, 'Permission insuffisante.');
  if (user.role === 'project_manager' && req.query.manager_id) throw new HttpError(403, 'Permission insuffisante.');
  const values = [];
  const where = [];
  if (user.role === 'project_manager') {
    values.push(user.id);
    where.push(`p.manager_id = $${values.length}`);
  }
  if (user.role === 'employee') {
    values.push(user.id);
    where.push(`EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = $${values.length})`);
  }
  const add = (expression, value) => {
    if (value === undefined || value === '') return;
    values.push(value);
    where.push(`${expression} $${values.length}`);
  };
  add('p.status =', req.query.status);
  if (user.role === 'admin') add('p.manager_id =', req.query.manager_id);
  add('p.start_date >=', req.query.start_from);
  add('p.start_date <=', req.query.start_to);
  if (req.query.search) {
    values.push(req.query.search);
    where.push(`to_tsvector('simple', p.name) @@ plainto_tsquery('simple', $${values.length})`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const result = await query(
    `SELECT ${projectColumns} FROM projects p LEFT JOIN users u ON u.id = p.manager_id
     ${clause} ORDER BY p.created_at DESC`, values
  );
  res.json({ projects: result.rows });
}

async function get(req, res) { res.json({ project: await getVisibleProject(req.user, req.params.id) }); }

async function create(req, res) {
  if (!['admin', 'project_manager'].includes(req.user.role)) throw new HttpError(403, 'Permission insuffisante.');
  if (req.user.role === 'project_manager' && req.body.manager_id && req.body.manager_id !== req.user.id) {
    throw new HttpError(403, 'Un chef de projet ne peut créer que ses propres projets.');
  }
  try {
    const result = await query(
      `INSERT INTO projects (name, description, start_date, end_date, status, manager_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [req.body.name, req.body.description ?? null, req.body.start_date ?? null, req.body.end_date ?? null,
        req.body.status ?? 'not_started', req.user.role === 'project_manager' ? req.user.id : (req.body.manager_id ?? null), req.user.id]
    );
    res.status(201).json({ project: result.rows[0] });
  } catch (error) {
    if (error.code === '23514') throw new HttpError(400, 'Le responsable doit être un chef de projet actif et la date de fin doit suivre la date de début.');
    if (error.code === '23503') throw new HttpError(400, 'Le responsable indiqué est introuvable.');
    throw error;
  }
}

async function update(req, res) {
  const project = await getVisibleProject(req.user, req.params.id);
  if (!canManage(req.user, project)) throw new HttpError(403, 'Permission insuffisante.');
  if (req.user.role !== 'admin' && req.body.manager_id !== undefined) throw new HttpError(403, 'Seul un administrateur peut réaffecter un projet.');
  const allowed = ['name', 'description', 'start_date', 'end_date', 'status', 'manager_id'];
  const keys = Object.keys(req.body).filter((key) => allowed.includes(key));
  const values = keys.map((key) => req.body[key]);
  values.push(req.params.id);
  const assignments = keys.map((key, index) => `${key} = $${index + 1}`).join(', ');
  try {
    const result = await query(`UPDATE projects SET ${assignments} WHERE id = $${values.length} RETURNING *`, values);
    res.json({ project: result.rows[0] });
  } catch (error) {
    if (error.code === '23514') throw new HttpError(400, 'Les dates du projet sont invalides ou rendraient une échéance de tâche incohérente.');
    if (error.code === '23503') throw new HttpError(400, 'Le responsable indiqué est introuvable.');
    throw error;
  }
}

async function remove(req, res) {
  const project = await getVisibleProject(req.user, req.params.id);
  if (!canManage(req.user, project)) throw new HttpError(403, 'Permission insuffisante.');
  const result = await transaction(async (client) => {
    const locked = await client.query('SELECT id FROM projects WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!locked.rowCount) return { missing: true };
    const tasks = await client.query('SELECT count(*)::int AS count FROM tasks WHERE project_id = $1', [req.params.id]);
    if (tasks.rows[0].count > 0) return { hasTasks: true };
    await client.query('DELETE FROM projects WHERE id = $1', [req.params.id]);
    return { deleted: true };
  });
  if (result.hasTasks) throw new HttpError(409, 'Ce projet contient encore des tâches. Traitez-les avant de le supprimer.');
  if (result.missing) throw new HttpError(404, 'Projet introuvable.');
  res.status(204).end();
}

async function members(req, res) {
  await getVisibleProject(req.user, req.params.id);
  const result = await query(
    `SELECT u.id, u.email, u.full_name, u.role, u.is_active, pm.created_at AS added_at
     FROM project_members pm JOIN users u ON u.id = pm.user_id
     WHERE pm.project_id = $1 ORDER BY u.full_name`, [req.params.id]
  );
  res.json({ members: result.rows });
}

async function addMember(req, res) {
  const project = await getVisibleProject(req.user, req.params.id);
  if (!canManage(req.user, project)) throw new HttpError(403, 'Permission insuffisante.');
  const person = await query('SELECT role, is_active FROM users WHERE id = $1', [req.body.user_id]);
  if (!person.rowCount || !person.rows[0].is_active || person.rows[0].role !== 'employee') {
    throw new HttpError(400, 'Un membre doit être un employé actif existant.');
  }
  try {
    const result = await query(
      `INSERT INTO project_members (project_id, user_id, added_by) VALUES ($1, $2, $3)
       RETURNING project_id, user_id, created_at`, [req.params.id, req.body.user_id, req.user.id]
    );
    res.status(201).json({ member: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'Cet employé est déjà membre du projet.');
    throw error;
  }
}

async function removeMember(req, res) {
  const project = await getVisibleProject(req.user, req.params.id);
  if (!canManage(req.user, project)) throw new HttpError(403, 'Permission insuffisante.');
  const assigned = await query(
    'SELECT count(*)::int AS count FROM tasks WHERE project_id = $1 AND assigned_to = $2',
    [req.params.id, req.params.userId]
  );
  if (assigned.rows[0].count) throw new HttpError(409, 'Réaffectez ou désaffectez les tâches de cet employé avant de le retirer du projet.');
  const result = await query('DELETE FROM project_members WHERE project_id = $1 AND user_id = $2', [req.params.id, req.params.userId]);
  if (!result.rowCount) throw new HttpError(404, 'Membre de projet introuvable.');
  res.status(204).end();
}

module.exports = { list, get, create, update, remove, members, addMember, removeMember };
