import { useState, useEffect } from 'react';
import { Search, MessageSquarePlus, ShieldCheck, Circle, Users, Crown, Pin } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { Conversation, Message } from '@shared/schema';
import { getConversations, getConversation, getMessages, saveConversation, updateMessage, saveMessage, deleteConversation } from '@/lib/storage';
import { useToast } from '@/hooks/use-toast';
import { getConversations as getConversationsFromServer } from '@/lib/api';
import { getUserProfile } from '@/lib/userCache';
import { useAuth } from '@/contexts/AuthContext';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { truncateAddress } from '@/lib/crypto';
import { cn } from '@/lib/utils';

interface ConversationListProps {
  selectedConversationId: string | null;
  onSelectConversation: (conversationId: string | null) => void;
  onNewConversation: () => void;
  onNewGroup: () => void;
}

export function ConversationList({
  selectedConversationId,
  onSelectConversation,
  onNewConversation,
  onNewGroup,
}: ConversationListProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { socket, onlineUsers, typingUsers } = useWebSocket();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadCounts, setUnreadCounts] = useState<Map<string, number>>(new Map());
  const [participantProfiles, setParticipantProfiles] = useState<Map<string, { displayName: string; avatarDataUrl?: string }>>(new Map());
  const [pinnedConversations, setPinnedConversations] = useState<Set<string>>(new Set());
  const [mutedConversations, setMutedConversations] = useState<Set<string>>(new Set());

  useEffect(() => {
    loadConversations();
    
    // Load pinned conversations from localStorage
    try {
      const saved = localStorage.getItem('pinnedConversations');
      if (saved) {
        setPinnedConversations(new Set(JSON.parse(saved)));
      }
    } catch (error) {

    }
    
    // Load muted conversations from localStorage
    try {
      const saved = localStorage.getItem('mutedConversations');
      if (saved) {
        setMutedConversations(new Set(JSON.parse(saved)));
      }
    } catch (error) {

    }
  }, []);

  // Reload conversations when other parts of the app signal updates (e.g., deletion)
  useEffect(() => {
    const handler = () => {
      loadConversations();
    };
    window.addEventListener('conversations-updated', handler);
    return () => window.removeEventListener('conversations-updated', handler);
  }, [user, selectedConversationId]);

  // Listen for new messages globally so unread counts update even when ChatWindow isn't mounted
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = async (message: Message) => {
      try {
        // persist incoming message locally
        await saveMessage(message);

        // If the conversation record was removed locally (user deleted it), recreate it so messages appear
        try {
          const existing = await getConversation(message.conversationId);
          if (!existing) {
            const convo = {
              id: message.conversationId,
              type: 'direct',
              name: null,
              description: null,
              avatarCid: null,
              avatarDataUrl: null,
              participants: [message.senderAddress, user?.ethereumAddress || 'unknown'],
              admins: [],
              createdBy: message.senderAddress,
              lastMessageId: message.id,
              lastMessageAt: message.timestamp ? new Date(message.timestamp) : new Date(),
              createdAt: new Date(),
            };
            await saveConversation(convo as any);
          }
        } catch (e) {

        }

        // if message is from someone else and not the currently opened conversation, increment badge
        if (message.senderAddress !== user?.ethereumAddress && message.conversationId !== selectedConversationId) {
          setUnreadCounts(prev => {
            const next = new Map(prev);
            const prevCount = next.get(message.conversationId) || 0;
            next.set(message.conversationId, prevCount + 1);
            return next;
          });
        }

        // update conversations list (move conversation to top by reloading)
        const convos = await getConversations();
        setConversations(convos);
      } catch (e) {

      }
    };

    socket.on('new-message', handleNewMessage);
    
    socket.on('user-profile-updated', (data: { address: string; displayName?: string; avatarDataUrl?: string }) => {
      // Update profile in cache if this user is in any conversation
      setParticipantProfiles(prev => {
        const next = new Map(prev);
        if (next.has(data.address)) {
          next.set(data.address, {
            displayName: data.displayName || `User ${data.address.slice(0, 6)}`,
            avatarDataUrl: data.avatarDataUrl,
          });
        }
        return next;
      });
    });
    
    return () => {
      socket.off('new-message', handleNewMessage);
      socket.off('user-profile-updated');
    };
  }, [socket, selectedConversationId, user]);

  // When a conversation is selected, mark its incoming messages as read
  useEffect(() => {
    async function markSelectedAsRead() {
      if (!selectedConversationId || !user) return;
      try {
        const messages = await getMessages(selectedConversationId);
        let hadUnread = false;
        for (const m of messages) {
          if (!m.read && m.senderAddress !== user.ethereumAddress) {
            hadUnread = true;
            await updateMessage(m.id, { read: true });
          }
        }

        if (hadUnread) {
          // remove the unread count for this conversation
          const newCounts = new Map(unreadCounts);
          newCounts.delete(selectedConversationId);
          setUnreadCounts(newCounts);
        }
      } catch (e) {

      }
    }

    markSelectedAsRead();
  }, [selectedConversationId]);

  async function loadConversations() {
    // Try to sync conversations from server first
    try {
      if (user) {
        const remote = await getConversationsFromServer(user.ethereumAddress);
        if (Array.isArray(remote)) {
          for (const r of remote) {
            // normalize server conversation shape and persist locally
            await saveConversation({
              id: r.id,
              type: r.type,
              participants: r.participants,
              lastMessageId: r.lastMessageId ?? null,
              lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt) : null,
              createdAt: r.createdAt ? new Date(r.createdAt) : new Date(),
              name: (r as any).name || null,
              avatarCid: (r as any).avatarCid || null,
              avatarDataUrl: (r as any).avatarDataUrl || null,
              description: (r as any).description || null,
              admins: (r as any).admins || null,
              createdBy: (r as any).createdBy || '',
            });
          }
        }
      }
    } catch (e) {

    }

    const convos = await getConversations();
    setConversations(convos);

    // if the currently selected conversation was removed, switch to the next most-recent conversation
    if (selectedConversationId) {
      const exists = convos.some(c => c.id === selectedConversationId);
      if (!exists) {
        try {
          if (convos.length > 0) {
            onSelectConversation(convos[0].id);
          } else {
            onSelectConversation(null);
          }
        } catch {}
      }
    }

    const counts = new Map<string, number>();
    for (const convo of convos) {
      const messages = await getMessages(convo.id);
      const unread = messages.filter(m => !m.read && m.senderAddress !== user?.ethereumAddress).length;
      if (unread > 0) {
        counts.set(convo.id, unread);
      }
    }
    setUnreadCounts(counts);

    // Fetch profiles for all conversation participants
    const profiles = new Map<string, { displayName: string; avatarDataUrl?: string }>();
    for (const convo of convos) {
      const otherAddr = convo.participants.find(p => p !== user?.ethereumAddress) || convo.participants[0];
      try {
        const profile = await getUserProfile(otherAddr);
        profiles.set(otherAddr, profile);
      } catch (e) {
        profiles.set(otherAddr, { displayName: `User ${otherAddr.slice(0, 6)}` });
      }
    }
    setParticipantProfiles(profiles);
  }

  function getOtherParticipant(convo: Conversation): string {
    return convo.participants.find(p => p !== user?.ethereumAddress) || convo.participants[0];
  }

  function isUserOnline(address: string): boolean {
    return onlineUsers.has(address);
  }

  function getDisplayName(address: string): string {
    const profile = participantProfiles.get(address);
    if (profile) {
      return profile.displayName;
    }
    return `User ${address.slice(0, 6)}`;
  }

  function getConversationDisplayName(convo: Conversation): string {
    if (convo.type === 'group') {
      return (convo as any).name || 'Nhóm không tên';
    }
    const otherParticipant = getOtherParticipant(convo);
    return getDisplayName(otherParticipant);
  }

  function getConversationAvatar(convo: Conversation) {
    if (convo.type === 'group') {
      return (convo as any).avatarDataUrl;
    }
    const otherParticipant = getOtherParticipant(convo);
    return participantProfiles.get(otherParticipant)?.avatarDataUrl;
  }

  function getConversationSubtitle(convo: Conversation): string {
    if (convo.type === 'group') {
      const memberCount = convo.participants.length;
      return `${memberCount} thành viên`;
    }
    const otherParticipant = getOtherParticipant(convo);
    const isTyping = (typingUsers.get(convo.id) || []).includes(otherParticipant);
    if (isTyping) {
      return 'đang nhập...';
    }
    return truncateAddress(otherParticipant);
  }

  const filteredConversations = conversations.filter(convo => {
    if (!searchQuery) return true;
    
    if (convo.type === 'group') {
      const groupName = (convo as any).name || '';
      return groupName.toLowerCase().includes(searchQuery.toLowerCase());
    }
    
    const otherParticipant = getOtherParticipant(convo);
    const displayName = getDisplayName(otherParticipant);
    return displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
           otherParticipant.toLowerCase().includes(searchQuery.toLowerCase());
  });

  // Pin/Unpin conversation
  function togglePinConversation(conversationId: string) {
    setPinnedConversations(prev => {
      const next = new Set(prev);
      if (next.has(conversationId)) {
        next.delete(conversationId);
        toast({ title: 'Đã bỏ ghim cuộc trò chuyện' });
      } else {
        next.add(conversationId);
        toast({ title: 'Đã ghim cuộc trò chuyện' });
      }
      // Save to localStorage
      localStorage.setItem('pinnedConversations', JSON.stringify(Array.from(next)));
      return next;
    });
  }

  // Mute/Unmute conversation
  function toggleMuteConversation(conversationId: string) {
    setMutedConversations(prev => {
      const next = new Set(prev);
      if (next.has(conversationId)) {
        next.delete(conversationId);
        toast({ title: 'Đã bật thông báo' });
      } else {
        next.add(conversationId);
        toast({ title: 'Đã tắt thông báo' });
      }
      // Save to localStorage
      localStorage.setItem('mutedConversations', JSON.stringify(Array.from(next)));
      return next;
    });
  }

  // Sort conversations: pinned first, then by last message time
  const sortedConversations = [...filteredConversations].sort((a, b) => {
    const aPinned = pinnedConversations.has(a.id);
    const bPinned = pinnedConversations.has(b.id);
    
    if (aPinned && !bPinned) return -1;
    if (!aPinned && bPinned) return 1;
    
    // Both pinned or both not pinned, sort by last message time
    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    return bTime - aTime;
  });

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 md:p-4 space-y-3 md:space-y-4 border-b">
        <div className="flex items-center justify-between">
          <h2 className="text-base md:text-lg font-semibold">Tin nhắn</h2>
          <div className="flex gap-1">
            <Button
              size="icon"
              variant="ghost"
              onClick={onNewGroup}
              title="Tạo nhóm mới"
              data-testid="button-new-group"
            >
              <Users className="w-5 h-5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={onNewConversation}
              title="Cuộc trò chuyện mới"
              data-testid="button-new-conversation"
            >
              <MessageSquarePlus className="w-5 h-5" />
            </Button>
          </div>
        </div>
        
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Tìm cuộc trò chuyện..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search-conversations"
          />
        </div>
      </div>

      <ScrollArea className="flex-1 mobile-scroll">
        {sortedConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center p-4">
            <MessageSquarePlus className="w-12 h-12 text-muted-foreground mb-4" />
            <h3 className="font-medium mb-2">Chưa có cuộc trò chuyện nào</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Bắt đầu trò chuyện an toàn với người dùng khác
            </p>
            <Button onClick={onNewConversation} size="sm" data-testid="button-start-conversation">
              Tạo cuộc trò chuyện mới
            </Button>
          </div>
        ) : (
          <div className="pl-0 pr-2 py-2">
            {sortedConversations.map((convo) => {
              const isGroup = convo.type === 'group';
              const otherParticipant = isGroup ? '' : getOtherParticipant(convo);
              const isOnline = !isGroup && isUserOnline(otherParticipant);
              const unreadCount = unreadCounts.get(convo.id) || 0;
              const isTyping = !isGroup && (typingUsers.get(convo.id) || []).includes(otherParticipant);
              const isSelected = selectedConversationId === convo.id;
              const displayName = getConversationDisplayName(convo);
              const avatarUrl = getConversationAvatar(convo);
              const subtitle = getConversationSubtitle(convo);

              return (
                <div
                  key={convo.id}
                  onClick={() => onSelectConversation(convo.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') onSelectConversation(convo.id); }}
                  className={cn(
                    'w-full pl-1 pr-3 py-3 rounded-lg hover-elevate active-elevate-2 transition-colors text-left flex items-center',
                    isSelected && 'bg-accent'
                  )}
                  data-testid={`conversation-item-${convo.id}`}
                >
                  <div className="flex items-center gap-3 flex-1">
                    <div className="relative">
                      <Avatar className="w-12 h-12">
                        {avatarUrl && (
                          <AvatarImage 
                            src={avatarUrl} 
                            alt={displayName} 
                          />
                        )}
                        <AvatarFallback className="bg-primary/10 text-primary font-medium">
                          {isGroup ? (
                            <Users className="w-6 h-6" />
                          ) : (
                            displayName.slice(0, 2).toUpperCase()
                          )}
                        </AvatarFallback>
                      </Avatar>
                      {isOnline && !isGroup && (
                        <Circle className="absolute bottom-0 right-0 w-3 h-3 fill-status-online text-status-online border-2 border-background rounded-full" />
                      )}
                      {isGroup && (convo as any).createdBy === user?.ethereumAddress && (
                        <Crown className="absolute -top-1 -right-1 w-4 h-4 text-yellow-500 bg-background rounded-full p-0.5" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium truncate">
                          {displayName}
                        </span>
                        {pinnedConversations.has(convo.id) && <Pin className="w-3 h-3 text-primary flex-shrink-0" />}
                        {isGroup && <Users className="w-3 h-3 text-muted-foreground flex-shrink-0" />}
                        {!isGroup && <ShieldCheck className="w-3 h-3 text-primary flex-shrink-0" />}
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <p className="text-sm text-muted-foreground truncate flex-1">
                          {isTyping ? (
                            <span className="text-foreground italic">đang nhập...</span>
                          ) : (
                            <span className={isGroup ? '' : 'font-mono'}>{subtitle}</span>
                          )}
                        </p>
                        {unreadCount > 0 && (
                          <Badge variant="default" className="h-5 min-w-[20px] px-1.5">
                            {unreadCount}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* delete button removed per request */}
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
