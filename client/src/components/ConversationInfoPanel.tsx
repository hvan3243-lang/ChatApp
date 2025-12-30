import React, { useState, useEffect } from 'react';
import {
  Users,
  Settings,
  Pin,
  BellOff,
  Bell,
  Flag,
  Trash2,
  LogOut,
  Crown,
  UserPlus,
  UserX,
  FileText,
  Image,
  Video,
  Link,
  Star,
  MoreHorizontal,
  Download,
  Eye,
  Copy,
  Share2,
  X,
  Timer,
  Clock
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { Conversation, Message } from '@shared/schema';
import { useAuth } from '@/contexts/AuthContext';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { useConversationUnlock } from '../contexts/ConversationUnlockContext';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface ConversationInfoPanelProps {
  conversation: Conversation;
  messages: Message[];
  onClose: () => void;
  onPinConversation?: () => void;
  onMuteConversation?: () => void;
  onDeleteHistory?: () => void;
  onLeaveGroup?: () => void;
  onAddMember?: () => void;
  onRemoveMember?: (memberAddress: string) => void;
  onTransferOwnership?: (newOwnerAddress: string) => void;
  onDisbandGroup?: () => void;
  onUnfriend?: () => void;
  isPinned?: boolean;
  isMuted?: boolean;
  disappearingTime?: number; // Time in hours, 0 = disabled
  onSetDisappearingTime?: (hours: number) => void;
  participantProfiles?: Map<string, { displayName: string; avatarDataUrl?: string }>;
  onlineUsers?: Set<string>;
}

interface MediaFile {
  id: string;
  type: 'image' | 'video' | 'file';
  name: string;
  url: string;
  size?: string;
  timestamp: Date;
  sender: string;
  messageId: string;
}

interface SharedLink {
  id: string;
  url: string;
  title?: string;
  description?: string;
  timestamp: Date;
  sender: string;
  messageId: string;
}

export function ConversationInfoPanel({
  conversation,
  messages,
  onClose,
  onPinConversation,
  onMuteConversation,
  onDeleteHistory,
  onLeaveGroup,
  onAddMember,
  onRemoveMember,
  onTransferOwnership,
  onDisbandGroup,
  onUnfriend,
  isPinned = false,
  isMuted = false,
  disappearingTime: propDisappearingTime = 0,
  onSetDisappearingTime,
  participantProfiles = new Map(),
  onlineUsers = new Set()
}: ConversationInfoPanelProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('files');
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const [showDisbandDialog, setShowDisbandDialog] = useState(false);
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);
  const [sharedLinks, setSharedLinks] = useState<SharedLink[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<Message[]>([]);
  const [isFriend, setIsFriend] = useState<boolean>(false);
  const [isCheckingFriendship, setIsCheckingFriendship] = useState<boolean>(true);
  const [disappearingTime, setDisappearingTime] = useState<number>(propDisappearingTime); // 0 = off, time in hours
  
  // Use the most up-to-date value (prop takes priority)
  const currentDisappearingTime = propDisappearingTime !== undefined ? propDisappearingTime : disappearingTime;
  const [showDisappearingDialog, setShowDisappearingDialog] = useState(false);

  const isGroup = conversation.type === 'group';
  const isAdmin = isGroup && ((conversation as any).admins || []).includes(user?.ethereumAddress);
  const isOwner = isGroup && (conversation as any).createdBy === user?.ethereumAddress;

  // Get other participant for direct chat
  const otherParticipant = !isGroup 
    ? conversation.participants.find(p => p !== user?.ethereumAddress) || conversation.participants[0]
    : '';

  useEffect(() => {
    extractMediaAndLinks();
  }, [messages]);

  // Sync internal state with prop when it changes
  useEffect(() => {    setDisappearingTime(propDisappearingTime);
  }, [propDisappearingTime]);

  // Load disappearing time from localStorage on mount as fallback
  useEffect(() => {
    try {
      const saved = localStorage.getItem('disappearingMessages') || '{}';
      const disappearingMessages = JSON.parse(saved);
      const savedTime = disappearingMessages[conversation.id];
      if (savedTime !== undefined && propDisappearingTime === 0) {
        // If prop is 0 but localStorage has a value, use localStorage value
        setDisappearingTime(savedTime);
      }
    } catch (error) {

    }
  }, [conversation.id, propDisappearingTime]);

  // Check friendship status for direct chats
  useEffect(() => {
    if (!isGroup && otherParticipant && user?.ethereumAddress) {
      // For now, assume all direct conversations are with friends
      // TODO: Implement proper friendship API
      setIsFriend(true);
      setIsCheckingFriendship(false);
    }
  }, [isGroup, otherParticipant, user?.ethereumAddress]);

  async function checkFriendshipStatus() {
    if (!otherParticipant || !user?.ethereumAddress) return;
    
    setIsCheckingFriendship(true);
    try {
      // Check if they are friends by calling the API
      const response = await fetch(`/api/friends/${user.ethereumAddress}/${otherParticipant}`);
      
      // Check if response is actually JSON
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        // Not a JSON response (probably HTML 404), assume not friends
        setIsFriend(false);
        return;
      }
      
      if (response.ok) {
        const friendData = await response.json();
        setIsFriend(friendData.status === 'accepted');
      } else if (response.status === 404) {
        // Not friends
        setIsFriend(false);
      } else {
        // Error - assume not friends for safety
        setIsFriend(false);
      }
    } catch (error) {

      // On error, assume not friends for safety
      setIsFriend(false);
    } finally {
      setIsCheckingFriendship(false);
    }
  }

  async function handleAddFriend() {
    if (!otherParticipant || !user?.ethereumAddress) return;
    
    try {
      const response = await fetch('/api/friends/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromAddress: user.ethereumAddress,
          toAddress: otherParticipant
        })
      });

      // Check if response is JSON
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        // API not implemented yet
        toast({
          title: 'Tính năng kết bạn',
          description: 'Tính năng này sẽ được thêm trong phiên bản sau',
          variant: 'default'
        });
        return;
      }

      if (response.ok) {
        const result = await response.json();
        toast({
          title: 'Đã gửi lời mời kết bạn',
          description: 'Đang chờ đối phương chấp nhận'
        });
        // Refresh friendship status
        checkFriendshipStatus();
      } else {
        const errorData = await response.json();
        toast({
          title: 'Lỗi khi gửi lời mời kết bạn',
          description: errorData.error || 'Không thể gửi lời mời',
          variant: 'destructive'
        });
      }
    } catch (error) {

      toast({
        title: 'Tính năng kết bạn',
        description: 'Tính năng này sẽ được thêm trong phiên bản sau',
      });
    }
  }

  function handleDisappearingTimeChange(hours: number) {
    setDisappearingTime(hours);
    onSetDisappearingTime?.(hours);
    setShowDisappearingDialog(false);
    
    if (hours === 0) {
      toast({
        title: 'Đã tắt tin nhắn tự xóa',
        description: 'Tin nhắn sẽ không tự động xóa nữa'
      });
    } else {
      const timeText = hours === 1/60 ? '1 phút' : 
        hours === 24 ? '24 giờ' : 
        hours === 168 ? '7 ngày' : 
        hours < 1 ? `${Math.round(hours * 60)} phút` :
        `${hours} giờ`;
      toast({
        title: 'Đã bật tin nhắn tự xóa',
        description: `Tin nhắn mới sẽ tự xóa sau ${timeText}`
      });
    }
  }

  function getDisappearingTimeText(hours: number): string {
    if (hours === 0) return 'Tắt';
    if (hours === 1/60) return '1 phút'; // 1/60 hour = 1 minute
    if (hours === 24) return '24 giờ';
    if (hours === 168) return '7 ngày';
    return `${hours} giờ`;
  }

  function extractMediaAndLinks() {
    const files: MediaFile[] = [];
    const links: SharedLink[] = [];
    const pinned: Message[] = [];

    messages.forEach(message => {
      // Extract media files
      if (message.payloadType === 'file' && message.fileCid) {
        const fileType = getFileType(message.fileName || '', (message as any).fileMime || '');
        files.push({
          id: message.id,
          type: fileType,
          name: message.fileName || 'Unknown file',
          url: (message as any).fileData || `/api/files/${message.fileCid}`,
          size: message.fileSize || undefined,
          timestamp: new Date(message.timestamp),
          sender: message.senderAddress,
          messageId: message.id
        });
      }

      // Extract links from text messages
      if (message.payloadType === 'text') {
        const text = (message as any).decrypted || message.ciphertext || '';
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        const urls = text.match(urlRegex);
        
        if (urls) {
          urls.forEach((url: string, index: number) => {
            links.push({
              id: `${message.id}-${index}`,
              url,
              title: extractDomain(url),
              timestamp: new Date(message.timestamp),
              sender: message.senderAddress,
              messageId: message.id
            });
          });
        }
      }

      // Extract pinned messages
      if ((message as any).pinned) {
        pinned.push(message);
      }
    });

    setMediaFiles(files.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()));
    setSharedLinks(links.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()));
    setPinnedMessages(pinned.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()));
  }

  function getFileType(fileName: string, mimeType: string): 'image' | 'video' | 'file' {
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('video/')) return 'video';
    return 'file';
  }

  function extractDomain(url: string): string {
    try {
      return new URL(url).hostname;
    } catch {
      return url;
    }
  }

  function getDisplayName(address: string): string {
    if (address === user?.ethereumAddress) {
      return user?.displayName || `User ${address.slice(0, 6)}`;
    }
    const profile = participantProfiles.get(address);
    return profile?.displayName || `User ${address.slice(0, 6)}`;
  }

  function getAvatarUrl(address: string): string | undefined {
    if (address === user?.ethereumAddress) {
      return undefined; // Could add user avatar here
    }
    return participantProfiles.get(address)?.avatarDataUrl;
  }

  function isOnline(address: string): boolean {
    return onlineUsers.has(address);
  }

  function handleDeleteHistory() {
    setShowDeleteDialog(false);
    onDeleteHistory?.();
    toast({ title: 'Đã xóa lịch sử trò chuyện' });
  }

  function handleLeaveGroup() {
    setShowLeaveDialog(false);
    onLeaveGroup?.();
    toast({ title: 'Đã rời khỏi nhóm' });
  }

  function handleDisbandGroup() {
    setShowDisbandDialog(false);
    onDisbandGroup?.();
    toast({ title: 'Đã giải tán nhóm' });
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    toast({ title: 'Đã sao chép' });
  }

  function downloadFile(file: MediaFile) {
    const link = document.createElement('a');
    link.href = file.url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function openFile(file: MediaFile) {
    window.open(file.url, '_blank');
  }

  const conversationTitle = isGroup 
    ? (conversation as any).name || 'Nhóm không tên'
    : getDisplayName(otherParticipant);

  const conversationAvatar = isGroup 
    ? (conversation as any).avatarDataUrl
    : getAvatarUrl(otherParticipant);

  const onlineStatus = !isGroup && isOnline(otherParticipant);

  return (
    <div className="w-full bg-background border-l flex flex-col h-full mobile-scroll">
      {/* Header */}
      <div className="p-3 md:p-4 border-b bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          <div className="w-6 h-6 md:w-8 md:h-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
            <Users className="w-3 h-3 md:w-4 md:h-4 text-white" />
          </div>
          <h2 className="font-semibold text-sm md:text-lg truncate">Thông tin hội thoại</h2>
        </div>
        <Button size="icon" variant="ghost" onClick={onClose} className="hover:bg-white/50 dark:hover:bg-slate-800/50 flex-shrink-0">
          <X className="w-4 h-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1 mobile-scroll">
        <div className="p-3 md:p-4 space-y-4 md:space-y-6">
          {/* Profile Section */}
          <div className="text-center space-y-3 md:space-y-4">
            <div className="relative inline-block">
              <div className="relative">
                <Avatar className="w-16 h-16 md:w-24 md:h-24 border-2 md:border-4 border-white dark:border-slate-800 shadow-lg">
                  {conversationAvatar && (
                    <AvatarImage src={conversationAvatar} alt={conversationTitle} />
                  )}
                  <AvatarFallback className="bg-gradient-to-br from-blue-500 to-purple-600 text-white text-sm md:text-xl font-semibold">
                    {isGroup ? (
                      <Users className="w-6 h-6 md:w-10 md:h-10" />
                    ) : (
                      conversationTitle.slice(0, 2).toUpperCase()
                    )}
                  </AvatarFallback>
                </Avatar>
                {!isGroup && onlineStatus && (
                  <div className="absolute -bottom-0.5 -right-0.5 md:-bottom-1 md:-right-1 w-4 h-4 md:w-7 md:h-7 bg-green-500 rounded-full border-2 md:border-4 border-white dark:border-slate-800 flex items-center justify-center">
                    <div className="w-2 h-2 md:w-3 md:h-3 bg-white rounded-full"></div>
                  </div>
                )}
              </div>
            </div>
            
            <div className="space-y-1 md:space-y-2">
              <h3 className="font-bold text-lg md:text-xl break-words px-2">{conversationTitle}</h3>
              {!isGroup && (
                <div className="flex items-center justify-center gap-2">
                  <div className={cn(
                    "w-2 h-2 rounded-full flex-shrink-0",
                    onlineStatus ? "bg-green-500" : "bg-gray-400"
                  )}></div>
                  <p className="text-xs md:text-sm text-muted-foreground">
                    {onlineStatus ? 'Đang hoạt động' : 'Không hoạt động'}
                  </p>
                </div>
              )}
              {isGroup && (
                <div className="flex items-center justify-center gap-2">
                  <Users className="w-4 h-4 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    {conversation.participants.length} thành viên
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Conversation Settings */}
          <div className="space-y-2">
            <h4 className="font-medium text-xs md:text-sm">Tùy chỉnh hội thoại</h4>
            
            <Button
              variant="ghost"
              className="w-full justify-start h-auto py-2 px-3"
              onClick={onPinConversation}
            >
              <Pin className={cn("w-3 h-3 md:w-4 md:h-4 mr-2 md:mr-3 flex-shrink-0", isPinned && "text-primary")} />
              <span className="text-xs md:text-sm truncate">{isPinned ? 'Bỏ ghim hội thoại' : 'Ghim hội thoại'}</span>
            </Button>

            <Button
              variant="ghost"
              className="w-full justify-start h-auto py-2 px-3"
              onClick={onMuteConversation}
            >
              {isMuted ? (
                <Bell className="w-3 h-3 md:w-4 md:h-4 mr-2 md:mr-3 flex-shrink-0" />
              ) : (
                <BellOff className="w-3 h-3 md:w-4 md:h-4 mr-2 md:mr-3 flex-shrink-0" />
              )}
              <span className="text-xs md:text-sm truncate">{isMuted ? 'Bật thông báo' : 'Tắt thông báo'}</span>
            </Button>

            <Button
              variant="ghost"
              className="w-full justify-start hover:bg-blue-50 dark:hover:bg-blue-900/20 h-auto py-2 px-3"
              onClick={() => setShowDisappearingDialog(true)}
            >
              <div className="flex items-center justify-center w-6 h-6 md:w-8 md:h-8 rounded-lg bg-blue-100 dark:bg-blue-900/40 mr-2 md:mr-3 flex-shrink-0">
                <Timer className="w-3 h-3 md:w-4 md:h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="flex-1 text-left min-w-0">
                <p className="font-medium text-xs md:text-sm truncate">Tin nhắn tự xóa</p>
                <p className="text-xs text-muted-foreground truncate">
                  {getDisappearingTimeText(currentDisappearingTime)}
                </p>
              </div>
            </Button>

            <Button
              variant="ghost"
              className="w-full justify-start text-destructive hover:text-destructive h-auto py-2 px-3"
              onClick={() => setShowDeleteDialog(true)}
            >
              <Trash2 className="w-3 h-3 md:w-4 md:h-4 mr-2 md:mr-3 flex-shrink-0" />
              <span className="text-xs md:text-sm truncate">Xóa lịch sử trò chuyện</span>
            </Button>

            {/* Add friend button - show if not friends yet */}
            {!isGroup && !isFriend && !isCheckingFriendship && (
              <Button
                variant="ghost"
                className="w-full justify-start text-primary hover:text-primary"
                onClick={() => handleAddFriend()}
              >
                <UserPlus className="w-4 h-4 mr-3" />
                Kết bạn
              </Button>
            )}
          </div>

          {/* Group Members */}
          {isGroup && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-medium text-sm">Thành viên nhóm</h4>
                {isAdmin && (
                  <Button size="sm" variant="outline" onClick={onAddMember}>
                    <UserPlus className="w-4 h-4 mr-1" />
                    Thêm
                  </Button>
                )}
              </div>

              <div className="space-y-2">
                {conversation.participants.map((address) => {
                  const isCurrentUser = address === user?.ethereumAddress;
                  const isMemberAdmin = ((conversation as any).admins || []).includes(address);
                  const isMemberOwner = (conversation as any).createdBy === address;
                  
                  return (
                    <div key={address} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50">
                      <div className="relative">
                        <Avatar className="w-10 h-10">
                          {getAvatarUrl(address) && (
                            <AvatarImage src={getAvatarUrl(address)} alt={getDisplayName(address)} />
                          )}
                          <AvatarFallback className="bg-primary/10 text-primary text-xs">
                            {getDisplayName(address).slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        {isOnline(address) && (
                          <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-background" />
                        )}
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm truncate">
                            {getDisplayName(address)}
                            {isCurrentUser && ' (Bạn)'}
                          </span>
                          {isMemberOwner && (
                            <Crown className="w-3 h-3 text-yellow-500" />
                          )}
                          {isMemberAdmin && !isMemberOwner && (
                            <Badge variant="secondary" className="text-xs">Admin</Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {isOnline(address) ? 'Đang hoạt động' : 'Không hoạt động'}
                        </div>
                      </div>

                      {isAdmin && !isCurrentUser && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="w-8 h-8">
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {isOwner && !isMemberAdmin && (
                              <DropdownMenuItem onClick={() => {}}>
                                <Crown className="w-4 h-4 mr-2" />
                                Làm admin
                              </DropdownMenuItem>
                            )}
                            {isOwner && isMemberAdmin && !isMemberOwner && (
                              <DropdownMenuItem onClick={() => {}}>
                                Gỡ quyền admin
                              </DropdownMenuItem>
                            )}
                            {isOwner && (
                              <DropdownMenuItem onClick={() => onTransferOwnership?.(address)}>
                                <Crown className="w-4 h-4 mr-2" />
                                Chuyển quyền trưởng nhóm
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem 
                              onClick={() => onRemoveMember?.(address)}
                              className="text-destructive"
                            >
                              Xóa khỏi nhóm
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  );
                })}
              </div>

              {isGroup && (
                <>
                  {/* Nút giải tán nhóm - chỉ trưởng nhóm */}
                  {isOwner && (
                    <Button
                      variant="ghost"
                      className="w-full justify-start text-destructive hover:text-destructive"
                      onClick={() => setShowDisbandDialog(true)}
                    >
                      <Trash2 className="w-4 h-4 mr-3" />
                      Giải tán nhóm
                    </Button>
                  )}
                  
                  {/* Nút rời nhóm - tất cả thành viên */}
                  <Button
                    variant="ghost"
                    className="w-full justify-start text-destructive hover:text-destructive"
                    onClick={() => setShowLeaveDialog(true)}
                  >
                    <LogOut className="w-4 h-4 mr-3" />
                    Rời nhóm
                  </Button>
                </>
              )}
            </div>
          )}

          {/* Media and Files */}
          <div className="space-y-3">
            <h4 className="font-medium text-sm">File và dữ liệu</h4>
            
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="files" className="text-xs">
                  <FileText className="w-3 h-3 mr-1" />
                  File
                </TabsTrigger>
                <TabsTrigger value="images" className="text-xs">
                  <Image className="w-3 h-3 mr-1" />
                  Ảnh
                </TabsTrigger>
                <TabsTrigger value="videos" className="text-xs">
                  <Video className="w-3 h-3 mr-1" />
                  Video
                </TabsTrigger>
                <TabsTrigger value="links" className="text-xs">
                  <Link className="w-3 h-3 mr-1" />
                  Link
                </TabsTrigger>
              </TabsList>

              <TabsContent value="files" className="space-y-2">
                {mediaFiles.filter(f => f.type === 'file').length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Chưa có file nào
                  </p>
                ) : (
                  mediaFiles.filter(f => f.type === 'file').map((file) => (
                    <div key={file.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50">
                      <FileText className="w-8 h-8 text-blue-500" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{file.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {getDisplayName(file.sender)} • {format(file.timestamp, 'dd/MM/yyyy')}
                        </p>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="ghost" className="w-8 h-8">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openFile(file)}>
                            <Eye className="w-4 h-4 mr-2" />
                            Xem
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => downloadFile(file)}>
                            <Download className="w-4 h-4 mr-2" />
                            Tải xuống
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="images" className="space-y-2">
                {mediaFiles.filter(f => f.type === 'image').length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Chưa có ảnh nào
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {mediaFiles.filter(f => f.type === 'image').map((file) => (
                      <div key={file.id} className="relative group cursor-pointer" onClick={() => openFile(file)}>
                        <img
                          src={file.url}
                          alt={file.name}
                          className="w-full h-20 object-cover rounded-lg"
                        />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                          <Eye className="w-4 h-4 text-white" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="videos" className="space-y-2">
                {mediaFiles.filter(f => f.type === 'video').length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Chưa có video nào
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {mediaFiles.filter(f => f.type === 'video').map((file) => (
                      <div key={file.id} className="relative group cursor-pointer" onClick={() => openFile(file)}>
                        <div className="w-full h-20 bg-gray-200 rounded-lg flex items-center justify-center">
                          <Video className="w-6 h-6 text-gray-500" />
                        </div>
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                          <Eye className="w-4 h-4 text-white" />
                        </div>
                        <p className="text-xs mt-1 truncate">{file.name}</p>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="links" className="space-y-2">
                {sharedLinks.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Chưa có link nào
                  </p>
                ) : (
                  sharedLinks.map((link) => (
                    <div key={link.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50">
                      <Link className="w-8 h-8 text-blue-500" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{link.title}</p>
                        <p className="text-xs text-muted-foreground truncate">{link.url}</p>
                        <p className="text-xs text-muted-foreground">
                          {getDisplayName(link.sender)} • {format(link.timestamp, 'dd/MM/yyyy')}
                        </p>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="ghost" className="w-8 h-8">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => window.open(link.url, '_blank')}>
                            <Eye className="w-4 h-4 mr-2" />
                            Mở link
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => copyToClipboard(link.url)}>
                            <Copy className="w-4 h-4 mr-2" />
                            Sao chép
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigator.share?.({ url: link.url })}>
                            <Share2 className="w-4 h-4 mr-2" />
                            Chia sẻ
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  ))
                )}
              </TabsContent>
            </Tabs>
          </div>

          {/* Pinned Messages */}
          {pinnedMessages.length > 0 && (
            <div className="space-y-3">
              <h4 className="font-medium text-sm flex items-center gap-2">
                <Star className="w-4 h-4 text-yellow-500" />
                Tin nhắn ghim
              </h4>
              <div className="space-y-2">
                {pinnedMessages.map((message) => (
                  <div key={message.id} className="p-3 bg-muted/50 rounded-lg">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-medium">{getDisplayName(message.senderAddress)}</span>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(message.timestamp), 'dd/MM/yyyy HH:mm')}
                      </span>
                    </div>
                    <p className="text-sm">
                      {message.payloadType === 'file' 
                        ? `📎 ${message.fileName || 'File'}`
                        : ((message as any).decrypted || message.ciphertext || '').slice(0, 100)
                      }
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Delete History Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa lịch sử trò chuyện</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc chắn muốn xóa toàn bộ lịch sử trò chuyện? Hành động này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteHistory} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Disband Group Dialog */}
      <AlertDialog open={showDisbandDialog} onOpenChange={setShowDisbandDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Giải tán nhóm</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc chắn muốn giải tán nhóm này? Tất cả thành viên sẽ bị xóa khỏi nhóm và nhóm sẽ bị xóa vĩnh viễn. Hành động này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={handleDisbandGroup} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Giải tán nhóm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Leave Group Dialog */}
      <AlertDialog open={showLeaveDialog} onOpenChange={setShowLeaveDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rời nhóm</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc chắn muốn rời khỏi nhóm này? Bạn sẽ không thể nhận tin nhắn từ nhóm nữa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={handleLeaveGroup} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Rời nhóm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Disappearing Messages Dialog */}
      <AlertDialog open={showDisappearingDialog} onOpenChange={setShowDisappearingDialog}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader className="text-center space-y-4">
            <div className="flex items-center justify-center w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-blue-500 to-purple-600">
              <Timer className="w-8 h-8 text-white" />
            </div>
            <div>
              <AlertDialogTitle className="text-xl">Tin nhắn tự xóa</AlertDialogTitle>
              <AlertDialogDescription className="text-base mt-2">
                Chọn thời gian tin nhắn mới sẽ tự động xóa sau khi được gửi
              </AlertDialogDescription>
            </div>
          </AlertDialogHeader>
          
          <div className="space-y-3 py-6">
            <Button
              variant={currentDisappearingTime === 0 ? "default" : "outline"}
              className={cn(
                "w-full justify-start h-14 text-left",
                currentDisappearingTime === 0 && "bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700"
              )}
              onClick={() => handleDisappearingTimeChange(0)}
            >
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-red-100 dark:bg-red-900/40 mr-4">
                <X className="w-5 h-5 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <p className="font-medium">Tắt</p>
                <p className="text-xs opacity-70">Tin nhắn không tự xóa</p>
              </div>
            </Button>
            
            <Button
              variant={currentDisappearingTime === 1/60 ? "default" : "outline"}
              className={cn(
                "w-full justify-start h-14 text-left",
                currentDisappearingTime === 1/60 && "bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700"
              )}
              onClick={() => handleDisappearingTimeChange(1/60)}
            >
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-orange-100 dark:bg-orange-900/40 mr-4">
                <Timer className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              </div>
              <div>
                <p className="font-medium">1 phút</p>
                <p className="text-xs opacity-70">Xóa nhanh cho tin nhắn nhạy cảm</p>
              </div>
            </Button>
            
            <Button
              variant={currentDisappearingTime === 24 ? "default" : "outline"}
              className={cn(
                "w-full justify-start h-14 text-left",
                currentDisappearingTime === 24 && "bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700"
              )}
              onClick={() => handleDisappearingTimeChange(24)}
            >
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/40 mr-4">
                <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <p className="font-medium">24 giờ</p>
                <p className="text-xs opacity-70">Phù hợp cho tin nhắn hàng ngày</p>
              </div>
            </Button>
            
            <Button
              variant={currentDisappearingTime === 168 ? "default" : "outline"}
              className={cn(
                "w-full justify-start h-14 text-left",
                currentDisappearingTime === 168 && "bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700"
              )}
              onClick={() => handleDisappearingTimeChange(168)}
            >
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-green-100 dark:bg-green-900/40 mr-4">
                <Clock className="w-5 h-5 text-green-600 dark:text-green-400" />
              </div>
              <div>
                <p className="font-medium">7 ngày</p>
                <p className="text-xs opacity-70">Lưu trữ lâu dài hơn</p>
              </div>
            </Button>
          </div>
          
          <AlertDialogFooter>
            <AlertDialogCancel className="w-full">Hủy</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
