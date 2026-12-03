const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { query, transaction } = require('../db');
const { HttpError } = require('../middleware/errors');

const dummyHash = '$2a$10$avXV.2tXF3u2ecIzE7Qca.9MiGGZbBxWv3VrQSGCstMqGJLM0TrDu';

function checkPasswordBytes(password) {
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new HttpError(400, 'Le mot de passe ne peut pas dépasser 72 octets en UTF-8 (limite bcrypt).');
  }
}

async function issueToken(user) {
  const id = randomUUID();
  const token = jwt.sign({}, process.env.JWT_SECRET, {
    algorithm: 'HS256', subject: user.id, jwtid: id,
    expiresIn: process.env.JWT_EXPIRES_IN || '8h'
  });
  const { exp } = jwt.decode(token);
  await transaction(async (client) => {
    await client.query('DELETE FROM auth_sessions WHERE expires_at <= now()');
    await client.query('INSERT INTO auth_sessions (id, user_id, expires_at) VALUES ($1, $2, $3)', [id, user.id, new Date(exp * 1000)]);
  });
  return token;
}

async function register(req, res) {
  if (process.env.ALLOW_PUBLIC_REGISTRATION !== 'true') {
    throw new HttpError(403, 'L’inscription publique est désactivée. Contactez un administrateur.');
  }
  checkPasswordBytes(req.body.password);
  const rounds = Math.min(14, Math.max(10, Number(process.env.BCRYPT_ROUNDS) || 12));
  const passwordHash = await bcrypt.hash(req.body.password, rounds);
  let result;
  try {
    result = await transaction((client) => client.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, 'employee')
       RETURNING id, email, full_name, role, is_active, created_at, updated_at`,
      [req.body.email.toLowerCase(), passwordHash, req.body.full_name]
    ));
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'Un compte utilise déjà cette adresse e-mail.');
    throw error;
  }
  const user = result.rows[0];
  res.status(201).json({ user, token: await issueToken(user) });
}

async function login(req, res) {
  if (Buffer.byteLength(req.body.password, 'utf8') > 72) {
    throw new HttpError(401, 'Adresse e-mail ou mot de passe incorrect.');
  }
  const result = await query('SELECT * FROM users WHERE email = $1', [req.body.email.toLowerCase()]);
  const user = result.rows[0];
  const valid = await bcrypt.compare(req.body.password, user?.password_hash || dummyHash);
  if (!user || !user.is_active || !valid) throw new HttpError(401, 'Adresse e-mail ou mot de passe incorrect.');
  const publicUser = { id: user.id, email: user.email, full_name: user.full_name, role: user.role };
  res.json({ user: publicUser, token: await issueToken(publicUser) });
}

async function logout(req, res) {
  await query('DELETE FROM auth_sessions WHERE id = $1', [req.tokenId]);
  res.status(204).end();
}

function me(req, res) { res.json({ user: req.user }); }

module.exports = { register, login, logout, me };
