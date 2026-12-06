export async function api(path, { method = 'GET', body } = {}) {
  const tok = localStorage.getItem('token');
  const r = await fetch('/api' + path, {
    method, credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
    body: body && JSON.stringify(body),
  });
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.status), { data: j });
  return j;
}
