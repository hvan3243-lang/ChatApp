import { useState, useEffect, useRef } from 'react';
import { nanoid } from 'nanoid';
import { Send, Paperclip, ShieldCheck, CheckCheck, Clock, AlertCircle, Edit3, Share2, Users, Info, Phone, Video, MoreVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
// messages area uses native scrolling (sticky header/footer below)
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { Message, Conversation, MessagePayload } from '@shared/schema';
import { useAuth } from '@/contexts/AuthContext';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { getMessages, saveMessage, updateMessage, saveFile as saveLocalFile, savePendingMessage, getFile as getLocalFile, getPendingMessages, deletePendingMessage, deleteConversation, deleteMessage } from '@/lib/storage';
import { truncateAddress, decryptMessage, encryptMessage, signMessage, generateCID, generateNonce, verifySignature } from '@/lib/crypto';
import { getUser, uploadFile, getFile as fetchFileFromServer } from '@/lib/api';
import { getUserProfile, invalidateUser } from '@/lib/userCache';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { format, isToday, isYesterday } from 'date-fns';
import { MessageBubble } from '@/components/MessageBubble';
import { MessageInfoDialog } from '@/components/MessageInfoDialog';
import { ForwardMessageDialog } from '@/components/ForwardMessageDialog';
import { AddMemberDialog } from '@/components/AddMemberDialog';
import { EditGroupDialog } from '@/components/EditGroupDialog';
import { GroupDebugPanel } from '@/components/GroupDebugPanel';

import { ConversationInfoPanel } from '@/components/ConversationInfoPanel';
import ReactionBar from '@/components/ReactionBar';
import MessageMenu from '@/components/MessageMenu';
import { useCall } from '../contexts/CallContext';
import { useConversationUnlock } from '../contexts/ConversationUnlockContext';
import { useSessionUnlock } from '../contexts/SessionUnlockContext';

interface ChatWindowProps {
  conversation: Conversation;
  onUploadFile: () => void;
  onBackToList?: () => void;
}

export function ChatWindow({ conversation, onUploadFile, onBackToList }: ChatWindowProps) {
  const { user, keyPair } = useAuth();
  const { socket, sendMessage, sendTypingIndicator, onlineUsers, typingUsers } = useWebSocket();
  const { startCall } = useCall();
  const { isConversationUnlocked, unlockConversation, lockConversation } = useConversationUnlock();
  const { isSessionUnlocked, setShowUnlockDialog, isMessageFromCurrentSession } = useSessionUnlock();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  // Removed showEmojiPicker state - no longer needed
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputAreaRef = useRef<HTMLDivElement | null>(null);

  const typingTimeoutRef = useRef<NodeJS.Timeout>();
  const { toast } = useToast();



  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);

  const [participantProfiles, setParticipantProfiles] = useState<Map<string, { displayName: string; avatarDataUrl?: string; publicKey?: string }>>(new Map());

  const [showConversationInfo, setShowConversationInfo] = useState(false);
  const [localConversation, setLocalConversation] = useState<Conversation>(conversation);
  const reactionGraceRef = useRef<Map<string, Set<string>>>(new Map());
  const reactionGraceTimers = useRef<Map<string, number>>(new Map());
  const [messageInfoDialog, setMessageInfoDialog] = useState<{ open: boolean; message: Message | null }>({ open: false, message: null });
  const [forwardDialog, setForwardDialog] = useState<{ open: boolean; message: Message | null }>({ open: false, message: null });
  const [showAddMemberDialog, setShowAddMemberDialog] = useState(false);
  const [showEditGroupDialog, setShowEditGroupDialog] = useState(false);
  const [readReceipts, setReadReceipts] = useState<Map<string, any[]>>(new Map());
  const [disappearingTime, setDisappearingTime] = useState<number>(0); // 0 = off, time in hours

  // Update local conversation when prop changes
  useEffect(() => {
    setLocalConversation(conversation);
  }, [conversation]);

  const isGroup = localConversation.type === 'group';
  const otherParticipant = !isGroup ? (localConversation.participants.find(p => p !== user?.ethereumAddress) || localConversation.participants[0]) : '';
  const isOnline = !isGroup && onlineUsers.has(otherParticipant);
  const isTyping = !isGroup && (typingUsers.get(localConversation.id) || []).includes(otherParticipant);



  useEffect(() => {
    loadMessages();
    loadParticipantProfiles();
  }, [localConversation.id]);

  // Reload messages when session unlock status changes
  useEffect(() => {
    loadMessages();
  }, [isSessionUnlocked]);

  async function loadParticipantProfiles(forceRefresh = false) {
    const profiles = new Map<string, { displayName: string; avatarDataUrl?: string; publicKey?: string }>();
    
    for (const participantAddress of localConversation.participants) {
      if (participantAddress === user?.ethereumAddress) continue;
      
      try {
        const profile = await getUserProfile(participantAddress);
        
        // Create extended profile with public key
        const extendedProfile: { displayName: string; avatarDataUrl?: string; publicKey?: string } = {
          displayName: profile.displayName,
          avatarDataUrl: profile.avatarDataUrl
        };
        
        // Also fetch public key for encryption (with retry on force refresh)
        let retryCount = forceRefresh ? 3 : 1;
        while (retryCount > 0) {
          try {
            const userResponse = await fetch(`/api/users/${participantAddress}`, {
              cache: forceRefresh ? 'no-cache' : 'default'
            });
            if (userResponse.ok) {
              const userData = await userResponse.json();
              extendedProfile.publicKey = userData.publicKey;
              
              if (extendedProfile.publicKey) {

                break; // Success, exit retry loop
              }
            }
            retryCount--;
            if (retryCount > 0) {

              await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second before retry
            }
          } catch (e) {

            retryCount--;
            if (retryCount > 0) {
              await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second before retry
            }
          }
        }
        
        if (!extendedProfile.publicKey) {

        }
        
        profiles.set(participantAddress, extendedProfile);
      } catch (error) {

        profiles.set(participantAddress, { 
          displayName: `User ${participantAddress.slice(0, 6)}` 
        });
      }
    }
    
    setParticipantProfiles(profiles);
  }

  // Function to refresh profiles when encryption errors occur
  async function refreshParticipantProfiles() {

    await loadParticipantProfiles(true);
    
    // Also reload messages to retry decryption with fresh keys
    await loadMessages();
    
    toast({
      title: 'Đã làm mới khóa mã hóa',
      description: 'Thử gửi tin nhắn lại nếu vẫn gặp lỗi.'
    });
  }



  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Reset scroll when conversation changes
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: 'auto' });
    }
  }, [localConversation.id]);

  // Mark messages as seen when they come into view
  useEffect(() => {
    if (!socket || !user) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleMessageIds: string[] = [];
        
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const messageId = entry.target.getAttribute('data-message-id');
            const senderAddress = entry.target.getAttribute('data-sender-address');
            
            // Only mark messages from others as seen
            if (messageId && senderAddress && senderAddress !== user.ethereumAddress) {
              visibleMessageIds.push(messageId);
            }
          }
        });

        if (visibleMessageIds.length > 0) {
          // Send seen receipt for visible messages
          socket.emit('messages-seen', {
            messageIds: visibleMessageIds,
            conversationId: localConversation.id,
            userAddress: user.ethereumAddress
          });
        }
      },
      {
        threshold: 0.5, // Message is considered seen when 50% visible
        rootMargin: '0px 0px -50px 0px' // Account for input area
      }
    );

    // Observe all message elements
    const messageElements = document.querySelectorAll('[data-message-id]');
    messageElements.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
    };
  }, [messages, socket, user, localConversation.id]);

  // When messages change, try to attach local file data for messages that reference a fileCid
  useEffect(() => {
    let cancelled = false;
    async function attachFiles() {
      for (const m of messages) {
        if (!m) continue;
        const mf = m as any;
        if (mf.fileCid && !mf.fileData && !mf._fetching) {
          mf._fetching = true;
          try {
            const local = await getLocalFile(mf.fileCid as string);
            if (local) {
              mf.fileData = local.data;
              mf.fileMime = local.mimeType;
              if (cancelled) return;
              setMessages(prev => prev.map(pm => pm.id === m.id ? ({ ...pm, ...(pm as any), fileData: local.data, fileMime: local.mimeType } as Message) : pm));
            } else {
              try {
                const remote = await fetchFileFromServer(mf.fileCid as string);
                if (remote && remote.data) {
                  try { await saveLocalFile(remote.cid, remote.data, remote.mimeType, remote.size.toString()); } catch {}
                  if (cancelled) return;
                  setMessages(prev => prev.map(pm => pm.id === m.id ? ({ ...pm, ...(pm as any), fileData: remote.data, fileMime: remote.mimeType } as Message) : pm));
                }
              } catch (e) {
                // ignore fetch errors
              }
            }
          } catch (e) {
            // ignore
          } finally {
            mf._fetching = false;
          }
        }
      }
    }

    if (messages.length > 0) attachFiles();
    return () => { cancelled = true; };
  }, [messages]);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = async (message: Message) => {
      
      if (message.conversationId === localConversation.id) {
        try {
          // Handle E2EE decryption for all message types
          if (user && keyPair) {
            // Check if session is unlocked (tự động khóa khi thoát app)
            const isUnlocked = isSessionUnlocked;
            
            try {
              // Try to parse ciphertext as encrypted versions object
              let encryptedVersions: Record<string, string> = {};
              let isNewFormat = false;
              
              try {
                encryptedVersions = JSON.parse(message.ciphertext);
                isNewFormat = typeof encryptedVersions === 'object' && 
                             encryptedVersions !== null && 
                             !Array.isArray(encryptedVersions);
              } catch (e) {
                // Old format - single encrypted string or invalid JSON
                isNewFormat = false;
                encryptedVersions = {};
              }
              
              if (isNewFormat && encryptedVersions[user.ethereumAddress]) {
                // New format: decrypt our specific version
                try {
                  const decryptedPayload = await decryptMessage(
                    encryptedVersions[user.ethereumAddress], 
                    keyPair.privateKey
                  );
                  
                  // Tin nhắn mới (qua socket) luôn hiện text
                  (message as any).decrypted = decryptedPayload.content;
                  
                  // Verify signature if available
                  if (message.signature && message.signature !== 'signature-placeholder') {
                    const senderProfile = participantProfiles.get(message.senderAddress);
                    if (senderProfile && senderProfile.publicKey) {
                      const isValid = await verifySignature(
                        decryptedPayload.content, 
                        message.signature, 
                        senderProfile.publicKey
                      );
                      (message as any).signatureValid = isValid;
                      if (!isValid) {

                      }
                    }
                  }
                } catch (e) {
                  // Failed to decrypt new format message
                  
                  // Provide more specific error messages
                  let errorMessage = '[❌ Lỗi giải mã]';
                  if (e instanceof Error) {
                    if (e.message.includes('decrypt')) {
                      errorMessage = '[❌ Không thể giải mã - Khóa riêng tư không khớp]';
                    } else if (e.message.includes('key')) {
                      errorMessage = '[❌ Lỗi khóa mã hóa - Vui lòng thử lại]';
                    } else if (e.message.includes('format')) {
                      errorMessage = '[❌ Định dạng tin nhắn không hợp lệ]';
                    }
                  }
                  
                  (message as any).decrypted = errorMessage;
                  (message as any).decryptionFailed = true;
                }
              } else if (!isNewFormat && message.senderAddress !== user.ethereumAddress) {
                // Old format: try direct decryption (backward compatibility)
                if (isGroup) {
                  // Old group messages were plaintext
                  (message as any).decrypted = message.ciphertext;
                } else {
                  // Old direct messages - try to decrypt
                  try {
                    // Check if it looks like base64 encrypted data
                    if (message.ciphertext && message.ciphertext.length > 0) {
                      const decryptedPayload = await decryptMessage(message.ciphertext, keyPair.privateKey);
                      
                      // Tin nhắn mới (qua socket) luôn hiện text
                      (message as any).decrypted = decryptedPayload.content;
                    } else {
                      (message as any).decrypted = '[❌ Tin nhắn trống]';
                    }
                  } catch (e) {
                    // Failed to decrypt old format message
                    
                    // Provide more specific error messages
                    let errorMessage = '[❌ Lỗi giải mã]';
                    if (e instanceof Error) {
                      if (e.message.includes('decrypt')) {
                        errorMessage = '[❌ Không thể giải mã - Tin nhắn cũ có thể không tương thích]';
                      } else if (e.message.includes('key')) {
                        errorMessage = '[❌ Lỗi khóa mã hóa - Vui lòng đăng nhập lại]';
                      } else if (e.message.includes('format') || e.message.includes('parse')) {
                        errorMessage = '[❌ Định dạng tin nhắn không hợp lệ]';
                      }
                    }
                    
                    (message as any).decrypted = errorMessage;
                    (message as any).decryptionFailed = true;
                  }
                }
                
                // Verify signature for old format
                if (message.signature && message.signature !== 'signature-placeholder') {
                  const senderProfile = participantProfiles.get(message.senderAddress);
                  if (senderProfile && senderProfile.publicKey) {
                    const originalContent = (message as any).decrypted;
                    if (originalContent && !originalContent.includes('[Không thể giải mã')) {
                      const isValid = await verifySignature(
                        originalContent, 
                        message.signature, 
                        senderProfile.publicKey
                      );
                      (message as any).signatureValid = isValid;
                      if (!isValid) {

                      }
                    }
                  }
                }
              } else {
                // Own message - show based on unlock status
                if (message.senderAddress === user.ethereumAddress) {
                  if (isNewFormat) {
                    // New format: decrypt our version
                    if (encryptedVersions[user.ethereumAddress]) {
                      try {
                        const decryptedPayload = await decryptMessage(
                          encryptedVersions[user.ethereumAddress], 
                          keyPair.privateKey
                        );
                        
                        // Tin nhắn mới (qua socket) luôn hiện text
                        (message as any).decrypted = decryptedPayload.content;
                      } catch (e) {

                        (message as any).decrypted = '[Không thể giải mã tin nhắn của bạn]';
                      }
                    } else {
                      (message as any).decrypted = '[Không tìm thấy bản mã hóa cho bạn]';
                    }
                  } else {
                    // Old format: show based on unlock status
                    if (isUnlocked) {
                      // Try to decrypt if it's encrypted, otherwise show as-is
                      try {
                        if (message.ciphertext.match(/^[A-Za-z0-9+/]+=*$/)) {
                          const decryptedPayload = await decryptMessage(message.ciphertext, keyPair.privateKey);
                          (message as any).decrypted = decryptedPayload.content;
                        } else {
                          (message as any).decrypted = message.ciphertext;
                        }
                      } catch (e) {
                        (message as any).decrypted = message.ciphertext;
                      }
                    } else {
                      // Tin nhắn mới luôn hiện text (fallback)
                      (message as any).decrypted = message.ciphertext;
                    }
                  }
                } else {
                  // Not our message and no decryption key
                  (message as any).decrypted = '[Không thể giải mã tin nhắn]';
                  (message as any).decryptionFailed = true;
                }
              }
            } catch (e) {
              // Failed to process message encryption
              
              // Provide helpful error message
              let errorMessage = '[❌ Lỗi xử lý tin nhắn]';
              if (e instanceof Error) {
                if (e.message.includes('key')) {
                  errorMessage = '[❌ Lỗi khóa mã hóa - Vui lòng tải lại trang]';
                } else if (e.message.includes('network') || e.message.includes('fetch')) {
                  errorMessage = '[❌ Lỗi mạng - Vui lòng kiểm tra kết nối]';
                }
              }
              
              (message as any).decrypted = errorMessage;
              (message as any).decryptionFailed = true;
            }
          } else {
            // No user or keyPair - display as is
            (message as any).decrypted = message.ciphertext;
          }

          await saveMessage(message);
          setMessages(prev => {
            const idx = prev.findIndex(m => m.id === message.id);
            if (idx !== -1) {
              // merge server-sent fields into existing local message
              const merged = { ...prev[idx], ...message } as Message;
              // persist merged
              updateMessage(merged.id, merged).catch(() => {});
              const next = [...prev];
              next[idx] = merged;
              return next.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
            }

            return [...prev, message].sort((a, b) => 
              new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
            );
          });

          // Set up auto-deletion timer for incoming message if disappearing messages is enabled
          if (disappearingTime > 0) {
            const deleteAfterMs = disappearingTime * 60 * 60 * 1000; // Convert hours to milliseconds
            setTimeout(async () => {
              try {
                // Remove from UI
                setMessages(prev => prev.filter(m => m.id !== message.id));
                
                // Remove from local storage
                await deleteMessage(message.id);
                
              } catch (error) {

              }
            }, deleteAfterMs);
          }
        } catch (err) {

        }
      }
    };

    const handleDelivered = (data: { messageId: string; conversationId: string }) => {
      if (data.conversationId !== localConversation.id) return;
      setMessages(prev => prev.map(m => m.id === data.messageId ? { ...m, delivered: true } : m));
      updateMessage(data.messageId, { delivered: true }).catch(() => {});
    };

    const handleRead = (data: { messageId: string; conversationId: string; userAddress?: string }) => {
      if (data.conversationId !== localConversation.id) return;
      setMessages(prev => prev.map(m => m.id === data.messageId ? { ...m, read: true } : m));
      updateMessage(data.messageId, { read: true }).catch(() => {});
    };

    socket.on('new-message', handleNewMessage);
    socket.on('message-delivered', handleDelivered);
    socket.on('message-read', handleRead);
    socket.on('reaction-updated', (data: any) => {
      if (data.conversationId !== localConversation.id) return;
      setMessages(prev => prev.map(m => m.id === data.messageId ? ({ ...m, ...(m as any), reactions: data.reactions } as Message) : m));
    });
    socket.on('message-updated', (updated: any) => {
      if (!updated || updated.conversationId !== localConversation.id) return;
      setMessages(prev => prev.map(m => m.id === updated.id ? ({ ...m, ...updated } as Message) : m));
    });

    socket.on('message-deleted-for-me', (data: { messageId: string; conversationId: string }) => {
      if (data.conversationId !== localConversation.id) return;
      setMessages(prev => prev.filter(m => m.id !== data.messageId));
    });

    // Read receipt handlers
    socket.on('messages-seen-update', (data: { 
      messageIds: string[]; 
      conversationId: string; 
      seenBy: string; 
      seenAt: Date; 
    }) => {
      if (data.conversationId !== localConversation.id) return;
      
      setReadReceipts(prev => {
        const next = new Map(prev);
        data.messageIds.forEach(messageId => {
          const existing = next.get(messageId) || [];
          const receipt = {
            id: `${messageId}-${data.seenBy}`,
            messageId,
            conversationId: data.conversationId,
            userAddress: data.seenBy,
            readAt: data.seenAt,
            userProfile: participantProfiles.get(data.seenBy)
          };
          
          // Check if receipt already exists
          const existingIndex = existing.findIndex(r => r.userAddress === data.seenBy);
          if (existingIndex >= 0) {
            existing[existingIndex] = receipt;
          } else {
            existing.push(receipt);
          }
          
          next.set(messageId, existing);
        });
        return next;
      });
    });

    socket.on('user-profile-updated', (data: { address: string; displayName?: string; avatarDataUrl?: string }) => {

      // If the updated user is in this conversation, refresh their profile
      if (conversation.participants.includes(data.address)) {
        
        // Invalidate cache first
        invalidateUser(data.address);
        
        // Update participant profiles
        setParticipantProfiles(prev => {
          const next = new Map(prev);
          next.set(data.address, {
            displayName: data.displayName || `User ${data.address.slice(0, 6)}`,
            avatarDataUrl: data.avatarDataUrl,
          });
          return next;
        });
        
        // Force reload participant profiles to ensure fresh data
        loadParticipantProfiles();
      }
    });

    // Group-specific event listeners
    socket.on('group-member-added', (data: { groupId: string; memberAddress: string; addedBy: string; participants: string[] }) => {
      if (data.groupId === localConversation.id) {
        // Update conversation participants
        setLocalConversation(prev => ({ ...prev, participants: data.participants }));
        // Refresh participant profiles
        loadParticipantProfiles();
        toast({ title: `${data.memberAddress.slice(0, 8)}... đã được thêm vào nhóm` });
      }
    });

    socket.on('group-member-removed', (data: { groupId: string; memberAddress: string; removedBy: string; participants: string[]; isLeave?: boolean }) => {
      if (data.groupId === localConversation.id) {
        // Update conversation participants
        setLocalConversation(prev => ({ ...prev, participants: data.participants }));
        // Refresh participant profiles
        loadParticipantProfiles();
        
        if (data.memberAddress === user?.ethereumAddress) {
          // Current user was removed or left
          toast({ title: data.isLeave ? 'Bạn đã rời khỏi nhóm' : 'Bạn đã bị xóa khỏi nhóm' });
          // Navigate back to conversation list
          window.dispatchEvent(new CustomEvent('conversations-updated'));
        } else {
          toast({ title: `${data.memberAddress.slice(0, 8)}... đã ${data.isLeave ? 'rời' : 'bị xóa khỏi'} nhóm` });
        }
      }
    });

    socket.on('group-admin-updated', (data: { groupId: string; memberAddress: string; action: 'add' | 'remove'; performedBy: string; admins: string[] }) => {
      if (data.groupId === localConversation.id) {
        // Update conversation admins
        setLocalConversation(prev => ({ ...prev, admins: data.admins } as any));
        
        const actionText = data.action === 'add' ? 'được thăng' : 'bị gỡ';
        toast({ title: `${data.memberAddress.slice(0, 8)}... ${actionText} quyền quản trị viên` });
      }
    });

    socket.on('group-info-updated', (data: { groupId: string; updates: any; updatedBy: string }) => {
      if (data.groupId === localConversation.id) {
        // Update conversation info
        setLocalConversation(prev => ({ ...prev, ...data.updates }));
        toast({ title: 'Thông tin nhóm đã được cập nhật' });
      }
    });

    socket.on('group-disbanded', (data: { groupId: string; disbandedBy: string; groupName: string }) => {
      if (data.groupId === localConversation.id) {
        toast({ 
          title: 'Nhóm đã bị giải tán', 
          description: `${data.groupName} đã được giải tán bởi trưởng nhóm`,
          variant: 'destructive'
        });
        
        // Navigate back to conversation list
        window.dispatchEvent(new CustomEvent('conversations-updated'));
      }
    });

    // Disappearing messages handler
    socket.on('disappearing-messages-changed', (data: {
      conversationId: string;
      disappearingTime: number;
      changedBy: string;
    }) => {
      if (data.conversationId === localConversation.id) {
        setDisappearingTime(data.disappearingTime);
        
        // Update localStorage
        try {
          const saved = localStorage.getItem('disappearingMessages') || '{}';
          const disappearingMessages = JSON.parse(saved);
          if (data.disappearingTime === 0) {
            delete disappearingMessages[localConversation.id];
          } else {
            disappearingMessages[localConversation.id] = data.disappearingTime;
          }
          localStorage.setItem('disappearingMessages', JSON.stringify(disappearingMessages));
        } catch (error) {

        }

        // Apply disappearing timer to existing messages if enabled
        if (data.disappearingTime > 0) {
          const deleteAfterMs = data.disappearingTime * 60 * 60 * 1000; // Convert hours to milliseconds
          const now = Date.now();
          
          messages.forEach(message => {
            const messageAge = now - new Date(message.timestamp).getTime();
            const timeLeft = deleteAfterMs - messageAge;
            
            // Only set timer for messages that haven't exceeded the disappearing time
            if (timeLeft > 0) {
              setTimeout(async () => {
                try {
                  // Remove from UI
                  setMessages(prev => prev.filter(m => m.id !== message.id));
                  
                  // Remove from local storage
                  await deleteMessage(message.id);
                  
                } catch (error) {

                }
              }, timeLeft);
            }
          });
        }

        // Show notification if changed by someone else (not system sync)
        if (data.changedBy !== user?.ethereumAddress && data.changedBy !== 'system') {
          const changerName = getDisplayName(data.changedBy);
          const timeText = data.disappearingTime === 0 ? 'đã tắt' : 
            data.disappearingTime === 1/60 ? 'đã bật (1 phút)' :
            data.disappearingTime === 24 ? 'đã bật (24 giờ)' : 
            data.disappearingTime === 168 ? 'đã bật (7 ngày)' : 
            data.disappearingTime < 1 ? `đã bật (${Math.round(data.disappearingTime * 60)} phút)` :
            `đã bật (${data.disappearingTime} giờ)`;
          
          toast({
            title: 'Tin nhắn tự xóa',
            description: `${changerName} ${timeText} tin nhắn tự xóa`
          });
        }
      }
    });

    // Auto-delete message handler
    socket.on('message-auto-deleted', (data: {
      messageId: string;
      conversationId: string;
    }) => {
      if (data.conversationId === localConversation.id) {
        setMessages(prev => prev.filter(m => m.id !== data.messageId));
        
        // Also remove from local storage
        try {
          deleteMessage(data.messageId);
        } catch (error) {

        }
      }
    });

    // When socket connects (or reconnects), attempt to flush pending file uploads
    const tryFlushPending = async () => {
      try {
        const pending = await getPendingMessages();
        if (!pending || pending.length === 0) return;

        for (const pm of pending) {
          try {
            if (pm.payloadType !== 'file' || !pm.fileCid) continue;

            const local = await getLocalFile(pm.fileCid as string);
            if (!local) continue;

            // build blob from data URL
            if (!local.data) continue;
            const parts = local.data.split(',');
            const meta = parts[0];
            const base64 = parts[1] || '';
            const m = meta.match(/data:(.*?);base64/);
            const mimeType = m ? m[1] : local.mimeType || 'application/octet-stream';
            const binary = atob(base64);
            const len = binary.length;
            const u8 = new Uint8Array(len);
            for (let i = 0; i < len; i++) u8[i] = binary.charCodeAt(i);
            const blob = new Blob([u8], { type: mimeType });

            const fd = new FormData();
            fd.append('file', blob, pm.fileName || pm.fileCid);
            fd.append('cid', pm.fileCid as string);
            fd.append('mimeType', mimeType);
            fd.append('size', pm.fileSize || local.size);
            fd.append('name', pm.fileName || pm.fileCid as string);
            fd.append('uploadedBy', user?.ethereumAddress || 'unknown');

            await uploadFile(fd);
            socket.emit('file-uploaded', { cid: pm.fileCid, conversationId: pm.conversationId });
            sendMessage(pm);
            try { await deletePendingMessage(pm.id); } catch {}
            try { toast({ title: 'Ảnh/Video đã tải lên' }); } catch {}
          } catch (e) {
            // leave pending for next attempt

          }
        }
      } catch (e) {

      }
    };

    // try immediate flush if connected
    tryFlushPending();
    return () => {
      socket.off('new-message', handleNewMessage);
      socket.off('message-delivered', handleDelivered);
      socket.off('message-read', handleRead);
      socket.off('reaction-updated');
      socket.off('message-updated');
      socket.off('message-deleted-for-me');
      socket.off('user-profile-updated');
      socket.off('group-member-added');
      socket.off('group-member-removed');
      socket.off('group-admin-updated');
      socket.off('group-info-updated');
      socket.off('group-disbanded');
      socket.off('disappearing-messages-changed');
      socket.off('message-auto-deleted');
    };
  }, [localConversation.id, socket]);



  async function loadMessages() {
    const msgs = await getMessages(localConversation.id);
    
    // Process existing messages to add decrypted content
    const processedMsgs = await Promise.all(msgs.map(async (message) => {
      if (!user || !keyPair) {
        (message as any).decrypted = message.ciphertext;
        return message;
      }
      
      // Check if session is unlocked
      const isUnlocked = isSessionUnlocked;
      
      try {
        // Try to parse ciphertext as encrypted versions object
        let encryptedVersions: Record<string, string> = {};
        let isNewFormat = false;
        
        try {
          encryptedVersions = JSON.parse(message.ciphertext);
          isNewFormat = typeof encryptedVersions === 'object' && encryptedVersions !== null;
        } catch (e) {
          // Old format - single encrypted string
          isNewFormat = false;
        }
        
        if (isNewFormat && encryptedVersions[user.ethereumAddress]) {
          // New format: decrypt our specific version
          try {
            const decryptedPayload = await decryptMessage(
              encryptedVersions[user.ethereumAddress], 
              keyPair.privateKey
            );
            
            // Show decrypted content if session is unlocked OR message is from current session
            const messageTime = new Date(message.timestamp).getTime();
            if (isUnlocked || isMessageFromCurrentSession(messageTime)) {
              (message as any).decrypted = decryptedPayload.content;
            } else {
              // Show encrypted version when locked (only for old messages)
              (message as any).decrypted = '🔒 Tin nhắn đã được bảo vệ';
              (message as any).isEncrypted = true;
              (message as any).originalContent = decryptedPayload.content; // Store for later
            }
          } catch (e) {

            
            // Try old format as fallback for backward compatibility
            try {
              if (message.senderAddress !== user.ethereumAddress) {
                // Try direct decryption for old format
                const decryptedPayload = await decryptMessage(message.ciphertext, keyPair.privateKey);
                const messageTime = new Date(message.timestamp).getTime();
                if (isUnlocked || isMessageFromCurrentSession(messageTime)) {
                  (message as any).decrypted = decryptedPayload.content;
                } else {
                  (message as any).decrypted = '🔒 Tin nhắn đã được bảo vệ';
                  (message as any).isEncrypted = true;
                  (message as any).originalContent = decryptedPayload.content;
                }

              } else {
                // Own message in old format
                const messageTime = new Date(message.timestamp).getTime();
                if (isUnlocked || isMessageFromCurrentSession(messageTime)) {
                  (message as any).decrypted = message.ciphertext;
                } else {
                  (message as any).decrypted = '🔒 Tin nhắn đã được bảo vệ';
                  (message as any).isEncrypted = true;
                }
              }
            } catch (fallbackError) {

              (message as any).decrypted = '[❌ Tin nhắn cũ không tương thích - Vui lòng xóa và gửi lại]';
              (message as any).decryptionFailed = true;
            }
          }
        } else if (!isNewFormat) {
          // Old format handling
          if (message.senderAddress === user.ethereumAddress) {
            // Own message - show based on unlock status
            const messageTime = new Date(message.timestamp).getTime();
            if (isUnlocked || isMessageFromCurrentSession(messageTime)) {
              (message as any).decrypted = message.ciphertext;
            } else {
              (message as any).decrypted = '🔒 Tin nhắn đã được bảo vệ';
              (message as any).isEncrypted = true;
            }
          } else {
            // Other's message - try to decrypt if unlocked
            if (isUnlocked) {
              if (isGroup) {
                // Old group messages were plaintext
                (message as any).decrypted = message.ciphertext;
              } else {
                // Old direct messages - try to decrypt
                try {
                  const decryptedPayload = await decryptMessage(message.ciphertext, keyPair.privateKey);
                  (message as any).decrypted = decryptedPayload.content;
                } catch (e) {

                  (message as any).decrypted = '[Không thể giải mã tin nhắn]';
                  (message as any).decryptionFailed = true;
                }
              }
            } else {
              (message as any).decrypted = '🔒 Tin nhắn đã được bảo vệ';
              (message as any).isEncrypted = true;
            }
          }
        } else {
          // New format but no key for us
          (message as any).decrypted = '[Không thể giải mã tin nhắn]';
          (message as any).decryptionFailed = true;
        }
      } catch (e) {

        (message as any).decrypted = message.ciphertext;
      }
      
      return message;
    }));
    
    setMessages(processedMsgs.sort((a, b) => 
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    ));
  }

  function scrollToBottom() {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }

  function handleInputChange(value: string) {
    setInputValue(value);
    
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (value.trim()) {
      sendTypingIndicator(localConversation.id, true);
      
      typingTimeoutRef.current = setTimeout(() => {
        sendTypingIndicator(localConversation.id, false);
      }, 2000);
    } else {
      sendTypingIndicator(localConversation.id, false);
    }
  }

  async function handleSend() {
    if (!inputValue.trim() || !user || !keyPair) return;

    setIsSending(true);
    sendTypingIndicator(localConversation.id, false);

    const message: Message = {
      id: crypto.randomUUID(),
      conversationId: localConversation.id,
      senderAddress: user.ethereumAddress,
      timestamp: new Date(),
      ciphertext: inputValue,
      payloadType: 'text',
      fileCid: null,
      fileName: null,
      fileSize: null,
      signature: 'signature-placeholder',
      nonce: `${Date.now()}-${Math.random()}`,
      delivered: false,
      read: false,
    };

    // Attach reply metadata if replying
    if (replyTo) {
      (message as any).replyToId = replyTo.id;
      (message as any).replyToSender = (replyTo as Message).senderAddress;
      (message as any).replyToText = ((replyTo as any)?.ciphertext || '').slice(0, 100);
    }

    try {
      let ciphertext = inputValue;
      let signature = 'signature-placeholder';

      if (isGroup) {
        // For group chats: encrypt for each participant individually
        try {
          const messagePayload: MessagePayload = { 
            type: 'text', 
            content: inputValue 
          };
          
          // Create encrypted versions for each participant (including sender)
          const encryptedVersions: Record<string, string> = {};
          let encryptionSuccess = false;
          
          for (const participantAddress of localConversation.participants) {
            const participantProfile = participantProfiles.get(participantAddress);
            
            // For sender, use their own public key
            let publicKey = participantAddress === user.ethereumAddress 
              ? user.publicKey 
              : participantProfile?.publicKey;
            
            // If no public key, try to fetch it
            if (!publicKey && participantAddress !== user.ethereumAddress) {
              try {

                const userResponse = await fetch(`/api/users/${participantAddress}`);
                if (userResponse.ok) {
                  const userData = await userResponse.json();
                  publicKey = userData.publicKey;
                  
                  // Update participant profiles cache
                  setParticipantProfiles(prev => new Map(prev).set(participantAddress, {
                    ...participantProfile,
                    displayName: participantProfile?.displayName || userData.displayName || `User ${participantAddress.slice(0, 6)}`,
                    avatarDataUrl: participantProfile?.avatarDataUrl || userData.avatarDataUrl,
                    publicKey: userData.publicKey
                  }));
                }
              } catch (fetchError) {

              }
            }
            
            if (publicKey) {
              try {
                const encrypted = await encryptMessage(messagePayload, publicKey);
                encryptedVersions[participantAddress] = encrypted;
                encryptionSuccess = true;

              } catch (e) {

              }
            } else {

            }
          }
          
          if (!encryptionSuccess) {
            // Try to refresh participant profiles and retry once

            await loadParticipantProfiles(true);
            
            // Retry encryption with fresh keys
            for (const participantAddress of localConversation.participants) {
              if (encryptedVersions[participantAddress]) continue; // Skip if already encrypted
              
              const participantProfile = participantProfiles.get(participantAddress);
              let publicKey = participantAddress === user.ethereumAddress 
                ? user.publicKey 
                : participantProfile?.publicKey;
              
              if (publicKey) {
                try {
                  const encrypted = await encryptMessage(messagePayload, publicKey);
                  encryptedVersions[participantAddress] = encrypted;
                  encryptionSuccess = true;

                } catch (e) {

                }
              }
            }
            
            if (!encryptionSuccess) {
              throw new Error('Failed to encrypt for any participant after retry');
            }
          }
          
          // Store encrypted versions in message
          ciphertext = JSON.stringify(encryptedVersions);
          signature = await signMessage(inputValue, keyPair.privateKey);
          
          // Mark as group message for different handling
          (message as any).isGroupMessage = true;
        } catch (e) {

          toast({
            title: 'Lỗi mã hóa nhóm',
            description: 'Không thể mã hóa tin nhắn cho tất cả thành viên. Thử nhấn nút làm mới khóa mã hóa (🔄) ở góc trên.',
            variant: 'destructive',
            action: (
              <ToastAction altText="Làm mới khóa" onClick={refreshParticipantProfiles}>
                Làm mới khóa
              </ToastAction>
            )
          });
          setIsSending(false);
          return;
        }
      } else {
        // For direct chats: encrypt for both participants
        try {
          const messagePayload: MessagePayload = { 
            type: 'text', 
            content: inputValue 
          };
          
          const encryptedVersions: Record<string, string> = {};
          let encryptionSuccess = false;
          
          for (const participantAddress of localConversation.participants) {
            const participantProfile = participantProfiles.get(participantAddress);
            
            // For sender, use their own public key
            let publicKey = participantAddress === user.ethereumAddress 
              ? user.publicKey 
              : participantProfile?.publicKey;
            
            // If no public key, try to fetch it
            if (!publicKey && participantAddress !== user.ethereumAddress) {
              try {

                const userResponse = await fetch(`/api/users/${participantAddress}`);
                if (userResponse.ok) {
                  const userData = await userResponse.json();
                  publicKey = userData.publicKey;
                  
                  // Update participant profiles cache
                  setParticipantProfiles(prev => new Map(prev).set(participantAddress, {
                    ...participantProfile,
                    displayName: participantProfile?.displayName || userData.displayName || `User ${participantAddress.slice(0, 6)}`,
                    avatarDataUrl: participantProfile?.avatarDataUrl || userData.avatarDataUrl,
                    publicKey: userData.publicKey
                  }));
                }
              } catch (fetchError) {

              }
            }
            
            if (publicKey) {
              try {
                const encrypted = await encryptMessage(messagePayload, publicKey);
                encryptedVersions[participantAddress] = encrypted;
                encryptionSuccess = true;

              } catch (e) {

              }
            } else {

            }
          }
          
          if (!encryptionSuccess) {
            // Try to refresh participant profiles and retry once

            await loadParticipantProfiles(true);
            
            // Retry encryption with fresh keys
            for (const participantAddress of localConversation.participants) {
              if (encryptedVersions[participantAddress]) continue; // Skip if already encrypted
              
              const participantProfile = participantProfiles.get(participantAddress);
              const publicKey = participantAddress === user.ethereumAddress 
                ? user.publicKey 
                : participantProfile?.publicKey;
              
              if (publicKey) {
                try {
                  const encrypted = await encryptMessage(messagePayload, publicKey);
                  encryptedVersions[participantAddress] = encrypted;
                  encryptionSuccess = true;

                } catch (e) {

                }
              }
            }
            
            if (!encryptionSuccess) {
              throw new Error('Failed to encrypt for any participant after retry');
            }
          }
          
          // Store encrypted versions in message
          ciphertext = JSON.stringify(encryptedVersions);
          signature = await signMessage(inputValue, keyPair.privateKey);
        } catch (e) {

          toast({
            title: 'Lỗi mã hóa',
            description: 'Không thể mã hóa tin nhắn. Thử nhấn nút làm mới khóa mã hóa (🔄) ở góc trên.',
            variant: 'destructive',
            action: (
              <ToastAction altText="Làm mới khóa" onClick={refreshParticipantProfiles}>
                Làm mới khóa
              </ToastAction>
            )
          });
          setIsSending(false);
          return;
        }
      }

      message.ciphertext = ciphertext;
      message.signature = signature;

      await saveMessage(message);
      setMessages(prev => [...prev, message]);
      setInputValue('');
      // clear any reply state when sending
      setReplyTo(null);
      sendMessage(message);

      // Set up auto-deletion timer if disappearing messages is enabled
      if (disappearingTime > 0) {
        const deleteAfterMs = disappearingTime * 60 * 60 * 1000; // Convert hours to milliseconds
        setTimeout(async () => {
          try {
            // Remove from UI
            setMessages(prev => prev.filter(m => m.id !== message.id));
            
            // Remove from local storage
            await deleteMessage(message.id);
            
          } catch (error) {

          }
        }, deleteAfterMs);
      }
    } catch (err) {

    } finally {
      setIsSending(false);
    }
  }

  // Removed EMOJIS constant - no longer needed

  // Send like message immediately
  function sendLike() {
    if (!user || !localConversation || isSending) return;
    
    setIsSending(true);
    
    const likeMessage: Message = {
      id: nanoid(),
      conversationId: localConversation.id,
      senderAddress: user.ethereumAddress,
      timestamp: new Date(),
      ciphertext: '👍', // Store like as ciphertext since it's not encrypted
      payloadType: 'text',
      fileCid: null,
      fileName: null,
      fileSize: null,
      signature: '',
      nonce: '',
      delivered: null,
      read: null,
    };

    // Add to local messages immediately
    setMessages(prev => [...prev, likeMessage]);
    
    // Send via socket
    sendMessage(likeMessage);
    
    setIsSending(false);
  }

  function toggleReaction(messageId: string, emoji: string) {
    const userAddr = user?.ethereumAddress || '';
    setMessages(prev => prev.map(m => {
      if (m.id !== messageId) return m;
      const rx = { ...((m as any).reactions || {}) } as Record<string, any>;
      const existing = rx[emoji] || { count: 0, users: [] };
      let users = Array.isArray(existing.users) ? [...existing.users] : [];
      if (users.includes(userAddr)) {
        users = users.filter(u => u !== userAddr);
      } else {
        users.push(userAddr);
      }
      rx[emoji] = { count: users.length, users };
      // if reaction count drops to zero, keep it visible briefly to allow undo
      if (users.length === 0) {
        const g = reactionGraceRef.current.get(messageId) || new Set<string>();
        g.add(emoji);
        reactionGraceRef.current.set(messageId, g);
        // clear existing timer and set a new one
        const key = `${messageId}:${emoji}`;
        try { if (reactionGraceTimers.current.has(key)) window.clearTimeout(reactionGraceTimers.current.get(key)); } catch {}
        const tid = window.setTimeout(() => {
          const set = reactionGraceRef.current.get(messageId);
          if (set) {
            set.delete(emoji);
            if (set.size === 0) reactionGraceRef.current.delete(messageId);
          }
          reactionGraceTimers.current.delete(key);
        }, 5000) as unknown as number;
        reactionGraceTimers.current.set(key, tid);
      } else {
        // if reaction now exists, remove from grace
        const set = reactionGraceRef.current.get(messageId);
        if (set && set.has(emoji)) {
          set.delete(emoji);
          if (set.size === 0) reactionGraceRef.current.delete(messageId);
        }
      }
      return ({ ...m, ...(m as any), reactions: rx } as Message);
    }));

    socket?.emit('reaction-toggle', { conversationId: localConversation.id, messageId, userAddress: user?.ethereumAddress, emoji });
  }

  // Handle file selection and upload/send immediately (supports large files)
  async function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    // Only allow image and video MIME types
    if (!(file.type && (file.type.startsWith('image/') || file.type.startsWith('video/')))) {
      try {
        toast({ variant: 'destructive', title: 'Chỉ cho phép ảnh và video' });
      } catch {}
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const base64Data = ev.target?.result as string;
      try {
        const cid = await generateCID(base64Data);
        // save locally for preview and retry
        await saveLocalFile(cid, base64Data, file.type || 'application/octet-stream', file.size.toString());

        // prepare multipart FormData with actual file binary
        const fd = new FormData();
        fd.append('file', file, file.name);
        fd.append('cid', cid);
        fd.append('mimeType', file.type || 'application/octet-stream');
        fd.append('size', file.size.toString());
        fd.append('name', file.name);
        fd.append('uploadedBy', user?.ethereumAddress || 'unknown');

        const message: Message = {
          id: crypto.randomUUID(),
          conversationId: localConversation.id,
          senderAddress: user.ethereumAddress,
          timestamp: new Date(),
          ciphertext: '',
          payloadType: 'file',
          fileCid: cid,
          fileName: file.name,
          fileSize: file.size.toString(),
          signature: 'signature-placeholder',
          nonce: `${Date.now()}-${Math.random()}`,
          delivered: false,
          read: false,
        };

        // attach inline data for sender preview
        (message as any).fileData = base64Data;
        (message as any).fileMime = file.type || 'application/octet-stream';

        await saveMessage(message);
        setMessages(prev => [...prev, message]);

        const outgoing: any = { ...message };
        delete outgoing.fileData;
        delete outgoing.fileMime;
        sendMessage(outgoing as Message);

        // Set up auto-deletion timer for file message if disappearing messages is enabled
        if (disappearingTime > 0) {
          const deleteAfterMs = disappearingTime * 60 * 60 * 1000; // Convert hours to milliseconds
          setTimeout(async () => {
            try {
              // Remove from UI
              setMessages(prev => prev.filter(m => m.id !== message.id));
              
              // Remove from local storage
              await deleteMessage(message.id);
              
            } catch (error) {

            }
          }, deleteAfterMs);
        }

        try {
          await uploadFile(fd);
          socket?.emit('file-uploaded', { cid, conversationId: localConversation.id });
        } catch (err) {
          try { await savePendingMessage(message); } catch {}
          toast({ title: 'Ảnh/Video sẽ được tải lên lại sau (offline queue)' });
        }
      } catch (err) {

        toast({ title: 'Lỗi khi gửi ảnh/video' });
      } finally {
        // clear the input so selecting the same file later triggers change
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };

    reader.readAsDataURL(file);
  }

  function formatMessageTime(timestamp: Date): string {
    const date = new Date(timestamp);
    if (isToday(date)) {
      return format(date, 'HH:mm');
    } else if (isYesterday(date)) {
      return `Yesterday ${format(date, 'HH:mm')}`;
    } else {
      return format(date, 'MMM d, HH:mm');
    }
  }

  function getDisplayName(address: string): string {
    if (address === user?.ethereumAddress) {
      return user?.displayName || `User ${address.slice(0, 6)}`;
    }
    const profile = participantProfiles.get(address);
    if (profile) {
      return profile.displayName;
    }
    return `User ${address.slice(0, 6)}`;
  }

  function getAvatarUrl(address: string): string | undefined {
    if (address === user?.ethereumAddress) {
      return undefined; // Could add user avatar here
    }
    return participantProfiles.get(address)?.avatarDataUrl;
  }

  function getConversationTitle(): string {
    if (isGroup) {
      return (conversation as any).name || 'Nhóm không tên';
    }
    return getDisplayName(otherParticipant);
  }

  function getConversationSubtitle(): string {
    if (isGroup) {
      const onlineCount = localConversation.participants.filter(p => 
        p !== user?.ethereumAddress && onlineUsers.has(p)
      ).length;
      return `${localConversation.participants.length} thành viên${onlineCount > 0 ? `, ${onlineCount} đang hoạt động` : ''}`;
    }
    return truncateAddress(otherParticipant);
  }

  function formatDuration(seconds: number | undefined | null): string {
    if (!seconds || isNaN(Number(seconds))) return '0:00';
    const s = Math.floor(Number(seconds) % 60).toString().padStart(2, '0');
    const m = Math.floor(Number(seconds) / 60).toString();
    return `${m}:${s}`;
  }





  // Editing handlers
  function startEdit(message: Message) {
    setEditingMessageId(message.id);
    setEditingText((message as any).decrypted || message.ciphertext || '');
  }

  async function saveEdit(message: Message) {
    if (!editingMessageId) return;
    const newText = editingText.trim();
    // optimistic local update
    setMessages(prev => prev.map(m => m.id === editingMessageId ? ({ ...m, ciphertext: newText, edited: true } as Message) : m));
    setEditingMessageId(null);
    setEditingText('');
    // emit edit event so server/other clients can reconcile
    socket?.emit('message-edit', { conversationId: localConversation.id, messageId: message.id, userAddress: user?.ethereumAddress, newText });
    try {
      await updateMessage(message.id, { ciphertext: newText, edited: true } as any);
    } catch {}
  }

  function cancelEdit() {
    setEditingMessageId(null);
    setEditingText('');
  }

  // Handle unsend message (only for sender)
  async function handleUnsend(message: Message) {
    if (message.senderAddress !== user?.ethereumAddress) return;
    
    // Optimistic update
    setMessages(prev => prev.map(m => 
      m.id === message.id ? { ...m, ciphertext: 'Tin nhắn đã được thu hồi', payloadType: 'text', unsent: true } as Message : m
    ));
    
    // Emit unsend event
    socket?.emit('message-unsend', { 
      conversationId: localConversation.id, 
      messageId: message.id, 
      userAddress: user?.ethereumAddress 
    });
    
    try {
      await updateMessage(message.id, { ciphertext: 'Tin nhắn đã được thu hồi', unsent: true } as any);
    } catch (error) {

    }
  }

  // Handle delete for me only
  async function handleDeleteForMe(message: Message) {
    setMessages(prev => prev.filter(m => m.id !== message.id));
    
    try {
      await updateMessage(message.id, { deletedForMe: true } as any);
    } catch (error) {

    }
  }

  // Handle delete for everyone (only for sender)
  async function handleDeleteForEveryone(message: Message) {
    if (message.senderAddress !== user?.ethereumAddress) return;
    
    // Optimistic update
    setMessages(prev => prev.map(m => 
      m.id === message.id ? { ...m, deleted: true } as Message : m
    ));
    
    // Emit delete event
    socket?.emit('message-delete', { 
      conversationId: localConversation.id, 
      messageId: message.id, 
      userAddress: user?.ethereumAddress, 
      mode: 'everyone' 
    });
    
    try {
      await updateMessage(message.id, { deleted: true } as any);
    } catch (error) {

    }
  }

  // Handle forward message
  async function handleForwardMessage(conversationIds: string[], message: Message) {
    for (const convId of conversationIds) {
      const forwardedMessage: Message = {
        id: crypto.randomUUID(),
        conversationId: convId,
        senderAddress: user?.ethereumAddress || '',
        timestamp: new Date(),
        ciphertext: message.ciphertext,
        payloadType: message.payloadType,
        fileCid: message.fileCid,
        fileName: message.fileName,
        fileSize: message.fileSize,
        signature: 'signature-placeholder',
        nonce: `${Date.now()}-${Math.random()}`,
        delivered: false,
        read: false,
      };

      // Add forwarded flag
      (forwardedMessage as any).forwarded = true;
      (forwardedMessage as any).originalSender = message.senderAddress;

      try {
        await saveMessage(forwardedMessage);
        sendMessage(forwardedMessage);
      } catch (error) {

      }
    }

    toast({ title: `Đã chuyển tiếp tin nhắn tới ${conversationIds.length} cuộc trò chuyện` });
  }

  // Open a data URL (base64) or blob in a new tab in a way that avoids popup blocking
  function openDataInViewer(dataUrl: string, mime?: string, fileName?: string) {
    // open blank window synchronously
    const win = window.open('', '_blank');
    if (!win) {
      // popup blocked - fallback to download
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = fileName || 'file';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    try {
      // if dataUrl is a data: URL, convert to blob synchronously
      if (dataUrl.startsWith('data:')) {
        const parts = dataUrl.split(',');
        const meta = parts[0];
        const base64 = parts[1] || '';
        const m = meta.match(/data:(.*?);base64/);
        const mimeType = m ? m[1] : (mime || 'application/octet-stream');
        const binary = atob(base64);
        const len = binary.length;
        const u8 = new Uint8Array(len);
        for (let i = 0; i < len; i++) u8[i] = binary.charCodeAt(i);
        const blob = new Blob([u8], { type: mimeType });
        const url = URL.createObjectURL(blob);
        try { win.location.href = url; } catch (e) { }
        setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 10000);
      } else {
        // non-data URL - navigate directly (may trigger download depending on headers)
        try { win.location.href = dataUrl; } catch (e) { }
      }
    } catch (e) {
      try { if (!win.closed) win.close(); } catch {}
    }
  }

  // Open a remote file by CID: open blank window then fetch and navigate to blob URL
  async function openCidInViewer(cid: string, fileName?: string) {
    const win = window.open('', '_blank');
    if (!win) {
      // popup blocked - fallback: download once fetched
      try {
        const remote = await fetchFileFromServer(cid);
        if (remote && remote.data) {
          const a = document.createElement('a');
          a.href = remote.data;
          a.download = fileName || cid;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      } catch {}
      return;
    }

    try {
      const remote = await fetchFileFromServer(cid);
      if (remote && remote.data) {
        // convert data URL to blob and navigate
        const parts = remote.data.split(',');
        const meta = parts[0];
        const base64 = parts[1] || '';
        const m = meta.match(/data:(.*?);base64/);
        const mimeType = m ? m[1] : remote.mimeType || 'application/octet-stream';
        const binary = atob(base64);
        const len = binary.length;
        const u8 = new Uint8Array(len);
        for (let i = 0; i < len; i++) u8[i] = binary.charCodeAt(i);
        const blob = new Blob([u8], { type: mimeType });
        const url = URL.createObjectURL(blob);
        try { win.location.href = url; } catch (e) { }
        setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 10000);
      } else {
        try { if (!win.closed) win.close(); } catch {}
      }
    } catch (e) {
      try { if (!win.closed) win.close(); } catch {}
    }
  }

  // Download file for message (forces download/save)
  async function downloadMessageFile(message: Message) {
    try {
      let dataUrl = (message as any).fileData as string | undefined;
      if (!dataUrl) {
        const remote = await fetchFileFromServer(message.fileCid as string);
        if (remote && remote.data) dataUrl = remote.data;
      }
      if (!dataUrl) throw new Error('No data');

      // convert data URL to blob
      const parts = dataUrl.split(',');
      const meta = parts[0];
      const base64 = parts[1] || '';
      const m = meta.match(/data:(.*?);base64/);
      const mimeType = m ? m[1] : (message as any).fileMime || 'application/octet-stream';
      const binary = atob(base64);
      const len = binary.length;
      const u8 = new Uint8Array(len);
      for (let i = 0; i < len; i++) u8[i] = binary.charCodeAt(i);
      const blob = new Blob([u8], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = message.fileName || message.fileCid || 'file';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 5000);
    } catch (e) {
      toast({ title: 'Không thể tải ảnh/video' });
    }
  }

  function renderMessageStatus(message: Message) {
    if (message.senderAddress !== user?.ethereumAddress) return null;

    if (message.read) {
      return <CheckCheck className="w-3 h-3 text-primary" />;
    } else if (message.delivered) {
      return <CheckCheck className="w-3 h-3 text-muted-foreground" />;
    } else {
      return <Clock className="w-3 h-3 text-muted-foreground" />;
    }
  }

  // Group info panel handlers
  function handleEditGroup() {
    setShowEditGroupDialog(true);
  }

  function handleUpdateGroup(updates: { name?: string; description?: string; avatarDataUrl?: string }) {
    if (!socket || !user || !isGroup) return;
    
    socket.emit('group-action', {
      type: 'update_info',
      groupId: localConversation.id,
      updates,
      performedBy: user.ethereumAddress
    });

    // Update local conversation
    setLocalConversation(prev => ({ ...prev, ...updates }));
    
    toast({
      title: 'Đã cập nhật thông tin nhóm',
    });
  }

  function handleAddMember() {
    setShowAddMemberDialog(true);
  }

  function handleAddMembers(memberAddresses: string[]) {
    if (!socket || !user || !isGroup) return;
    
    memberAddresses.forEach(memberAddress => {
      socket.emit('group-action', {
        type: 'add_member',
        groupId: localConversation.id,
        targetAddress: memberAddress,
        performedBy: user.ethereumAddress
      });
    });

    toast({
      title: `Đã thêm ${memberAddresses.length} thành viên vào nhóm`,
    });
  }

  function handleRemoveMember(memberAddress: string) {
    if (!socket || !user) return;
    
    socket.emit('group-action', {
      type: 'remove_member',
      groupId: localConversation.id,
      targetAddress: memberAddress,
      performedBy: user.ethereumAddress
    });
  }

  function handleMakeAdmin(memberAddress: string) {
    if (!socket || !user) return;
    
    socket.emit('group-action', {
      type: 'make_admin',
      groupId: localConversation.id,
      targetAddress: memberAddress,
      performedBy: user.ethereumAddress
    });
  }

  function handleRemoveAdmin(memberAddress: string) {
    if (!socket || !user) return;
    
    socket.emit('group-action', {
      type: 'remove_admin',
      groupId: localConversation.id,
      targetAddress: memberAddress,
      performedBy: user.ethereumAddress
    });
  }

  function handleLeaveGroup() {
    if (!socket || !user) return;
    
    socket.emit('group-action', {
      type: 'leave_group',
      groupId: localConversation.id,
      performedBy: user.ethereumAddress
    });
  }

  function handleCopyInviteLink() {
    const inviteLink = `${window.location.origin}/join/${localConversation.id}`;
    navigator.clipboard.writeText(inviteLink);
    toast({ title: 'Đã sao chép link mời' });
  }

  function handleShareGroup() {
    const inviteLink = `${window.location.origin}/join/${localConversation.id}`;
    if (navigator.share) {
      navigator.share({
        title: `Tham gia nhóm ${(localConversation as any).name || 'Nhóm chat'}`,
        text: 'Tham gia nhóm chat của chúng tôi!',
        url: inviteLink
      });
    } else {
      handleCopyInviteLink();
    }
  }

  // Conversation info panel handlers
  function handlePinConversation() {
    try {
      const saved = localStorage.getItem('pinnedConversations');
      const pinned = saved ? new Set(JSON.parse(saved)) : new Set();
      
      if (pinned.has(localConversation.id)) {
        pinned.delete(localConversation.id);
        toast({ title: 'Đã bỏ ghim cuộc trò chuyện' });
      } else {
        pinned.add(localConversation.id);
        toast({ title: 'Đã ghim cuộc trò chuyện' });
      }
      
      localStorage.setItem('pinnedConversations', JSON.stringify(Array.from(pinned)));
      
      // Trigger conversations list refresh
      window.dispatchEvent(new CustomEvent('conversations-updated'));
    } catch (error) {

      toast({ title: 'Lỗi khi ghim cuộc trò chuyện', variant: 'destructive' });
    }
  }

  function handleMuteConversation() {
    try {
      const saved = localStorage.getItem('mutedConversations');
      const muted = saved ? new Set(JSON.parse(saved)) : new Set();
      
      if (muted.has(localConversation.id)) {
        muted.delete(localConversation.id);
        toast({ title: 'Đã bật thông báo' });
      } else {
        muted.add(localConversation.id);
        toast({ title: 'Đã tắt thông báo' });
      }
      
      localStorage.setItem('mutedConversations', JSON.stringify(Array.from(muted)));
      
      // Trigger conversations list refresh
      window.dispatchEvent(new CustomEvent('conversations-updated'));
    } catch (error) {

      toast({ title: 'Lỗi khi tắt thông báo', variant: 'destructive' });
    }
  }

  async function handleDeleteHistory() {
    try {
      // Delete all messages for this conversation from storage
      const allMessages = await getMessages(localConversation.id);
      for (const message of allMessages) {
        await deleteMessage(message.id);
      }
      
      // Clear messages from UI
      setMessages([]);
      
      // Delete the conversation from local storage
      await deleteConversation(localConversation.id);
      
      toast({ title: 'Đã xóa lịch sử trò chuyện' });
      
      // Navigate back to conversation list
      window.dispatchEvent(new CustomEvent('conversations-updated'));
    } catch (error) {

      toast({ 
        title: 'Lỗi khi xóa lịch sử', 
        variant: 'destructive' 
      });
    }
  }

  function handleTransferOwnership(newOwnerAddress: string) {
    if (!socket || !user) return;
    
    socket.emit('group-action', {
      type: 'transfer_ownership',
      groupId: localConversation.id,
      targetAddress: newOwnerAddress,
      performedBy: user.ethereumAddress
    });
  }

  // Handle disband group (only for group owner)
  async function handleDisbandGroup() {
    if (!user || !isGroup) return;
    
    try {
      const response = await fetch(`/api/groups/${localConversation.id}/disband`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disbandedBy: user.ethereumAddress
        })
      });

      if (response.ok) {
        toast({
          title: 'Đã giải tán nhóm',
          description: 'Nhóm đã được giải tán thành công'
        });
        
        // Close conversation info panel
        setShowConversationInfo(false);
        
        // Navigate back to conversation list
        window.dispatchEvent(new CustomEvent('conversations-updated'));
      } else {
        const errorData = await response.json();
        toast({
          title: 'Lỗi khi giải tán nhóm',
          description: errorData.error || 'Không thể giải tán nhóm',
          variant: 'destructive'
        });
      }
    } catch (error) {

      toast({
        title: 'Lỗi khi giải tán nhóm',
        variant: 'destructive'
      });
    }
  }

  // Handle disappearing messages
  function handleSetDisappearingTime(hours: number) {
    setDisappearingTime(hours);
    
    // Save to localStorage for persistence
    try {
      const saved = localStorage.getItem('disappearingMessages') || '{}';
      const disappearingMessages = JSON.parse(saved);
      if (hours === 0) {
        delete disappearingMessages[localConversation.id];
      } else {
        disappearingMessages[localConversation.id] = hours;
      }
      localStorage.setItem('disappearingMessages', JSON.stringify(disappearingMessages));
    } catch (error) {

    }

    // Apply disappearing timer to existing messages if enabled
    if (hours > 0) {
      const deleteAfterMs = hours * 60 * 60 * 1000; // Convert hours to milliseconds
      const now = Date.now();
      
      messages.forEach(message => {
        const messageAge = now - new Date(message.timestamp).getTime();
        const timeLeft = deleteAfterMs - messageAge;
        
        // Only set timer for messages that haven't exceeded the disappearing time
        if (timeLeft > 0) {
          setTimeout(async () => {
            try {
              // Remove from UI
              setMessages(prev => prev.filter(m => m.id !== message.id));
              
              // Remove from local storage
              await deleteMessage(message.id);
                          } catch (error) {

            }
          }, timeLeft);
        }
      });
    }
    
    if (socket && user) {
      socket.emit('disappearing-messages-updated', {
        conversationId: localConversation.id,
        userAddress: user.ethereumAddress,
        disappearingTime: hours
      });
    }
  }

  // Load disappearing messages setting on conversation change
  useEffect(() => {
    try {
      const saved = localStorage.getItem('disappearingMessages') || '{}';
      const disappearingMessages = JSON.parse(saved);
      const time = disappearingMessages[localConversation.id] || 0;
      setDisappearingTime(time);
    } catch (error) {

      setDisappearingTime(0);
    }
  }, [localConversation.id]);

  // Handle unfriend for direct conversations
  async function handleUnfriend() {
    if (!user || isGroup) return;
    
    const friendAddress = otherParticipant;
    if (!friendAddress) return;

    try {
      const response = await fetch(`/api/friends/${user.ethereumAddress}/${friendAddress}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        toast({
          title: 'Đã hủy kết bạn',
          description: `Đã hủy kết bạn với ${getDisplayName(friendAddress)}`
        });
        
        // Close conversation info panel
        setShowConversationInfo(false);
        
        // Navigate back to conversation list or refresh conversations
        window.dispatchEvent(new CustomEvent('conversations-updated'));
      } else {
        const errorData = await response.json();
        toast({
          title: 'Lỗi khi hủy kết bạn',
          description: errorData.error || 'Không thể hủy kết bạn',
          variant: 'destructive'
        });
      }
    } catch (error) {

      toast({
        title: 'Lỗi khi hủy kết bạn',
        variant: 'destructive'
      });
    }
  }



  return (
    <div className="flex h-full w-full overflow-hidden">
      <div className={cn(
        "flex flex-col transition-all duration-200 min-w-0",
        showConversationInfo ? "flex-1" : "w-full"
      )}>
        {/* Header */}
        <div className="sticky top-0 z-20 p-3 md:p-4 border-b flex items-center justify-between bg-background">
          <div className="flex items-center gap-3">
            {/* Mobile back button */}
            {onBackToList && (
              <Button
                size="icon"
                variant="ghost"
                onClick={onBackToList}
                className="lg:hidden"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
                </svg>
              </Button>
            )}
            <Avatar className="w-10 h-10">
              {isGroup ? (
                (localConversation as any).avatarDataUrl ? (
                  <AvatarImage src={(localConversation as any).avatarDataUrl} alt={getConversationTitle()} />
                ) : (
                  <AvatarFallback className="bg-primary/10 text-primary font-medium">
                    <Users className="w-5 h-5" />
                  </AvatarFallback>
                )
              ) : (
                <>
                  {getAvatarUrl(otherParticipant) && (
                    <AvatarImage src={getAvatarUrl(otherParticipant)} alt={getDisplayName(otherParticipant)} />
                  )}
                  <AvatarFallback className="bg-primary/10 text-primary font-medium">
                    {getDisplayName(otherParticipant).slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </>
              )}
            </Avatar>
            <div className="flex-1 min-w-0">
              <h2 className="font-semibold flex items-center gap-2 text-sm md:text-base">
                {getConversationTitle()}
                {isGroup ? (
                  <Users className="w-3 h-3 md:w-4 md:h-4 text-muted-foreground" />
                ) : (
                  <ShieldCheck className="w-3 h-3 md:w-4 md:h-4 text-green-500" />
                )}
              </h2>
              <p className="text-xs text-muted-foreground truncate flex items-center gap-2">
                {getConversationSubtitle()}
                {/* Connection status indicator */}
                {!socket?.connected && (
                  <span className="inline-flex items-center gap-1 text-red-500">
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                    </svg>
                    Mất kết nối
                  </span>
                )}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {/* Unlock session button */}
            {!isSessionUnlocked && (
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setShowUnlockDialog(true)}
                title="Mở khóa tin nhắn cũ"
                className="hover:bg-blue-50 hover:text-blue-600"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
                </svg>
              </Button>
            )}

            {/* Call buttons - chỉ hỗ trợ 1-1 call */}
            {!isGroup && (
              <>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => {
                    const remoteAddress = localConversation.participants.find(p => p !== user?.ethereumAddress);
                    const remoteProfile = remoteAddress ? participantProfiles.get(remoteAddress) : null;
                    if (remoteAddress) {
                      startCall(remoteAddress, 'audio', remoteProfile?.displayName);
                    }
                  }}
                  title="Gọi thoại"
                  className="hover:bg-green-50 hover:text-green-600"
                >
                  <Phone className="w-4 h-4" />
                </Button>
                
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => {
                    const remoteAddress = localConversation.participants.find(p => p !== user?.ethereumAddress);
                    const remoteProfile = remoteAddress ? participantProfiles.get(remoteAddress) : null;
                    if (remoteAddress) {
                      startCall(remoteAddress, 'video', remoteProfile?.displayName);
                    }
                  }}
                  title="Gọi video"
                  className="hover:bg-blue-50 hover:text-blue-600"
                >
                  <Video className="w-4 h-4" />
                </Button>
              </>
            )}
            
            {/* Debug Panel for Groups */}
            {isGroup && (
              <GroupDebugPanel conversation={localConversation} />
            )}
            
            <Button
              size="icon"
              variant="ghost"
              onClick={() => {
                setShowConversationInfo(!showConversationInfo);
                // Force sync disappearing time when opening panel
                if (!showConversationInfo) {
                }
              }}
              title="Thông tin hội thoại"
            >
              <Info className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-muted/30">
          <div className="space-y-4 p-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                  <ShieldCheck className="w-8 h-8 text-primary" />
                </div>
                <h3 className="font-medium mb-2">Mở đầu cuộc trò chuyện của bạn</h3>
              </div>
            ) : (
              messages.map((message) => {
              const isSent = message.senderAddress === user?.ethereumAddress;
              
              // Handle editing mode
              if (editingMessageId === message.id) {
                return (
                  <div key={message.id} className={cn('flex', isSent ? 'justify-end' : 'justify-start')}>
                    <div className="flex flex-col gap-2 w-full max-w-[60ch] bg-white dark:bg-gray-800 p-4 rounded-lg border">
                      <textarea
                        value={editingText}
                        onChange={(ev) => setEditingText(ev.target.value)}
                        className="w-full p-3 border rounded-lg resize-y bg-transparent text-current placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-blue-500"
                        rows={3}
                        placeholder="Chỉnh sửa tin nhắn..."
                      />
                      <div className="flex gap-2 justify-end">
                        <button 
                          onClick={cancelEdit} 
                          className="px-4 py-2 text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                        >
                          Hủy
                        </button>
                        <button 
                          onClick={() => saveEdit(message)} 
                          className="px-4 py-2 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                        >
                          Lưu
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={message.id}
                  data-message-id={message.id}
                  data-sender-address={message.senderAddress}
                  onClick={async () => {
                    // Handle click on encrypted message to unlock session
                    if ((message as any).isEncrypted && !isSessionUnlocked) {
                      setShowUnlockDialog(true);
                    }
                  }}
                  className={(message as any).isEncrypted ? 'cursor-pointer' : ''}
                >
                  <MessageBubble
                    message={message}
                    isSent={isSent}
                    showAvatar={!isSent || isGroup}
                    avatarUrl={getAvatarUrl(message.senderAddress)}
                    displayName={getDisplayName(message.senderAddress)}
                    conversationId={localConversation.id}
                    conversationType={localConversation.type as 'direct' | 'group'}
                    participants={localConversation.participants}
                    readReceipts={Array.from(readReceipts.values()).flat()}
                    onReply={() => {
                      setReplyTo(message);
                      setTimeout(() => inputRef.current?.focus(), 50);
                    }}
                    onCopy={() => {
                      const text = message.payloadType === 'file' ? 
                        (message.fileName || 'File') : 
                        (message?.ciphertext ?? '');
                      try { 
                        navigator.clipboard.writeText(text); 
                        toast({ title: 'Đã sao chép' }); 
                      } catch {}
                    }}
                    onForward={() => {
                      setForwardDialog({ open: true, message });
                    }}
                    onEdit={isSent ? () => startEdit(message) : undefined}
                    onDelete={isSent ? () => handleDeleteForEveryone(message) : undefined}
                    onDeleteForMe={() => handleDeleteForMe(message)}
                    onUnsend={isSent ? () => handleUnsend(message) : undefined}
                    onViewInfo={() => {
                      setMessageInfoDialog({ open: true, message });
                    }}
                    onSaveMedia={message.payloadType === 'file' ? () => downloadMessageFile(message) : undefined}
                    onReaction={(emoji) => toggleReaction(message.id, emoji)}
                    onOpenFile={(msg) => {
                      const fileData = (msg as any).fileData;
                      const fileMime = (msg as any).fileMime;
                      if (fileData) {
                        openDataInViewer(fileData, fileMime, msg.fileName ?? msg.fileCid ?? 'file');
                      } else if (msg.fileCid) {
                        openCidInViewer(msg.fileCid, msg.fileName ?? msg.fileCid ?? 'file');
                      }
                    }}
                  />
                </div>
              );
            }))}
            
            {/* Typing indicators */}
            {isGroup ? (
              // Group typing indicators
              (() => {
                const typingMembers = typingUsers.get(localConversation.id) || [];
                const activeTypers = typingMembers.filter(addr => addr !== user?.ethereumAddress);
                
                if (activeTypers.length === 0) return null;
                
                return (
                  <div className="flex items-end gap-2">
                    <Avatar className="w-8 h-8">
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">
                        <Users className="w-4 h-4" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="bg-card px-4 py-2 rounded-2xl rounded-tl-sm">
                      <div className="text-xs text-muted-foreground mb-1">
                        {activeTypers.length === 1 
                          ? `${getDisplayName(activeTypers[0])} đang nhập...`
                          : activeTypers.length === 2
                          ? `${getDisplayName(activeTypers[0])} và ${getDisplayName(activeTypers[1])} đang nhập...`
                          : `${getDisplayName(activeTypers[0])} và ${activeTypers.length - 1} người khác đang nhập...`
                        }
                      </div>
                      <div className="flex gap-1">
                        <span className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: '0ms' }}></span>
                        <span className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: '150ms' }}></span>
                        <span className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: '300ms' }}></span>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              // Direct chat typing indicator
              isTyping && (
                <div className="flex items-end gap-2">
                  <Avatar className="w-8 h-8">
                    {getAvatarUrl(otherParticipant) && (
                      <AvatarImage src={getAvatarUrl(otherParticipant)} alt={getDisplayName(otherParticipant)} />
                    )}
                    <AvatarFallback className="bg-primary/10 text-primary text-xs">
                      {getDisplayName(otherParticipant).slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="bg-card px-4 py-2 rounded-2xl rounded-tl-sm">
                    <div className="flex gap-1">
                      <span className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: '0ms' }}></span>
                      <span className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: '150ms' }}></span>
                      <span className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: '300ms' }}></span>
                    </div>
                  </div>
                </div>
              )
            )}

            
            <div ref={scrollRef} />
          </div>
        </div>

        <div ref={inputAreaRef} className="sticky bottom-0 z-20 p-3 md:p-4 border-t bg-background">
        <div className="flex flex-col gap-2 md:gap-3 relative">
          {replyTo && (
            <div className="flex items-start gap-2 mb-1">
              <div className="w-8 h-8" />
              <div className="flex items-center justify-between bg-card p-3 rounded-lg flex-1 max-w-[calc(100%-3rem)] shadow-sm border-l-4 border-primary/40">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs">
                    {(getDisplayName((replyTo as Message).senderAddress).slice(0,2) || '').toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{getDisplayName((replyTo as Message).senderAddress)}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {(((replyTo as any)?.fileCid) ? (((replyTo as any)?.fileMime || '').startsWith('video') ? '[Video]' : '[Hình ảnh]') : ((replyTo as any)?.ciphertext || '').split('\n')[0].slice(0,120))}
                    </div>
                  </div>
                </div>
                <button className="p-1 rounded hover:bg-muted flex-shrink-0" onClick={() => setReplyTo(null)} aria-label="Hủy trả lời">✕</button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1 md:gap-2">
            <Button size="icon" variant="ghost" onClick={() => fileInputRef.current?.click()} data-testid="button-attach-file" title="Gửi ảnh/video" className="h-10 w-10 md:h-auto md:w-auto">
              <Paperclip className="w-4 h-4 md:w-5 md:h-5" />
            </Button>
            <input ref={fileInputRef} type="file" accept="image/*,video/*" className="hidden" onChange={handleFilePick} data-testid="input-file-attach" />

            <Button 
              size="icon" 
              variant="ghost" 
              onClick={sendLike} 
              data-testid="button-like"
              title="Gửi like"
              disabled={isSending}
              className="h-10 w-10 md:h-auto md:w-auto"
            >
              <span aria-hidden className="text-lg force-text-emoji">👍</span>
            </Button>

            <Input ref={inputRef} value={inputValue} onChange={(e) => handleInputChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }} placeholder="Nhập tin nhắn…" className="flex-1" disabled={isSending} data-testid="input-message" />

            <Button size="icon" onClick={handleSend} disabled={!inputValue.trim() || isSending} data-testid="button-send-message">
              <Send className="w-5 h-5" />
            </Button>
          </div>
        </div>
        </div>
      </div>

      {/* Conversation Info Panel */}
      {showConversationInfo && (
        <div className="w-80 flex-shrink-0">
          <ConversationInfoPanel
          conversation={localConversation}
          messages={messages}
          onClose={() => setShowConversationInfo(false)}
          onPinConversation={handlePinConversation}
          onMuteConversation={handleMuteConversation}
          onDeleteHistory={handleDeleteHistory}
          onLeaveGroup={handleLeaveGroup}
          onAddMember={handleAddMember}
          onRemoveMember={handleRemoveMember}
          onTransferOwnership={handleTransferOwnership}
          onDisbandGroup={isGroup ? handleDisbandGroup : undefined}
          onUnfriend={!isGroup ? handleUnfriend : undefined}
          isPinned={(() => {
            try {
              const saved = localStorage.getItem('pinnedConversations');
              const pinned = saved ? new Set(JSON.parse(saved)) : new Set();
              return pinned.has(localConversation.id);
            } catch {
              return false;
            }
          })()}
          isMuted={(() => {
            try {
              const saved = localStorage.getItem('mutedConversations');
              const muted = saved ? new Set(JSON.parse(saved)) : new Set();
              return muted.has(localConversation.id);
            } catch {
              return false;
            }
          })()}
          disappearingTime={disappearingTime}
          onSetDisappearingTime={handleSetDisappearingTime}
          participantProfiles={participantProfiles}
          onlineUsers={onlineUsers}
          />
        </div>
      )}


      {/* Message Info Dialog */}
      <MessageInfoDialog
        open={messageInfoDialog.open}
        onOpenChange={(open) => setMessageInfoDialog({ open, message: null })}
        message={messageInfoDialog.message}
        getDisplayName={getDisplayName}
        getAvatarUrl={getAvatarUrl}
      />

      {/* Forward Message Dialog */}
      <ForwardMessageDialog
        open={forwardDialog.open}
        onOpenChange={(open) => setForwardDialog({ open, message: null })}
        message={forwardDialog.message}
        onForward={handleForwardMessage}
        getDisplayName={getDisplayName}
        getAvatarUrl={getAvatarUrl}
        currentUserId={user?.ethereumAddress || ''}
      />

      {/* Add Member Dialog */}
      {isGroup && (
        <AddMemberDialog
          open={showAddMemberDialog}
          onOpenChange={setShowAddMemberDialog}
          groupId={localConversation.id}
          currentMembers={localConversation.participants}
          onAddMembers={handleAddMembers}
        />
      )}

      {/* Edit Group Dialog */}
      {isGroup && (
        <EditGroupDialog
          open={showEditGroupDialog}
          onOpenChange={setShowEditGroupDialog}
          group={localConversation}
          onUpdateGroup={handleUpdateGroup}
        />
      )}
    </div>
  );
}
