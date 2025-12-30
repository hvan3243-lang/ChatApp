import type { KeyPair, EncryptedKeyStore, MessagePayload } from "@shared/schema";

// Generate a deterministic conversation ID from participant addresses
export async function generateConversationId(addresses: string[]): Promise<string> {
  const sorted = [...addresses].sort();
  const combined = sorted.join(':');
  return await hashString(combined);
}

// SHA-256 hash function
export async function hashString(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return bufferToHex(hashBuffer);
}

// Generate Content ID (CID) for files using SHA-256
export async function generateCID(data: string): Promise<string> {
  return await hashString(data);
}

// Generate encryption key pair using Web Crypto API
export async function generateKeyPair(): Promise<KeyPair> {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt']
  );

  const publicKey = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const privateKey = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);

  return {
    publicKey: bufferToBase64(publicKey),
    privateKey: bufferToBase64(privateKey),
  };
}

// Encrypt message with recipient's public key
export async function encryptMessage(
  message: MessagePayload,
  recipientPublicKeyStr: string
): Promise<string> {
  const messageStr = JSON.stringify(message);
  const encoder = new TextEncoder();
  const data = encoder.encode(messageStr);

  const publicKeyBuffer = base64ToBuffer(recipientPublicKeyStr);
  const publicKey = await crypto.subtle.importKey(
    'spki',
    publicKeyBuffer,
    {
      name: 'RSA-OAEP',
      hash: 'SHA-256',
    },
    false,
    ['encrypt']
  );

  const encrypted = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicKey,
    data
  );

  return bufferToBase64(encrypted);
}

// Decrypt message with own private key
export async function decryptMessage(
  ciphertext: string,
  privateKeyStr: string
): Promise<MessagePayload> {
  // Validate inputs
  if (!ciphertext || !privateKeyStr) {
    throw new Error('Missing ciphertext or private key');
  }

  // Check if ciphertext is valid base64
  if (!isValidBase64(ciphertext)) {
    throw new Error('Invalid base64 ciphertext format');
  }

  // Check if private key is valid base64
  if (!isValidBase64(privateKeyStr)) {
    throw new Error('Invalid base64 private key format');
  }

  try {
    const cipherBuffer = base64ToBuffer(ciphertext);
    const privateKeyBuffer = base64ToBuffer(privateKeyStr);

    const privateKey = await crypto.subtle.importKey(
      'pkcs8',
      privateKeyBuffer,
      {
        name: 'RSA-OAEP',
        hash: 'SHA-256',
      },
      false,
      ['decrypt']
    );

    const decrypted = await crypto.subtle.decrypt(
      { name: 'RSA-OAEP' },
      privateKey,
      cipherBuffer
    );

    const decoder = new TextDecoder();
    const messageStr = decoder.decode(decrypted);
    
    // Validate JSON
    try {
      return JSON.parse(messageStr);
    } catch (e) {
      throw new Error('Decrypted content is not valid JSON');
    }
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Decryption failed: ${error.message}`);
    }
    throw new Error('Unknown decryption error');
  }
}

// Sign message with private key
export async function signMessage(
  message: string,
  privateKeyStr: string
): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(message);
  const privateKeyBuffer = base64ToBuffer(privateKeyStr);

  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    privateKeyBuffer,
    {
      name: 'RSASSA-PKCS1-v1_5',
      hash: 'SHA-256',
    },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    data
  );

  return bufferToBase64(signature);
}

// Verify message signature
export async function verifySignature(
  message: string,
  signature: string,
  publicKeyStr: string
): Promise<boolean> {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(message);
    const signatureBuffer = base64ToBuffer(signature);
    const publicKeyBuffer = base64ToBuffer(publicKeyStr);

    const publicKey = await crypto.subtle.importKey(
      'spki',
      publicKeyBuffer,
      {
        name: 'RSASSA-PKCS1-v1_5',
        hash: 'SHA-256',
      },
      false,
      ['verify']
    );

    return await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      publicKey,
      signatureBuffer,
      data
    );
  } catch {
    return false;
  }
}

// Encrypt keystore with password (for backup)
export async function encryptKeyStore(
  keyPair: KeyPair,
  password: string
): Promise<EncryptedKeyStore> {
  const encoder = new TextEncoder();
  const passwordData = encoder.encode(password);
  
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passwordData,
    'PBKDF2',
    false,
    ['deriveBits', 'deriveKey']
  );

  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  const dataToEncrypt = encoder.encode(keyPair.privateKey);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    dataToEncrypt
  );

  return {
    version: '1.0',
    crypto: {
      cipher: 'aes-256-gcm',
      ciphertext: bufferToBase64(encrypted),
      iv: bufferToBase64(iv.buffer),
      salt: bufferToBase64(salt.buffer),
    },
    publicKey: keyPair.publicKey,
    createdAt: new Date().toISOString(),
  };
}

// Decrypt keystore with password
export async function decryptKeyStore(
  keyStore: EncryptedKeyStore,
  password: string
): Promise<KeyPair> {
  const encoder = new TextEncoder();
  const passwordData = encoder.encode(password);

  const salt = base64ToBuffer(keyStore.crypto.salt);
  const iv = base64ToBuffer(keyStore.crypto.iv);
  const ciphertext = base64ToBuffer(keyStore.crypto.ciphertext);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passwordData,
    'PBKDF2',
    false,
    ['deriveBits', 'deriveKey']
  );

  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );

  const decoder = new TextDecoder();
  const privateKey = decoder.decode(decrypted);

  return {
    publicKey: keyStore.publicKey,
    privateKey,
  };
}

// Generate nonce for replay attack prevention
export function generateNonce(): string {
  const timestamp = Date.now();
  const random = crypto.getRandomValues(new Uint8Array(16));
  return `${timestamp}-${bufferToHex(random.buffer)}`;
}

// Truncate address for display
export function truncateAddress(address: string, startChars = 6, endChars = 4): string {
  if (address.length <= startChars + endChars) return address;
  return `${address.slice(0, startChars)}...${address.slice(-endChars)}`;
}

// Utility functions
function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Helper function to validate base64
function isValidBase64(str: string): boolean {
  if (!str || typeof str !== 'string') return false;
  
  // Check if string contains only valid base64 characters
  const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
  if (!base64Regex.test(str)) return false;
  
  // Check if length is valid (must be multiple of 4)
  if (str.length % 4 !== 0) return false;
  
  try {
    // Try to decode to verify it's valid base64
    atob(str);
    return true;
  } catch (e) {
    return false;
  }
}

function base64ToBuffer(base64: string): ArrayBuffer {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  } catch (error) {
    throw new Error(`Invalid base64 string: ${base64.substring(0, 50)}...`);
  }
}

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
