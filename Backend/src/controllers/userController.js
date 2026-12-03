const bcrypt = require('bcryptjs');
const { query, transaction } = require('../db');
const { HttpError } = require('../middleware/errors');

const roles = ['admin', 'project_manager', 'employee'];
const publicColumns = 'id, email, full_name, role, is_active, created_at, updated_at';

function checkPasswordBytes(password) {
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new HttpError(400, 'Le mot de passe ne peut pas dépasser 72 octets en UTF-8 (limite bcrypt).');
  }
}

async function list(req, res) {
  if (!['admin', 'project_manager'].includes(req.user.role)) throw new HttpError(403, 'Permission insuffisante.');
  if (req.query.role && req.user.role !== 'admin') throw new HttpError(403, 'Permission insuffisante.');
  const values = [];
  let where = 'WHERE is_active = true';
  if (req.user.role === 'project_manager') where += " AND role = 'employee'";
  else if (req.query.role) { values.push(req.query.role); where += ` AND role = $${values.length}`; }
  const result = await query(`SELECT ${publicColumns} FROM users ${where} ORDER BY full_name`, values);
  res.json({ users: result.rows });
}

async function get(req, res) {
  if (req.user.role !== 'admin' && req.user.id !== req.params.id) throw new HttpError(404, 'Utilisateur introuvable.');
  const result = await query(`SELECT ${publicColumns} FROM users WHERE id = $1`, [req.params.id]);
  if (!result.rowCount) throw new HttpError(404, 'Utilisateur introuvable.');
  res.json({ user: result.rows[0] });
}

async function create(req, res) {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Permission insuffisante.');
  checkPasswordBytes(req.body.password);
  const rounds = Math.min(14, Math.max(10, Number(process.env.BCRYPT_ROUNDS) || 12));
  const passwordHash = await bcrypt.hash(req.body.password, rounds);
  try {
    const result = await query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4) RETURNING ${publicColumns}`,
      [req.body.email.toLowerCase(), passwordHash, req.body.full_name, req.body.role || 'employee']
    );
    res.status(201).json({ user: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'Un compte utilise déjà cette adresse e-mail.');
    throw error;
  }
}

async function update(req, res) {
  const isAdmin = req.user.role === 'admin';
  const isSelf = req.user.id === req.params.id;
  if (!isAdmin && !isSelf) throw new HttpError(403, 'Permission insuffisante.');
  if (req.body.role !== undefined && (!isAdmin || isSelf)) {
    throw new HttpError(403, 'Un utilisateur ne peut pas modifier son propre rôle.');
  }
  const current = await query(`SELECT ${publicColumns} FROM users WHERE id = $1`, [req.params.id]);
  if (!current.rowCount) throw new HttpError(404, 'Utilisateur introuvable.');
  const changes = {};
  if (req.body.full_name !== undefined) changes.full_name = req.body.full_name;
  if (req.body.email !== undefined) changes.email = req.body.email.toLowerCase();
  if (req.body.role !== undefined) {
    if (!roles.includes(req.body.role)) throw new HttpError(400, 'Rôle invalide.');
    changes.role = req.body.role;
  }
  if (req.body.password !== undefined) {
    checkPasswordBytes(req.body.password);
    const rounds = Math.min(14, Math.max(10, Number(process.env.BCRYPT_ROUNDS) || 12));
    changes.password_hash = await bcrypt.hash(req.body.password, rounds);
  }
  const keys = Object.keys(changes);
  const values = keys.map((key) => changes[key]);
  values.push(req.params.id);
  let result;
  try {
    result = await transaction(async (client) => {
      const assignments = keys.map((key, index) => `${key} = $${index + 1}`).join(', ');
      const updated = await client.query(
        `UPDATE users SET ${assignments} WHERE id = $${values.length} RETURNING ${publicColumns}`, values
      );
      if (changes.role || changes.password_hash) await client.query('DELETE FROM auth_sessions WHERE user_id = $1', [req.params.id]);
      return updated;
    });
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'Un compte utilise déjà cette adresse e-mail.');
    if (error.code === '23514') throw new HttpError(409, 'Réaffectez les projets ou retirez les membres avant de changer ce rôle.');
    throw error;
  }
  res.json({ user: result.rows[0] });
}

async function remove(req, res) {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Permission insuffisante.');
  const existing = await query(`SELECT ${publicColumns} FROM users WHERE id = $1`, [req.params.id]);
  if (!existing.rowCount) throw new HttpError(404, 'Utilisateur introuvable.');
  if (existing.rows[0].role === 'admin' && existing.rows[0].is_active) {
    const count = await query("SELECT count(*)::int AS count FROM users WHERE role = 'admin' AND is_active = true");
    if (count.rows[0].count <= 1) throw new HttpError(409, 'Un administrateur actif doit toujours être conservé.');
  }
  try {
    await transaction(async (client) => {
      await client.query('UPDATE users SET is_active = false WHERE id = $1', [req.params.id]);
      await client.query('DELETE FROM auth_sessions WHERE user_id = $1', [req.params.id]);
    });
  } catch (error) {
    if (error.code === '23514' && error.message.includes('projects')) throw new HttpError(409, 'Réaffectez les projets de ce chef avant de désactiver son compte.');
    if (error.code === '23514' && error.message.includes('administrator')) throw new HttpError(409, 'Un administrateur actif doit toujours être conservé.');
    if (error.code === '23514') throw new HttpError(409, 'Réaffectez ou terminez les tâches en cours avant de désactiver ce compte.');
    throw error;
  }
  res.status(204).end();
}

module.exports = { list, get, create, update, remove };
