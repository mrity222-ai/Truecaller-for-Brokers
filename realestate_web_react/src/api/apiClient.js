const STORAGE_KEYS = {
  TOKEN: 're_auth_token',
  USER_ID: 're_user_id',
  USER_NAME: 're_user_name',
  USER_ROLE: 're_user_role',
  COMPANY_ID: 're_company_id',
  COMPANY_NAME: 're_company_name',
};

export function getAuthSession() {
  const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
  if (!token) return null;
  return {
    token,
    userId: localStorage.getItem(STORAGE_KEYS.USER_ID),
    fullName: localStorage.getItem(STORAGE_KEYS.USER_NAME) || 'User',
    role: localStorage.getItem(STORAGE_KEYS.USER_ROLE) || 'BROKER',
    companyId: localStorage.getItem(STORAGE_KEYS.COMPANY_ID),
    companyName: localStorage.getItem(STORAGE_KEYS.COMPANY_NAME) || '',
  };
}

export function saveAuthSession(data) {
  localStorage.setItem(STORAGE_KEYS.TOKEN, data.token);
  localStorage.setItem(STORAGE_KEYS.USER_ID, data.userId);
  localStorage.setItem(STORAGE_KEYS.USER_NAME, data.fullName);
  localStorage.setItem(STORAGE_KEYS.USER_ROLE, data.role);
  localStorage.setItem(STORAGE_KEYS.COMPANY_ID, data.companyId);
  localStorage.setItem(STORAGE_KEYS.COMPANY_NAME, data.companyName || '');
}

export function clearAuthSession() {
  Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
}

export async function apiRequest(url, options = {}) {
  const session = getAuthSession();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
  };

  const response = await fetch(url, { ...options, headers });

  if (response.status === 401 && !url.startsWith('/api/v1/auth/')) {
    clearAuthSession();
    window.location.href = '/login';
    throw new Error('Session expired. Please sign in again.');
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const fieldErrorValues =
      data?.fieldErrors && typeof data.fieldErrors === 'object'
        ? Object.values(data.fieldErrors).filter(Boolean)
        : [];
    const errMsg =
      fieldErrorValues.length > 0
        ? fieldErrorValues.join(', ')
        : data?.message || data?.error || 'Request failed';
    throw new Error(errMsg);
  }

  return data;
}

export async function uploadPropertyImages(fileList) {
  const files = Array.from(fileList || []);
  const uploadedUrls = [];
  for (const file of files) {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiRequest('/api/v1/broker/inventory/upload-image', {
      method: 'POST',
      body: fd,
    });
    if (res?.url) {
      uploadedUrls.push(res.url);
    }
  }
  return uploadedUrls;
}
