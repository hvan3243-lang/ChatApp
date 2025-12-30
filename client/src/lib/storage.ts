import { openDB, type IDBPDatabase } from 'idb';
import type { Message, Conversation, EncryptedKeyStore, KeyPair } from '@shared/schema';

const DB_NAME = 'chatapp-db';
const DB_VERSION = 1;

interface ChatAppDB {
  messages: Message;
  conversations: Conversation;
  keystore: {
    key: string;
    value: EncryptedKeyStore | KeyPair | string;
  };
  files: {
    cid: string;
    data: string;
    mimeType: string;
    size: string;
  };
  pendingMessages: {
    id: string;
    message: Message;
    timestamp: number;
  };
}

let dbInstance: IDBPDatabase<ChatAppDB> | null = null;

async function getDB(): Promise<IDBPDatabase<ChatAppDB>> {
  if (dbInstance) return dbInstance;

  dbInstance = await openDB<ChatAppDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('messages')) {
        const messageStore = db.createObjectStore('messages', { keyPath: 'id' });
        messageStore.createIndex('conversationId', 'conversationId');
        messageStore.createIndex('timestamp', 'timestamp');
      }

      if (!db.objectStoreNames.contains('conversations')) {
        db.createObjectStore('conversations', { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains('keystore')) {
        db.createObjectStore('keystore', { keyPath: 'key' });
      }

      if (!db.objectStoreNames.contains('files')) {
        db.createObjectStore('files', { keyPath: 'cid' });
      }

      if (!db.objectStoreNames.contains('pendingMessages')) {
        const pendingStore = db.createObjectStore('pendingMessages', { keyPath: 'id' });
        pendingStore.createIndex('timestamp', 'timestamp');
      }
    },
  });

  return dbInstance;
}

// Message storage
export async function saveMessage(message: Message): Promise<void> {
  const db = await getDB();
  await db.put('messages', message);
}

export async function getMessages(conversationId: string): Promise<Message[]> {
  const db = await getDB();
  const tx = db.transaction('messages', 'readonly');
  const index = tx.store.index('conversationId');
  const allMessages = await index.getAll(conversationId);
  
  // Filter out messages marked as deleted for me
  return allMessages.filter(msg => !(msg as any).deletedForMe);
}

export async function getAllMessages(): Promise<Message[]> {
  const db = await getDB();
  return await db.getAll('messages');
}

export async function deleteMessage(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('messages', id);
}

// Conversation storage
export async function saveConversation(conversation: Conversation): Promise<void> {
  const db = await getDB();
  await db.put('conversations', conversation);
}

export async function getConversations(): Promise<Conversation[]> {
  const db = await getDB();
  const conversations = await db.getAll('conversations');
  return conversations.sort((a, b) => {
    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    return bTime - aTime;
  });
}

export async function getConversation(id: string): Promise<Conversation | undefined> {
  const db = await getDB();
  return await db.get('conversations', id);
}

export async function deleteConversation(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('conversations', id);
}

// Keystore storage
export async function saveKeyPair(keyPair: KeyPair): Promise<void> {
  const db = await getDB();
  await db.put('keystore', { key: 'current-keypair', value: keyPair });
}

export async function getKeyPair(): Promise<KeyPair | undefined> {
  const db = await getDB();
  const result = await db.get('keystore', 'current-keypair');
  return result?.value as KeyPair | undefined;
}

export async function saveEncryptedKeyStore(keystore: EncryptedKeyStore): Promise<void> {
  const db = await getDB();
  await db.put('keystore', { key: 'encrypted-keystore', value: keystore });
}

export async function getEncryptedKeyStore(): Promise<EncryptedKeyStore | undefined> {
  const db = await getDB();
  const result = await db.get('keystore', 'encrypted-keystore');
  return result?.value as EncryptedKeyStore | undefined;
}

export async function saveEthereumAddress(address: string): Promise<void> {
  const db = await getDB();
  await db.put('keystore', { key: 'ethereum-address', value: address });
}

export async function getEthereumAddress(): Promise<string | undefined> {
  const db = await getDB();
  const result = await db.get('keystore', 'ethereum-address');
  return result?.value as string | undefined;
}

export async function clearKeyStore(): Promise<void> {
  const db = await getDB();
  const keys = ['current-keypair', 'encrypted-keystore', 'ethereum-address'];
  for (const key of keys) {
    await db.delete('keystore', key);
  }
}

// Avatar storage (data URL) stored in keystore under key 'avatar'
export async function saveAvatar(dataUrl: string): Promise<void> {
  const db = await getDB();
  await db.put('keystore', { key: 'avatar', value: dataUrl });
}

export async function getAvatar(): Promise<string | undefined> {
  const db = await getDB();
  const result = await db.get('keystore', 'avatar');
  return result?.value as string | undefined;
}

// File storage (IPFS simulation)
export async function saveFile(
  cid: string,
  data: string,
  mimeType: string,
  size: string
): Promise<void> {
  const db = await getDB();
  await db.put('files', { cid, data, mimeType, size });
}

export async function getFile(cid: string): Promise<{
  cid: string;
  data: string;
  mimeType: string;
  size: string;
} | undefined> {
  const db = await getDB();
  return await db.get('files', cid);
}

// Pending messages (offline queue)
export async function savePendingMessage(message: Message): Promise<void> {
  const db = await getDB();
  await db.put('pendingMessages', {
    id: message.id,
    message,
    timestamp: Date.now(),
  });
}

export async function getPendingMessages(): Promise<Message[]> {
  const db = await getDB();
  const pending = await db.getAll('pendingMessages');
  return pending.map(p => p.message);
}

export async function deletePendingMessage(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('pendingMessages', id);
}

// Update message fields (delivered/read flags, ciphertext updates, etc.)
export async function updateMessage(id: string, updates: Partial<Message>): Promise<void> {
  const db = await getDB();
  const existing = await db.get('messages', id);
  if (!existing) return;
  const updated = { ...existing, ...updates } as Message;
  await db.put('messages', updated);
}

export async function clearAllPendingMessages(): Promise<void> {
  const db = await getDB();
  await db.clear('pendingMessages');
}

// Clear all data
export async function clearAllData(): Promise<void> {
  const db = await getDB();
  await db.clear('messages');
  await db.clear('conversations');
  await db.clear('files');
  await db.clear('pendingMessages');
  await clearKeyStore();
}
