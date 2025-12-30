const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function handleRes(res: Response) {
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(txt || res.statusText);
  }
  return res.json();
}

export async function registerUser(user: any) {
  return handleRes(await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(user),
  }));
}

export async function getUser(address: string) {
  return handleRes(await fetch(`${API_BASE}/users/${encodeURIComponent(address)}`));
}

export async function createConversation(conversation: any) {
  return handleRes(await fetch(`${API_BASE}/conversations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(conversation),
  }));
}

export async function getConversations(address: string) {
  return handleRes(await fetch(`${API_BASE}/conversations/${encodeURIComponent(address)}`));
}

export async function getMessagesForConversation(conversationId: string) {
  return handleRes(await fetch(`${API_BASE}/messages/${encodeURIComponent(conversationId)}`));
}

export async function uploadFile(fileData: any) {
  // If caller provided a FormData (multipart), let fetch set headers
  if (fileData instanceof FormData) {
    return handleRes(await fetch(`${API_BASE}/files`, {
      method: 'POST',
      body: fileData,
    }));
  }

  // Fallback: send JSON (legacy)
  return handleRes(await fetch(`${API_BASE}/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fileData),
  }));
}

export async function getFile(cid: string) {
  return handleRes(await fetch(`${API_BASE}/files/${encodeURIComponent(cid)}`));
}

export async function updateUserProfile(address: string, profile: { displayName?: string; avatarDataUrl?: string }) {
  return handleRes(await fetch(`${API_BASE}/users/${encodeURIComponent(address)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  }));
}
