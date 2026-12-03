const { query } = require('../db');
const { HttpError } = require('../middleware/errors');

async function getVisibleTask(user, id) {
  const result = await query(
    `SELECT t.*, p.name AS project_name, p.manager_id, u.full_name AS assignee_name,
       u.is_active AS assignee_is_active,
       (t.due_date < CURRENT_DATE AND t.status <> 'completed') AS is_overdue
     FROM tasks t JOIN projects p ON p.id = t.project_id
     LEFT JOIN users u ON u.id = t.assigned_to WHERE t.id = $1`, [id]
  );
  const task = result.rows[0];
  if (!task) throw new HttpError(404, 'Tâche introuvable.');
  const visible = user.role === 'admin'
    || (user.role === 'project_manager' && task.manager_id === user.id)
    || (user.role === 'employee' && task.assigned_to === user.id);
  if (!visible) throw new HttpError(404, 'Tâche introuvable.');
  return task;
}

async function list(req, res) {
  const user = req.user;
  if (user.role === 'employee' && req.query.assigned_to && req.query.assigned_to !== user.id) {
    throw new HttpError(403, 'Un employé ne peut consulter que ses propres tâches.');
  }
  const values = [];
  const where = [];
  if (user.role === 'project_manager') {
    values.push(user.id);
    where.push(`EXISTS (SELECT 1 FROM projects p0 WHERE p0.id = t.project_id AND p0.manager_id = $${values.length})`);
  }
  if (user.role === 'employee') {
    values.push(user.id);
    where.push(`t.assigned_to = $${values.length}`);
  }
  const add = (expression, value) => {
    if (value === undefined || value === '') return;
    values.push(value);
    where.push(`${expression} $${values.length}`);
  };
  add('t.project_id =', req.query.project_id);
  if (user.role !== 'employee') add('t.assigned_to =', req.query.assigned_to);
  add('t.status =', req.query.status);
  add('t.priority =', req.query.priority);
  add('t.due_date >=', req.query.due_from);
  add('t.due_date <=', req.query.due_to);
  if (req.query.search) {
    values.push(req.query.search);
    where.push(`to_tsvector('simple', t.title) @@ plainto_tsquery('simple', $${values.length})`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const result = await query(
    `SELECT t.*, p.name AS project_name, u.full_name AS assignee_name,
       u.is_active AS assignee_is_active,
       (t.due_date < CURRENT_DATE AND t.status <> 'completed') AS is_overdue
     FROM tasks t JOIN projects p ON p.id = t.project_id LEFT JOIN users u ON u.id = t.assigned_to
     ${clause} ORDER BY t.due_date NULLS LAST, t.created_at DESC`, values
  );
  res.json({ tasks: result.rows });
}

async function get(req, res) { res.json({ task: await getVisibleTask(req.user, req.params.id) }); }

async function verifyAssignee(projectId, userId) {
  if (userId == null) return;
  const person = await query('SELECT role, is_active FROM users WHERE id = $1', [userId]);
  if (!person.rowCount || !person.rows[0].is_active || person.rows[0].role !== 'employee') {
    throw new HttpError(409, 'L’affectation exige un employé actif.');
  }
  const member = await query('SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2', [projectId, userId]);
  if (!member.rowCount) throw new HttpError(409, 'L’employé affecté doit être membre du projet concerné.');
}

async function create(req, res) {
  if (!['admin', 'project_manager'].includes(req.user.role)) throw new HttpError(403, 'Permission insuffisante.');
  const projectResult = await query('SELECT * FROM projects WHERE id = $1', [req.body.project_id]);
  const project = projectResult.rows[0];
  if (!project) throw new HttpError(404, 'Projet introuvable.');
  if (req.user.role === 'project_manager' && project.manager_id !== req.user.id) throw new HttpError(404, 'Projet introuvable.');
  if (project.status === 'completed') throw new HttpError(409, 'Un projet terminé ne peut plus recevoir de tâches. Réouvrez-le avant de continuer.');
  await verifyAssignee(req.body.project_id, req.body.assigned_to);
  try {
    const result = await query(
      `INSERT INTO tasks (title, description, project_id, assigned_to, created_by, priority, status, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [req.body.title, req.body.description ?? null, req.body.project_id, req.body.assigned_to ?? null,
        req.user.id, req.body.priority ?? 'medium', req.body.status ?? 'not_started', req.body.due_date ?? null]
    );
    res.status(201).json({ task: result.rows[0] });
  } catch (error) {
    if (error.code === '23503') throw new HttpError(409, 'L’employé affecté doit être membre du projet concerné.');
    if (error.code === '23514' && error.message.includes('assignee')) throw new HttpError(409, 'L’affectation exige un employé actif membre du projet.');
    if (error.code === '23514') throw new HttpError(400, 'La date limite doit se trouver dans les dates du projet.');
    throw error;
  }
}

async function update(req, res) {
  const task = await getVisibleTask(req.user, req.params.id);
  if (!['admin', 'project_manager'].includes(req.user.role)) throw new HttpError(403, 'Seul un responsable autorisé peut modifier les données de la tâche.');
  if (req.user.role === 'project_manager' && task.manager_id !== req.user.id) throw new HttpError(403, 'Permission insuffisante.');
  if (req.body.assigned_to !== undefined) await verifyAssignee(task.project_id, req.body.assigned_to);
  const allowed = ['title', 'description', 'assigned_to', 'priority', 'status', 'due_date'];
  const keys = Object.keys(req.body).filter((key) => allowed.includes(key));
  const values = keys.map((key) => req.body[key]);
  values.push(req.params.id);
  const assignments = keys.map((key, index) => `${key} = $${index + 1}`).join(', ');
  try {
    const result = await query(`UPDATE tasks SET ${assignments} WHERE id = $${values.length} RETURNING *`, values);
    res.json({ task: result.rows[0] });
  } catch (error) {
    if (error.code === '23503') throw new HttpError(409, 'Réaffectez ou désaffectez les tâches avant de retirer un membre du projet.');
    if (error.code === '23514' && error.message.includes('assignee')) throw new HttpError(409, 'L’affectation exige un employé actif membre du projet.');
    if (error.code === '23514' && error.message.includes('in-progress')) throw new HttpError(409, 'Une tâche en cours doit rester affectée à un employé actif.');
    if (error.code === '23514') throw new HttpError(400, 'La date limite doit se trouver dans les dates du projet.');
    throw error;
  }
}

async function updateStatus(req, res) {
  const task = await getVisibleTask(req.user, req.params.id);
  if (req.user.role === 'employee' && task.assigned_to !== req.user.id) throw new HttpError(403, 'Vous ne pouvez modifier que le statut de vos tâches.');
  try {
    const result = await query('UPDATE tasks SET status = $1 WHERE id = $2 RETURNING *', [req.body.status, req.params.id]);
    res.json({ task: result.rows[0] });
  } catch (error) {
    if (error.code === '23514' && error.message.includes('in-progress')) throw new HttpError(409, 'Une tâche en cours doit rester affectée à un employé actif.');
    if (error.code === '23514') throw new HttpError(400, 'Statut de tâche invalide.');
    throw error;
  }
}

async function remove(req, res) {
  const task = await getVisibleTask(req.user, req.params.id);
  if (!['admin', 'project_manager'].includes(req.user.role)) throw new HttpError(403, 'Permission insuffisante.');
  if (req.user.role === 'project_manager' && task.manager_id !== req.user.id) throw new HttpError(403, 'Permission insuffisante.');
  await query('DELETE FROM tasks WHERE id = $1', [req.params.id]);
  res.status(204).end();
}

module.exports = { list, get, create, update, updateStatus, remove };
