const jwt = require('jsonwebtoken');
const { query } = require('../db');
const { HttpError } = require('./errors');

async function requireAuth(req, res, next) {
  const match = (req.get('authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return next(new HttpError(401, 'Authentification requise.'));
  try {
    const claims = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!claims.sub || !claims.jti) throw new Error('Claims manquants');
    const result = await query(
      `SELECT u.id, u.email, u.full_name, u.role, u.is_active
       FROM auth_sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.user_id = $2 AND s.expires_at > now() AND u.is_active = true`,
      [claims.jti, claims.sub]
    );
    if (!result.rowCount) throw new Error('Session expirée ou révoquée');
    req.user = result.rows[0];
    req.tokenId = claims.jti;
    next();
  } catch {
    next(new HttpError(401, 'Jeton invalide, expiré ou révoqué.'));
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new HttpError(401, 'Authentification requise.'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'Permission insuffisante.'));
    next();
  };
}

module.exports = { requireAuth, requireRole };
