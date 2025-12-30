import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Message, TypingIndicator, OnlineStatus } from '@shared/schema';
import { useAuth } from './AuthContext';

interface WebSocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  onlineUsers: Set<string>;
  typingUsers: Map<string, string[]>;
  sendMessage: (message: Message) => void;
  sendTypingIndicator: (conversationId: string, isTyping: boolean) => void;
  markAsRead: (messageId: string, conversationId: string) => void;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [typingUsers, setTypingUsers] = useState<Map<string, string[]>>(new Map());
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    if (!user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    // Use environment variable for WebSocket URL, fallback to development port
    const wsUrl = import.meta.env.VITE_WS_URL || (() => {
      // For development, use localhost:4001
      if (import.meta.env.DEV) {
        return 'http://localhost:4001';
      }
      // For production, use the same host as the web app
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      return `${protocol}//${host}`;
    })();

    const newSocket = io(wsUrl, {
      auth: {
        userAddress: user.ethereumAddress,
        displayName: user.displayName,
        publicKey: user.publicKey,
      },
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      reconnectionAttempts: 10,
      timeout: 20000,
      forceNew: true,
      transports: ['websocket', 'polling'], // Fallback to polling if WebSocket fails
    });

    newSocket.on('connect', () => {
      setIsConnected(true);
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    });

    newSocket.on('disconnect', (reason) => {
      setIsConnected(false);
      
      // Auto-reconnect for certain disconnect reasons
      if (reason === 'io server disconnect') {
        // Server initiated disconnect, try to reconnect
        setTimeout(() => {
          newSocket.connect();
        }, 2000);
      }
    });

    newSocket.on('connect_error', (error) => {

      setIsConnected(false);
      
      // Show user-friendly error message

    });

    newSocket.on('reconnect', (attemptNumber) => {
      setIsConnected(true);
    });

    newSocket.on('reconnect_error', (error) => {

    });

    newSocket.on('online-users', (users: string[]) => {
      setOnlineUsers(new Set(users));
    });

    newSocket.on('user-online', (address: string) => {
      setOnlineUsers(prev => new Set([...Array.from(prev), address]));
    });

    newSocket.on('user-offline', (address: string) => {
      setOnlineUsers(prev => {
        const newSet = new Set(prev);
        newSet.delete(address);
        return newSet;
      });
    });

    newSocket.on('typing', (data: TypingIndicator) => {
      setTypingUsers(prev => {
        const newMap = new Map(prev);
        const users = newMap.get(data.conversationId) || [];
        
        if (data.isTyping) {
          if (!users.includes(data.userAddress)) {
            newMap.set(data.conversationId, [...users, data.userAddress]);
          }
        } else {
          newMap.set(
            data.conversationId,
            users.filter(u => u !== data.userAddress)
          );
        }
        
        return newMap;
      });
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [user]);

  function sendMessage(message: Message) {
    if (socket && isConnected) {
      socket.emit('message', message);
    }
  }

  function sendTypingIndicator(conversationId: string, isTyping: boolean) {
    if (socket && isConnected && user) {
      socket.emit('typing', {
        conversationId,
        userAddress: user.ethereumAddress,
        isTyping,
      });
    }
  }

  function markAsRead(messageId: string, conversationId: string) {
    if (socket && isConnected && user) {
      socket.emit('read-receipt', {
        messageId,
        conversationId,
        userAddress: user.ethereumAddress,
      });
    }
  }

  return (
    <WebSocketContext.Provider
      value={{
        socket,
        isConnected,
        onlineUsers,
        typingUsers,
        sendMessage,
        sendTypingIndicator,
        markAsRead,
      }}
    >
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocket() {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useWebSocket must be used within WebSocketProvider');
  }
  return context;
}
