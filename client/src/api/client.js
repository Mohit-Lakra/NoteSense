export const configuredAPI = () => import.meta.env.VITE_API_BASE_URL || localStorage.getItem('notesense_api') || (import.meta.env.DEV ? 'http://localhost:5000/api' : '');
export const needsEndpoint = !import.meta.env.VITE_API_BASE_URL && !import.meta.env.DEV;
export function saveEndpoint(value) {
  const url = new URL(value);
  if(url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('Enter an HTTPS API URL ending in /api.');
  localStorage.setItem('notesense_api', url.href.replace(/\/$/, ''));
}
export async function original(id) {
  if(getAuthToken()==='device')return (await import('../device/workspace')).deviceOriginal(id);
  const res = await fetch(configuredAPI()+'/notes/'+id+'/original', {headers:{Authorization:'Bearer '+getAuthToken()}});
  if(!res.ok) throw new Error('Original file unavailable.');
  return res.blob();
}

export const setAuthToken = (token) => {
  if (token) {
    localStorage.setItem('notesense_token', token);
  } else {
    localStorage.removeItem('notesense_token');
  }
};

export const getAuthToken = () => {
  return localStorage.getItem('notesense_token');
};

export const api = async (endpoint, options = {}) => {
  const token = getAuthToken();
  if(token==='device' && !endpoint.startsWith('/auth/'))return (await import('../device/workspace')).deviceApi(endpoint,options);
  const headers = {
    ...options.headers,
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Only set Content-Type to JSON if it's not FormData
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${configuredAPI()}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    if(response.status===401 && !endpoint.startsWith('/auth/')) {setAuthToken(null);window.dispatchEvent(new Event('session-expired'));}
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
  }

  return response.json();
};

export const auth = {
  login: (email, password) => api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  }),
  signup: (name, email, password) => api('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name, email, password })
  })
};

export const notes = {
  getAll: () => api('/notes'),
  getById: (id) => api(`/notes/${id}`),
  uploadText: (title, text, subject) => api('/notes', {
    method: 'POST',
    body: JSON.stringify({ title, text, subject, sourceType: 'typed' })
  }),
  uploadFile: (title, file, subject, uploadKey) => {
    const formData = new FormData();
    formData.append('title', title);
    formData.append('subject', subject || '');
    formData.append('file', file);
    return api('/notes', {
      method: 'POST',
      headers: uploadKey ? {"Idempotency-Key":uploadKey} : {},
      body: formData
    });
  }
};

export const doubts = {
  ask: (question, topic) => api('/doubts', {
    method: 'POST',
    body: JSON.stringify({ question, topic })
  }),
  getHistory: () => api('/doubts')
};

