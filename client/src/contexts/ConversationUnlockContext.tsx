import React, { createContext, useContext, useState, useCallback } from 'react';
import { ConversationUnlockDialog } from '@/components/ConversationUnlockDialog';

interface ConversationUnlockContextType {
  unlockedConversations: Set<string>;
  isConversationUnlocked: (conversationId: string) => boolean;
  unlockConversation: (conversationId: string) => Promise<boolean>;
  lockConversation: (conversationId: string) => void;
  lockAllConversations: () => void;
}

const ConversationUnlockContext = createContext<ConversationUnlockContextType | undefined>(undefined);

export function ConversationUnlockProvider({ children }: { children: React.ReactNode }) {
  const [unlockedConversations, setUnlockedConversations] = useState<Set<string>>(new Set());
  const [showUnlockDialog, setShowUnlockDialog] = useState(false);
  const [pendingConversationId, setPendingConversationId] = useState<string | null>(null);
  const [unlockResolve, setUnlockResolve] = useState<((value: boolean) => void) | null>(null);

  const isConversationUnlocked = useCallback((conversationId: string) => {
    return unlockedConversations.has(conversationId);
  }, [unlockedConversations]);

  const unlockConversation = useCallback(async (conversationId: string): Promise<boolean> => {
    return new Promise((resolve) => {
      setPendingConversationId(conversationId);
      setUnlockResolve(() => resolve);
      setShowUnlockDialog(true);
    });
  }, []);

  const handleUnlockConfirm = useCallback(() => {
    if (pendingConversationId && unlockResolve) {
      setUnlockedConversations(prev => new Set([...Array.from(prev), pendingConversationId]));
      
      // Tự động khóa lại sau 5 phút
      setTimeout(() => {
        lockConversation(pendingConversationId);
      }, 5 * 60 * 1000);
      
      unlockResolve(true);
      setPendingConversationId(null);
      setUnlockResolve(null);
    }
  }, [pendingConversationId, unlockResolve]);

  const handleUnlockCancel = useCallback(() => {
    if (unlockResolve) {
      unlockResolve(false);
      setPendingConversationId(null);
      setUnlockResolve(null);
    }
  }, [unlockResolve]);

  const lockConversation = useCallback((conversationId: string) => {
    setUnlockedConversations(prev => {
      const newSet = new Set(Array.from(prev));
      newSet.delete(conversationId);
      return newSet;
    });
  }, []);

  const lockAllConversations = useCallback(() => {
    setUnlockedConversations(new Set());
  }, []);

  // Tự động khóa khi app vào background
  React.useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        lockAllConversations();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [lockAllConversations]);

  return (
    <ConversationUnlockContext.Provider value={{
      unlockedConversations,
      isConversationUnlocked,
      unlockConversation,
      lockConversation,
      lockAllConversations
    }}>
      {children}
      <ConversationUnlockDialog
        open={showUnlockDialog}
        onOpenChange={(open) => {
          setShowUnlockDialog(open);
          if (!open) {
            handleUnlockCancel();
          }
        }}
        onConfirm={handleUnlockConfirm}
      />
    </ConversationUnlockContext.Provider>
  );
}

export function useConversationUnlock() {
  const context = useContext(ConversationUnlockContext);
  if (!context) {
    throw new Error('useConversationUnlock must be used within ConversationUnlockProvider');
  }
  return context;
}
