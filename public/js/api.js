async function request(path, options) {
  const response = await fetch(`/api${path}`, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}

export function get(path, params = {}) {
  const filled = Object.entries(params).filter(([, value]) => value);
  return request(`${path}?${new URLSearchParams(filled)}`);
}

export const post = (path, body) =>
  request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
