const API_BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");

let accessToken = null;
let unauthorizedHandler = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new Error("Impossible de joindre l’API. Vérifiez que le backend est démarré.");
  }

  if (response.status === 401 && accessToken) {
    setAccessToken(null);
    unauthorizedHandler?.();
  }

  if (response.status === 204) return null;

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    // Keep the HTTP status useful when a proxy returns a non-JSON error page.
  }

  if (!response.ok) {
    const error = new Error(payload.error || `Erreur API (${response.status}).`);
    error.status = response.status;
    error.details = payload.details;
    throw error;
  }

  return payload;
}
