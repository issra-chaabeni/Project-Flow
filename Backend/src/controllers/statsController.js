const { query } = require('../db');

function taskScope(user) {
  if (user.role === 'admin') return { from: 'tasks t', where: '', values: [] };
  if (user.role === 'project_manager') {
    return { from: 'tasks t JOIN projects p ON p.id = t.project_id', where: 'WHERE p.manager_id = $1', values: [user.id] };
  }
  return { from: 'tasks t', where: 'WHERE t.assigned_to = $1', values: [user.id] };
}

function projectScope(user) {
  if (user.role === 'admin') return { from: 'projects p', where: '', values: [] };
  if (user.role === 'project_manager') return { from: 'projects p', where: 'WHERE p.manager_id = $1', values: [user.id] };
  return {
    from: 'projects p',
    where: 'WHERE EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = $1)',
    values: [user.id]
  };
}

async function dashboard(req, res) {
  const user = req.user;
  const projects = user.role === 'admin'
    ? 'SELECT id FROM projects'
    : user.role === 'project_manager'
      ? 'SELECT id FROM projects WHERE manager_id = $1'
      : 'SELECT p.id FROM projects p JOIN project_members pm ON pm.project_id = p.id WHERE pm.user_id = $1';
  const tasks = user.role === 'admin'
    ? 'SELECT * FROM tasks'
    : user.role === 'project_manager'
      ? 'SELECT t.* FROM tasks t JOIN projects p ON p.id = t.project_id WHERE p.manager_id = $1'
      : 'SELECT * FROM tasks WHERE assigned_to = $1';
  const values = user.role === 'admin' ? [] : [user.id];
  const totals = await query(
    `WITH project_scope AS (${projects}), task_scope AS (${tasks})
     SELECT
       (SELECT count(*)::int FROM project_scope) AS total_projects,
       (SELECT count(*)::int FROM task_scope) AS total_tasks,
       (SELECT count(*)::int FROM task_scope WHERE status = 'not_started') AS not_started_tasks,
       (SELECT count(*)::int FROM task_scope WHERE status = 'in_progress') AS in_progress_tasks,
       (SELECT count(*)::int FROM task_scope WHERE status = 'completed') AS completed_tasks,
       (SELECT count(*)::int FROM task_scope WHERE due_date < CURRENT_DATE AND status <> 'completed') AS overdue_tasks,
       (SELECT count(*)::int FROM project_scope ps JOIN projects p ON p.id = ps.id WHERE p.status = 'completed') AS completed_projects`, values
  );
  const distribution = await query(
    `SELECT 'status' AS group_type, t.status AS value, count(*)::int AS count
     FROM ${taskScope(user).from} ${taskScope(user).where} GROUP BY t.status
     UNION ALL
     SELECT 'priority', t.priority, count(*)::int
     FROM ${taskScope(user).from} ${taskScope(user).where} GROUP BY t.priority
     ORDER BY group_type, value`, taskScope(user).values
  );
  res.json({ stats: {
    ...totals.rows[0],
    tasks_by_status: distribution.rows.filter((entry) => entry.group_type === 'status'),
    tasks_by_priority: distribution.rows.filter((entry) => entry.group_type === 'priority')
  } });
}

async function tasks(req, res) {
  const scope = taskScope(req.user);
  const result = await query(
    `SELECT 'status' AS group_type, t.status AS value, count(*)::int AS count
     FROM ${scope.from} ${scope.where} GROUP BY t.status
     UNION ALL
     SELECT 'priority', t.priority, count(*)::int
     FROM ${scope.from} ${scope.where} GROUP BY t.priority
     ORDER BY group_type, value`, scope.values
  );
  res.json({ tasks: result.rows });
}

async function projects(req, res) {
  const scope = projectScope(req.user);
  const result = await query(
    `SELECT p.id, p.name, p.status, count(t.id)::int AS total_tasks,
       count(t.id) FILTER (WHERE t.status = 'completed')::int AS completed_tasks,
       CASE WHEN count(t.id) = 0 THEN 0
         ELSE round(100.0 * count(t.id) FILTER (WHERE t.status = 'completed') / count(t.id), 1)
       END AS progress_percent
     FROM ${scope.from} LEFT JOIN tasks t ON t.project_id = p.id ${scope.where}
     GROUP BY p.id ORDER BY p.created_at DESC`, scope.values
  );
  res.json({ projects: result.rows });
}

module.exports = { dashboard, tasks, projects };
