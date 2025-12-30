import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';

interface SessionUnlockContextType {
  isSessionUnlocked: boolean;
  unlockSession: (password: string) => boolean;
  lockSession: () => void;
  showUnlockDialog: boolean;
  setShowUnlockDialog: (show: boolean) => void;
  isMessageFromCurrentSession: (messageTimestamp: number) => boolean;
}

const SessionUnlockContext = createContext<SessionUnlockContextType | undefined>(undefined);

export function SessionUnlockProvider({ children }: { children: React.ReactNode }) {
  // Khởi tạo với trạng thái locked (tin nhắn cũ sẽ bị khóa)
  const [isSessionUnlocked, setIsSessionUnlocked] = useState(false);
  const [showUnlockDialog, setShowUnlockDialog] = useState(false);
  const [sessionStartTime, setSessionStartTime] = useState(() => {
    // Lấy thời gian session cuối từ localStorage, nếu không có thì dùng thời gian hiện tại
    const saved = localStorage.getItem('lastSessionTime');
    return saved ? parseInt(saved) : Date.now();
  });
  const { toast } = useToast();

  // Mật khẩu mặc định
  const DEFAULT_PASSWORD = '12345678';

  const unlockSession = useCallback((password: string): boolean => {
    if (password === DEFAULT_PASSWORD) {
      setIsSessionUnlocked(true);
      setShowUnlockDialog(false);
      toast({
        title: 'Đã mở khóa thành công',
        description: 'Bạn có thể xem lại tất cả tin nhắn cũ'
      });
      return true;
    } else {
      toast({
        title: 'Mật khẩu không đúng',
        description: 'Vui lòng thử lại',
        variant: 'destructive'
      });
      return false;
    }
  }, [toast]);

  // Function to check if a message is from current session (should always show)
  const isMessageFromCurrentSession = useCallback((messageTimestamp: number): boolean => {
    // Tin nhắn được coi là "mới" nếu được tạo sau lần thoát app cuối cùng
    return messageTimestamp > sessionStartTime;
  }, [sessionStartTime]);

  const lockSession = useCallback(() => {
    setIsSessionUnlocked(false);
    // Lưu thời gian thoát app vào localStorage
    const currentTime = Date.now();
    localStorage.setItem('lastSessionTime', currentTime.toString());
    setSessionStartTime(currentTime);
  }, []);

  // Khởi tạo session khi app load
  useEffect(() => {
    // Khi app mới mở, kiểm tra xem có session cũ không
    const lastSessionTime = localStorage.getItem('lastSessionTime');
    if (lastSessionTime) {
      // Có session cũ → bắt đầu với trạng thái locked
      setIsSessionUnlocked(false);
    } else {
      // Lần đầu mở app → cho phép xem tin nhắn
      setIsSessionUnlocked(true);
      localStorage.setItem('lastSessionTime', Date.now().toString());
    }
  }, []);

  // Tự động khóa khi thoát app (page visibility change)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        // Khi thoát app/tab → khóa session
        lockSession();
      }
    };

    const handleBeforeUnload = () => {
      // Khi đóng tab/browser → khóa session
      lockSession();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [lockSession]);

  return (
    <SessionUnlockContext.Provider value={{
      isSessionUnlocked,
      unlockSession,
      lockSession,
      showUnlockDialog,
      setShowUnlockDialog,
      isMessageFromCurrentSession
    }}>
      {children}
    </SessionUnlockContext.Provider>
  );
}

export function useSessionUnlock() {
  const context = useContext(SessionUnlockContext);
  if (context === undefined) {
    throw new Error('useSessionUnlock must be used within a SessionUnlockProvider');
  }
  return context;
}
