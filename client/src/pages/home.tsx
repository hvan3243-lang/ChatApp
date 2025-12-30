import { useState, useEffect } from 'react';
import { Settings, Key, Shield, Wifi, WifiOff, MessageSquare, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConversationList } from '@/components/ConversationList';
import { ChatWindow } from '@/components/ChatWindow';
import { NewConversationDialog } from '@/components/NewConversationDialog';
import { CreateGroupDialog } from '@/components/CreateGroupDialog';
import { FileUploadDialog } from '@/components/FileUploadDialog';
import { KeyManagementDialog } from '@/components/KeyManagementDialog';
import { SettingsDialog } from '@/components/SettingsDialog';
import { FriendsDialog } from '@/components/FriendsDialog';
import { useAuth } from '@/contexts/AuthContext';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { useToast } from '@/hooks/use-toast';
import { getConversation, saveConversation } from '@/lib/storage';
import { createConversation } from '@/lib/api';
import { truncateAddress, generateConversationId } from '@/lib/crypto';
import type { Conversation, CreateGroupRequest } from '@shared/schema';

export default function Home() {
  const { user } = useAuth();
  const { isConnected, socket } = useWebSocket();
  const { toast } = useToast();
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [isNewConversationOpen, setIsNewConversationOpen] = useState(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [isFileUploadOpen, setIsFileUploadOpen] = useState(false);
  const [isKeyManagementOpen, setIsKeyManagementOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFriendsOpen, setIsFriendsOpen] = useState(false);
  const [pendingFriendRequests, setPendingFriendRequests] = useState<any[]>([]);
  const [showFriendRequestNotification, setShowFriendRequestNotification] = useState(false);

  useEffect(() => {
    if (selectedConversationId) {
      loadConversation(selectedConversationId);
    }
  }, [selectedConversationId]);

  // Debug: Check existing friend requests on mount
  useEffect(() => {
    const checkExistingRequests = async () => {
      try {
        const response = await fetch('/api/debug/friend-requests');
        if (response.ok) {
          const allRequests = await response.json();
        }
      } catch (error) {
      }
    };
    checkExistingRequests();
  }, []);

  // Listen for friend request events
  useEffect(() => {
    if (!socket) return;

    // Handle pending friend requests on connect
    socket.on('pending-friend-requests', (requests: any[]) => {
      // Transform to match new-friend-request format
      const transformedRequests = requests.map(req => ({
        id: req.id,
        fromAddress: req.requesterAddress,
        fromDisplayName: req.requesterProfile?.displayName || `User ${req.requesterAddress.slice(0, 6)}`,
        fromAvatarUrl: req.requesterProfile?.avatarDataUrl,
        createdAt: req.createdAt
      }));
      setPendingFriendRequests(transformedRequests);
      if (transformedRequests.length > 0) {
        setShowFriendRequestNotification(true);
      }
    });

    // Handle new friend request
    socket.on('new-friend-request', (request: any) => {
      setPendingFriendRequests(prev => {
        const updated = [...prev, request];
        return updated;
      });
      setShowFriendRequestNotification(true);
      
      // Show toast notification
      toast({
        title: 'Lời mời kết bạn mới',
        description: `${request.fromDisplayName || 'Ai đó'} muốn kết bạn với bạn`,
        action: (
          <Button 
            size="sm" 
            onClick={() => setIsFriendsOpen(true)}
            className="bg-blue-600 hover:bg-blue-700"
          >
            Xem
          </Button>
        ),
      });
    });

    // Handle friend request accepted
    socket.on('friend-request-accepted', (data: any) => {
      toast({
        title: 'Lời mời kết bạn được chấp nhận',
        description: `${data.fromDisplayName} đã chấp nhận lời mời kết bạn của bạn`,
      });
    });

    return () => {
      socket.off('pending-friend-requests');
      socket.off('new-friend-request');
      socket.off('friend-request-accepted');
    };
  }, [socket, toast]);

  async function loadConversation(id: string) {
    const convo = await getConversation(id);
    setSelectedConversation(convo || null);
  }

  function handleConversationCreated(conversationId: string) {
    setSelectedConversationId(conversationId);
  }

  async function handleCreateGroup(groupData: CreateGroupRequest) {
    try {
      // Generate consistent group ID using crypto hash
      const allParticipants = [...groupData.participants, user?.ethereumAddress || ''].sort();
      const groupId = `group_${await generateConversationId(allParticipants)}_${Date.now()}`;
      
      // Create group conversation
      const groupConversation: Conversation = {
        id: groupId,
        type: 'group',
        participants: allParticipants,
        lastMessageId: null,
        lastMessageAt: null,
        createdAt: new Date(),
        // Group-specific fields
        name: groupData.name,
        description: groupData.description,
        avatarDataUrl: groupData.avatarDataUrl,
        admins: [user?.ethereumAddress || ''], // Creator is admin
        createdBy: user?.ethereumAddress || '',
      } as any;

      // Save locally
      await saveConversation(groupConversation);
      
      // Send to server
      try {
        await createConversation({
          id: groupConversation.id,
          type: groupConversation.type,
          participants: groupConversation.participants,
          createdBy: user?.ethereumAddress || '',
          name: groupData.name,
          description: groupData.description,
          avatarDataUrl: groupData.avatarDataUrl,
          admins: [user?.ethereumAddress || ''],
          lastMessageId: null,
          lastMessageAt: null,
        });
      } catch (error) {

      }
      
      setSelectedConversationId(groupId);
      
      // Trigger conversations list refresh
      window.dispatchEvent(new CustomEvent('conversations-updated'));
    } catch (error) {

      throw error;
    }
  }

  function handleFileUploaded(cid: string, fileName: string, fileSize: string, mimeType: string) {
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <div className="w-full flex min-w-0 h-full overflow-hidden">
        {/* Mobile: Full width sidebar, Desktop: Fixed width sidebar */}
        <div className={`
          ${selectedConversationId ? 'hidden lg:flex' : 'flex'} 
          w-full lg:w-80 flex-shrink-0 border-r flex-col h-full mobile-scroll
        `}>
        <div className="p-4 border-b space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <MessageSquare className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <h1 className="font-semibold text-sm truncate">ChatApp</h1>
                <p className="text-xs text-muted-foreground font-mono truncate">
                  {user && truncateAddress(user.ethereumAddress)}
                </p>
              </div>
            </div>
            
            <div className="flex gap-1">
              <Button
                size="icon"
                variant="ghost"
                onClick={() => {
                  setIsFriendsOpen(true);
                  setShowFriendRequestNotification(false);
                }}
                title="Quản lý bạn bè"
                className="relative hover:bg-white/50 dark:hover:bg-slate-800/50"
              >
                <Users className="w-4 h-4" />
                {(() => {
                  return showFriendRequestNotification && pendingFriendRequests.length > 0;
                })() && (
                  <div className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 animate-pulse">
                    <span className="text-xs text-white font-bold">
                      {pendingFriendRequests.length > 9 ? '9+' : pendingFriendRequests.length}
                    </span>
                  </div>
                )}
              </Button>
              



              <Button
                size="icon"
                variant="ghost"
                onClick={() => setIsKeyManagementOpen(true)}
                data-testid="button-key-management"
              >
                <Key className="w-4 h-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setIsSettingsOpen(true)}
                data-testid="button-settings"
              >
                <Settings className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isConnected ? (
                <Badge variant="outline" className="gap-1.5 text-xs">
                <Wifi className="w-3 h-3 text-status-online" />
                Đã kết nối
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1.5 text-xs">
                <WifiOff className="w-3 h-3 text-status-offline" />
                Ngoại tuyến
              </Badge>
            )}
            <Badge variant="outline" className="gap-1.5 text-xs">
              <Shield className="w-3 h-3 text-primary" />
              E2EE đang hoạt động
            </Badge>
          </div>
        </div>

        <ConversationList
          selectedConversationId={selectedConversationId}
          onSelectConversation={setSelectedConversationId}
          onNewConversation={() => setIsNewConversationOpen(true)}
          onNewGroup={() => setIsCreateGroupOpen(true)}
        />
      </div>

        {/* Mobile: Full width chat, Desktop: Flex chat area */}
        <div className={`
          ${selectedConversationId ? 'flex' : 'hidden lg:flex'} 
          flex-1 flex-col h-full overflow-hidden min-w-0 mobile-scroll
        `}>
        {selectedConversation ? (
          <ChatWindow
            conversation={selectedConversation}
            onUploadFile={() => setIsFileUploadOpen(true)}
            onBackToList={() => setSelectedConversationId(null)}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center mb-6">
              <MessageSquare className="w-10 h-10 text-primary" />
            </div>
            <h2 className="text-2xl font-semibold mb-2">Chào mừng đến với ChatApp</h2>
            <p className="text-muted-foreground mb-6 max-w-md">
              Chọn một cuộc trò chuyện từ thanh bên hoặc bắt đầu cuộc trò chuyện mới để nhắn tin an toàn với mã hóa đầu cuối.
            </p>
            <div className="flex gap-3">
              <Button onClick={() => setIsNewConversationOpen(true)} data-testid="button-start-new-chat">
                Bắt đầu cuộc trò chuyện mới
              </Button>
              <Button variant="outline" onClick={() => setIsKeyManagementOpen(true)}>
                Quản lý khóa
              </Button>
            </div>
          </div>
        )}
      </div>

      <NewConversationDialog
        open={isNewConversationOpen}
        onOpenChange={setIsNewConversationOpen}
        onConversationCreated={handleConversationCreated}
      />

      <CreateGroupDialog
        open={isCreateGroupOpen}
        onOpenChange={setIsCreateGroupOpen}
        onCreateGroup={handleCreateGroup}
        currentUserId={user?.ethereumAddress || ''}
      />

      <FileUploadDialog
        open={isFileUploadOpen}
        onOpenChange={setIsFileUploadOpen}
        onFileUploaded={handleFileUploaded}
      />

      <KeyManagementDialog
        open={isKeyManagementOpen}
        onOpenChange={setIsKeyManagementOpen}
      />

      <SettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        onOpenKeyManagement={() => {
          setIsSettingsOpen(false);
          setIsKeyManagementOpen(true);
        }}
      />

      <FriendsDialog
        open={isFriendsOpen}
        onOpenChange={setIsFriendsOpen}
      />
      </div>
    </div>
  );
}
