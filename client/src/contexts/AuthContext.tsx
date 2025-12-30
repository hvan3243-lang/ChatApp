import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { BrowserProvider, type Eip1193Provider } from 'ethers';
import type { User, KeyPair } from '@shared/schema';
import { 
  saveEthereumAddress, 
  getEthereumAddress, 
  saveKeyPair, 
  getKeyPair,
  clearKeyStore,
  saveAvatar,
  getAvatar,
} from '@/lib/storage';
import { generateKeyPair, generateNonce } from '@/lib/crypto';
import { registerUser, updateUserProfile } from '@/lib/api';
import { invalidateUser } from '@/lib/userCache';

interface AuthContextType {
  user: User | null;
  keyPair: KeyPair | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  updateDisplayName: (name: string) => void;
  updateAvatar: (dataUrl: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [keyPair, setKeyPair] = useState<KeyPair | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    checkAuthStatus();
  }, []);

  async function checkAuthStatus() {
    try {
      const savedAddress = await getEthereumAddress();
      const savedKeyPair = await getKeyPair();

      if (savedAddress && savedKeyPair) {
        const displayName = localStorage.getItem('displayName') || `User ${savedAddress.slice(0, 6)}`;
        // Prefer fast localStorage fallback first (some environments may delay IndexedDB availability)
        let avatarData: string | undefined;
        try {
          if (typeof window !== 'undefined') avatarData = localStorage.getItem('avatarDataUrl') || undefined;
        } catch {}
        if (!avatarData) {
          try {
            avatarData = await getAvatar();
          } catch (e) {
            // ignore IDB read errors
            avatarData = undefined;
          }
        }

        setUser({
          id: savedAddress,
          ethereumAddress: savedAddress,
          displayName,
          publicKey: savedKeyPair.publicKey,
          avatarCid: null,
          lastSeen: null,
          createdAt: new Date(),
          ...(avatarData ? { avatarDataUrl: avatarData } : {}),
        } as any);
        setKeyPair(savedKeyPair);
      }
    } catch (error) {

    } finally {
      setIsLoading(false);
    }
  }

  async function login() {
    try {
      setIsLoading(true);

      if (!window.ethereum) {
        throw new Error('MetaMask not installed. Using demo mode.');
      }

      const provider = new BrowserProvider(window.ethereum as Eip1193Provider);
      
      const accounts = await provider.send('eth_requestAccounts', []);
      const address = accounts[0];

      const signer = await provider.getSigner();
      const nonce = generateNonce();
      const message = `Sign this message to authenticate with ChatApp.\n\nNonce: ${nonce}`;
      
      await signer.signMessage(message);

      let keys = await getKeyPair();
      if (!keys) {
        keys = await generateKeyPair();
        await saveKeyPair(keys);
      }

      await saveEthereumAddress(address);

      const displayName = localStorage.getItem('displayName') || `User ${address.slice(0, 6)}`;
      localStorage.setItem('displayName', displayName);

      setUser({
        id: address,
        ethereumAddress: address,
        displayName,
        publicKey: keys.publicKey,
        avatarCid: null,
        avatarDataUrl: null,
        lastSeen: null,
        createdAt: new Date(),
      });
      setKeyPair(keys);
      // Register or update user on the backend
      try {
        // Get avatar if available
        let avatarData: string | undefined;
        try {
          if (typeof window !== 'undefined') avatarData = localStorage.getItem('avatarDataUrl') || undefined;
        } catch {}
        if (!avatarData) {
          try {
            avatarData = await getAvatar();
          } catch (e) {
            avatarData = undefined;
          }
        }

        await registerUser({
          ethereumAddress: address,
          displayName,
          publicKey: keys.publicKey,
          avatarCid: null,
          ...(avatarData ? { avatarDataUrl: avatarData } : {}),
        });
      } catch (e) {

      }
    } catch (error: any) {

      throw error;
    } finally {
      setIsLoading(false);
    }
  }

  async function logout() {
    await clearKeyStore();
    localStorage.removeItem('displayName');
    setUser(null);
    setKeyPair(null);
  }

  async function updateAvatar(dataUrl: string) {
    try {
      // Persist to localStorage first as a fast, synchronous fallback (may throw if too large)
      try {
        if (typeof window !== 'undefined') localStorage.setItem('avatarDataUrl', dataUrl);
      } catch {}

      // Persist to IndexedDB (longer-lasting storage)
      try {
        await saveAvatar(dataUrl);
      } catch (e) {
        // If IDB save fails, we still have localStorage as fallback

      }
      if (user) {
        const updatedUser = { ...(user as any), avatarDataUrl: dataUrl };
        setUser(updatedUser as any);
        // Sync to backend
        try {
          await updateUserProfile(user.ethereumAddress, { avatarDataUrl: dataUrl });
          // Invalidate cache so others fetch fresh profile
          invalidateUser(user.ethereumAddress);
        } catch (e: any) {
          // If user not found (404), re-register them first
          if (e.message?.includes('404') || e.message?.includes('User not found')) {
            await registerUser({
              ethereumAddress: user.ethereumAddress,
              displayName: user.displayName,
              publicKey: user.publicKey,
              avatarCid: null,
              avatarDataUrl: dataUrl,
            });
            invalidateUser(user.ethereumAddress);
          } else {

            throw e;
          }
        }
      }
    } catch (e) {

      throw e;
    }
  }

  async function updateDisplayName(name: string) {
    if (user) {
      const updatedUser = { ...user, displayName: name };
      setUser(updatedUser);
      localStorage.setItem('displayName', name);
      // Sync to backend
      try {
        await updateUserProfile(user.ethereumAddress, { displayName: name });
        // Invalidate cache so others fetch fresh profile
        invalidateUser(user.ethereumAddress);
      } catch (e: any) {
        // If user not found (404), re-register them first
        if (e.message?.includes('404') || e.message?.includes('User not found')) {
          try {
            const avatarData = await getAvatar().catch(() => undefined);
            await registerUser({
              ethereumAddress: user.ethereumAddress,
              displayName: name,
              publicKey: user.publicKey,
              avatarCid: null,
              ...(avatarData ? { avatarDataUrl: avatarData } : {}),
            });
            invalidateUser(user.ethereumAddress);
          } catch (regError) {

            throw regError;
          }
        } else {

          throw e;
        }
      }
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        keyPair,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        updateDisplayName,
        updateAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
