import { auth } from './firebase';

async function getAuthHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({ error: 'Unexpected server response.' }));
  if (!response.ok) {
    throw new Error(payload?.error || `Request failed (${response.status}).`);
  }
  return payload as T;
}

export async function postFormData<T>(url: string, formData: FormData): Promise<T> {
  const headers = await getAuthHeaders();
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: formData,
  });
  const payload = await response.json().catch(() => ({ error: 'Unexpected server response.' }));
  if (!response.ok) {
    throw new Error(payload?.error || `Upload failed (${response.status}).`);
  }
  return payload as T;
}
