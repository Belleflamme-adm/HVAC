// Session côté navigateur, contrat de Mike : { token, user }.
// Le jeton reste EN MÉMOIRE seulement : le cookie HttpOnly bf_session fait foi.
// Rien d'identifiant n'est écrit dans localStorage ni sessionStorage (CLAUDE.md §3).

let courant = null;

// Rester connecté (ADR-099) : le jeton d'accès vit une heure, le cookie de refresh 30 jours (renouvelé à chaque usage).
// Si un appel répond 401 parce que le jeton a expiré pendant que la page était ouverte, on renouvelle la session
// une fois (session-me lit le cookie de refresh) et on refait l'appel, sans renvoyer à la page de connexion.
async function envoyer(fn, options) {
  return fetch(`/.netlify/functions/${fn}${options.query || ''}`, {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers: options.body ? { 'Content-Type': 'application/json' } : {},
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
}

async function appel(fn, options = {}) {
  let r = await envoyer(fn, options);
  if (r.status === 401 && !fn.startsWith('session-')) {
    const renouvelee = await envoyer('session-me', {}).catch(() => null);
    if (renouvelee?.ok) r = await envoyer(fn, options);
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data?.error?.message || `Erreur ${r.status}`), { status: r.status, code: data?.error?.code });
  return data;
}

export async function login(email, password) {
  courant = await appel('session-login', { method: 'POST', body: { email, password } });
  return courant.user;
}

// Connexion par code reçu par courriel (ADR-095)
export async function demanderCode(email) {
  await appel('session-code', { method: 'POST', body: { email } });
}

export async function connecterCode(email, code) {
  courant = await appel('session-code', { method: 'POST', body: { email, code } });
  return courant.user;
}

export async function me() {
  try {
    courant = await appel('session-me');
    return courant.user;
  } catch (e) {
    if (e.status === 401) { courant = null; return null; }
    throw e;
  }
}

export async function impersonate(employeId) {
  courant = await appel('session-me', { query: `?impersonate=${encodeURIComponent(employeId)}` });
  return courant.user;
}

export async function logout() {
  try { await appel('session-logout', { method: 'POST' }); } finally { courant = null; }
}

export const user = () => courant?.user ?? null;

// Garde de page : redirige vers /login (pretty URL) si personne n'est connecté.
export async function exigerSession() {
  const u = await me();
  if (!u) {
    location.replace(`/login?retour=${encodeURIComponent(location.pathname)}`);
    return null;
  }
  return u;
}

export { appel };
