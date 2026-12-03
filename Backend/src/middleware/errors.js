class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  let message = error.message || 'Une erreur interne est survenue.';
  if (error.code === '23505') { status = 409; message = 'Cette valeur existe déjà.'; }
  if (error.code === '23503') { status = 409; message = 'Cette opération est incompatible avec des données liées.'; }
  if (error.code === '23514' || error.code === '22P02' || error.code === '22007') {
    status = 400;
    message = 'Les données ne respectent pas les règles métier.';
  }
  if (status >= 500) {
    console.error(error);
    message = 'Une erreur interne est survenue.';
  }
  const payload = { error: message };
  if (error.details && status < 500) payload.details = error.details;
  res.status(status).json(payload);
}

module.exports = { HttpError, asyncHandler, errorHandler };
