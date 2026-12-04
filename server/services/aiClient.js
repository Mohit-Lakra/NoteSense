module.exports = async function call(path, payload) {
  const response = await fetch(process.env.AI_SERVICE_URL + '/internal/' + path, {
    method: 'POST', signal: AbortSignal.timeout(240000),
    headers: {'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_API_KEY},
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(response.status === 422 && typeof body.detail === 'string' ? body.detail : 'Study service could not complete this step.');
  }
  return response.json();
};
