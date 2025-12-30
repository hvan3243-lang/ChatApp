import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  UserPlus,
  Users,
  Clock,
  Check,
  X,
  Search,
  UserCheck,
  UserX,
  Copy,
  Clipboard
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { useToast } from '@/hooks/use-toast';
import type { FriendRequest, FriendProfile } from '@shared/schema';
import { cn } from '@/lib/utils';

interface FriendsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FriendsDialog({ open, onOpenChange }: FriendsDialogProps) {
  const { user } = useAuth();
  const { socket, onlineUsers } = useWebSocket();
  const { toast } = useToast();
  
  const [activeTab, setActiveTab] = useState('friends');
  const [addressInput, setAddressInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [sentRequests, setSentRequests] = useState<FriendRequest[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showUnfriendDialog, setShowUnfriendDialog] = useState<{ open: boolean; friend: FriendProfile | null }>({ open: false, friend: null });

  useEffect(() => {
    if (open) {
      loadFriends();
      loadFriendRequests();
    } else {
      // Reset states when dialog closes
      setAddressInput('');
      setSearchQuery('');
      setSearchResults([]);
      setActiveTab('friends');
    }
  }, [open]);

  // Reload friend requests when switching to requests tab
  useEffect(() => {
    if (open && activeTab === 'requests') {
      loadFriendRequests();
    }
  }, [activeTab, open]);

  useEffect(() => {
    if (!socket) return;

    socket.on('new-friend-request', (request: any) => {
      setFriendRequests(prev => [request, ...prev]);
      toast({
        title: 'Lời mời kết bạn mới',
        description: `${request.fromDisplayName || 'Người dùng'} muốn kết bạn với bạn`
      });
    });

    socket.on('friend-request-accepted', (data: { friendAddress: string; friendProfile: any }) => {
      setFriends(prev => [...prev, {
        address: data.friendAddress,
        displayName: data.friendProfile.displayName,
        avatarDataUrl: data.friendProfile.avatarDataUrl,
        isOnline: onlineUsers.has(data.friendAddress),
        friendshipDate: new Date()
      }]);
      
      // Remove from sent requests
      setSentRequests(prev => prev.filter(req => req.addresseeAddress !== data.friendAddress));
      
      toast({
        title: 'Kết bạn thành công',
        description: `${data.friendProfile.displayName} đã chấp nhận lời mời kết bạn`
      });
    });

    socket.on('friend-request-declined', (data: { friendAddress: string }) => {
      setSentRequests(prev => prev.filter(req => req.addresseeAddress !== data.friendAddress));
      toast({
        title: 'Lời mời bị từ chối',
        description: 'Lời mời kết bạn đã bị từ chối'
      });
    });

    socket.on('friendship-ended', (data: { friendAddress: string; endedBy: string }) => {
      setFriends(prev => prev.filter(friend => friend.address !== data.friendAddress));
      
      if (data.endedBy === user?.ethereumAddress) {
        toast({
          title: 'Đã hủy kết bạn',
          description: 'Bạn đã hủy kết bạn thành công'
        });
      } else {
        const friendProfile = friends.find(f => f.address === data.endedBy);
        toast({
          title: 'Kết bạn đã bị hủy',
          description: `${friendProfile?.displayName || 'Người dùng'} đã hủy kết bạn với bạn`
        });
      }
    });

    // Handle pending friend requests when connecting
    socket.on('pending-friend-requests', (pendingRequests: FriendRequest[]) => {
      if (pendingRequests.length > 0) {
        setFriendRequests(prev => {
          // Merge with existing requests, avoid duplicates
          const existingIds = new Set(prev.map(req => req.id));
          const newRequests = pendingRequests.filter(req => !existingIds.has(req.id));
          return [...prev, ...newRequests];
        });
        
        if (pendingRequests.length === 1) {
          toast({
            title: 'Lời mời kết bạn đang chờ',
            description: `Bạn có 1 lời mời kết bạn chưa xử lý`
          });
        } else {
          toast({
            title: 'Lời mời kết bạn đang chờ',
            description: `Bạn có ${pendingRequests.length} lời mời kết bạn chưa xử lý`
          });
        }
      }
    });

    return () => {
      socket.off('new-friend-request');
      socket.off('friend-request-accepted');
      socket.off('friend-request-declined');
      socket.off('pending-friend-requests');
      socket.off('friendship-ended');
    };
  }, [socket, onlineUsers, toast]);

  async function loadFriends() {
    try {
      const response = await fetch(`/api/friends/${user?.ethereumAddress}`);
      if (response.ok) {
        const friendsData = await response.json();
        setFriends(friendsData.map((friend: any) => ({
          ...friend,
          isOnline: onlineUsers.has(friend.address)
        })));
      }
    } catch (error) {

    }
  }

  async function loadFriendRequests() {
    try {
      const response = await fetch(`/api/friend-requests/${user?.ethereumAddress}`);
      if (response.ok) {
        const data = await response.json();
        setFriendRequests(data.received || []);
        setSentRequests(data.sent || []);
      } else {

      }
    } catch (error) {

    }
  }

  async function searchUsers() {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const response = await fetch(`/api/users/search?q=${encodeURIComponent(searchQuery)}`);
      if (response.ok) {
        const results = await response.json();
        // Filter out current user and existing friends
        const filteredResults = results.filter((user: any) => 
          user.ethereumAddress !== user?.ethereumAddress &&
          !friends.some(friend => friend.address === user.ethereumAddress)
        );
        setSearchResults(filteredResults);
      }
    } catch (error) {

    } finally {
      setIsSearching(false);
    }
  }

  async function sendFriendRequest(targetAddress: string) {
    try {      const response = await fetch('/api/friend-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterAddress: user?.ethereumAddress,
          addresseeAddress: targetAddress
        })
      });
      
      if (response.ok) {
        const contentType = response.headers.get('content-type');
        
        if (contentType && contentType.includes('application/json')) {
          const request = await response.json();
          setSentRequests(prev => [request, ...prev]);
          toast({ title: 'Đã gửi lời mời kết bạn' });
        } else {
          const text = await response.text();

          toast({ title: 'Lỗi: Server trả về định dạng không đúng', variant: 'destructive' });
        }
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));

        
        let errorMessage = 'Không thể gửi lời mời kết bạn';
        if (response.status === 400 && errorData.error?.includes('already exists')) {
          errorMessage = 'Đã có lời mời kết bạn hoặc đã là bạn bè';
        } else if (response.status === 404) {
          errorMessage = 'Không tìm thấy người dùng';
        } else if (errorData.error) {
          errorMessage = errorData.error;
        }
        
        toast({ title: errorMessage, variant: 'destructive' });
      }
    } catch (error) {

      toast({ title: 'Lỗi khi gửi lời mời: ' + error, variant: 'destructive' });
    }
  }

  async function respondToFriendRequest(requestId: string, action: 'accept' | 'decline') {
    try {
      const response = await fetch(`/api/friend-requests/${requestId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });

      if (response.ok) {
        setFriendRequests(prev => prev.filter(req => req.id !== requestId));
        
        if (action === 'accept') {
          loadFriends(); // Reload friends list
          toast({ title: 'Đã chấp nhận lời mời kết bạn' });
        } else {
          toast({ title: 'Đã từ chối lời mời kết bạn' });
        }
      }
    } catch (error) {

      toast({ title: 'Lỗi khi phản hồi lời mời', variant: 'destructive' });
    }
  }

  function copyUserAddress(address: string) {
    navigator.clipboard.writeText(address);
    toast({ title: 'Đã sao chép địa chỉ' });
  }

  const isRequestSent = (address: string) => 
    sentRequests.some(req => req.addresseeAddress === address);

  const isRequestReceived = (address: string) =>
    friendRequests.some(req => req.requesterAddress === address);

  // Validate Ethereum address
  function isValidEthereumAddress(address: string): boolean {
    return /^0x[a-fA-F0-9]{40}$/.test(address);
  }

  // Add friend by Ethereum address
  async function handleAddByAddress() {
    const address = addressInput.trim();
    
    if (!isValidEthereumAddress(address)) {
      toast({ 
        title: 'Địa chỉ không hợp lệ', 
        description: 'Vui lòng nhập địa chỉ Ethereum hợp lệ (0x...)',
        variant: 'destructive' 
      });
      return;
    }

    if (address.toLowerCase() === user?.ethereumAddress.toLowerCase()) {
      toast({ 
        title: 'Không thể kết bạn với chính mình',
        variant: 'destructive' 
      });
      return;
    }

    // Check if already friends
    if (friends.some(friend => friend.address.toLowerCase() === address.toLowerCase())) {
      toast({ 
        title: 'Đã là bạn bè',
        description: 'Bạn đã kết bạn với người này rồi',
        variant: 'destructive' 
      });
      return;
    }

    // Check if request already sent
    if (isRequestSent(address)) {
      toast({ 
        title: 'Đã gửi lời mời',
        description: 'Bạn đã gửi lời mời kết bạn cho địa chỉ này rồi',
        variant: 'destructive' 
      });
      return;
    }

    // Check if request already received
    if (isRequestReceived(address)) {
      toast({ 
        title: 'Đã nhận lời mời',
        description: 'Bạn đã nhận lời mời từ địa chỉ này, hãy kiểm tra tab "Lời mời"',
        variant: 'destructive' 
      });
      return;
    }

    try {
      // Send friend request directly without checking if user exists
      // This allows sending friend requests to addresses that haven't registered yet
      await sendFriendRequest(address);
      setAddressInput(''); // Clear input after successful request
      
      toast({ 
        title: 'Đã gửi lời mời kết bạn',
        description: `Lời mời đã được gửi tới ${address?.slice(0, 10) || 'Unknown'}...${address?.slice(-6) || ''}. Họ sẽ nhận được khi đăng nhập.`
      });
    } catch (error) {

      toast({ 
        title: 'Lỗi khi gửi lời mời',
        variant: 'destructive' 
      });
    }
  }

  // Paste address from clipboard
  async function handlePasteAddress() {
    try {
      const text = await navigator.clipboard.readText();
      if (text && isValidEthereumAddress(text.trim())) {
        setAddressInput(text.trim());
      } else {
        toast({
          title: 'Clipboard không chứa địa chỉ Ethereum hợp lệ',
          variant: 'destructive'
        });
      }
    } catch (error) {
      toast({
        title: 'Không thể truy cập clipboard',
        variant: 'destructive'
      });
    }
  }

  // Unfriend function
  async function handleUnfriend(friend: FriendProfile) {
    try {
      const response = await fetch(`/api/friends/${user?.ethereumAddress}/${friend.address}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        setFriends(prev => prev.filter(f => f.address !== friend.address));
        setShowUnfriendDialog({ open: false, friend: null });
        toast({
          title: 'Đã hủy kết bạn',
          description: `Đã hủy kết bạn với ${friend.displayName}`
        });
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-5 h-5" />
            Quản lý bạn bè
          </DialogTitle>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="friends" className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              Bạn bè ({friends.length})
            </TabsTrigger>
            <TabsTrigger value="requests" className="flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Lời mời ({friendRequests.length})
            </TabsTrigger>
            <TabsTrigger value="add" className="flex items-center gap-2">
              <UserPlus className="w-4 h-4" />
              Thêm bạn
            </TabsTrigger>
          </TabsList>

          <TabsContent value="friends" className="space-y-4">
            <ScrollArea className="h-96">
              {friends.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Chưa có bạn bè nào</p>
                  <p className="text-sm">Hãy thêm bạn bè để bắt đầu trò chuyện!</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {friends.map((friend) => (
                    <div key={friend.address} className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50">
                      <div className="relative">
                        <Avatar className="w-10 h-10">
                          {friend.avatarDataUrl && (
                            <AvatarImage src={friend.avatarDataUrl} alt={friend.displayName} />
                          )}
                          <AvatarFallback className="bg-primary/10 text-primary">
                            {(friend.displayName || '').slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        {friend.isOnline && (
                          <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-background" />
                        )}
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{friend.displayName}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {friend.isOnline ? 'Đang hoạt động' : 'Không hoạt động'}
                        </div>
                      </div>

                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => copyUserAddress(friend.address)}
                          title="Sao chép địa chỉ"
                        >
                          <Copy className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setShowUnfriendDialog({ open: true, friend })}
                          title="Hủy kết bạn"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        >
                          <UserX className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="requests" className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Lời mời kết bạn</p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    // Test server connection
                    try {
                      const response = await fetch('/api/test');
                      const data = await response.json();
                      alert(`Server Test: ${data.message}`);
                    } catch (error) {

                      alert('Server test failed: ' + error);
                    }
                  }}
                  title="Test Server"
                >
                  Server
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={loadFriendRequests}
                  title="Tải lại danh sách"
                >
                  <Search className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <ScrollArea className="h-80">
              {friendRequests.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Clock className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Không có lời mời nào</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {friendRequests.map((request) => (
                    <div key={request.id} className="flex items-center gap-3 p-3 rounded-lg border">
                      <Avatar className="w-10 h-10">
                        {request.requesterProfile?.avatarDataUrl && (
                          <AvatarImage src={request.requesterProfile.avatarDataUrl} alt={request.requesterProfile.displayName} />
                        )}
                        <AvatarFallback className="bg-primary/10 text-primary">
                          {(request.requesterProfile?.displayName || 'U').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">
                          {request.requesterProfile?.displayName || `User ${request.requesterAddress?.slice(0, 6) || 'Unknown'}`}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Muốn kết bạn với bạn
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => respondToFriendRequest(request.id, 'accept')}
                        >
                          <Check className="w-4 h-4 mr-1" />
                          Chấp nhận
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => respondToFriendRequest(request.id, 'decline')}
                        >
                          <X className="w-4 h-4 mr-1" />
                          Từ chối
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="add" className="space-y-4">
            {/* Search Users */}
            <div className="space-y-3 p-4 bg-muted/30 rounded-lg">
              <h4 className="font-medium text-sm">Tìm kiếm người dùng</h4>
              <div className="flex gap-2">
                <Input
                  placeholder="Tìm theo tên hoặc địa chỉ..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchUsers()}
                  className="flex-1"
                />
                <Button 
                  onClick={searchUsers} 
                  disabled={isSearching || !searchQuery.trim()}
                  title="Tìm kiếm"
                >
                  <Search className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <Separator />

            {/* Add by Ethereum Address */}
            <div className="space-y-3 p-4 bg-muted/30 rounded-lg">
              <h4 className="font-medium text-sm">Thêm bạn bằng địa chỉ Ethereum</h4>
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <Input
                    placeholder="Nhập địa chỉ Ethereum (0x...)"
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddByAddress()}
                    className={cn(
                      "font-mono text-sm",
                      addressInput && !isValidEthereumAddress(addressInput) && "border-destructive"
                    )}
                  />
                  {addressInput && isValidEthereumAddress(addressInput) && (
                    <Check className="absolute right-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-green-500" />
                  )}
                </div>
                <Button
                  size="icon"
                  variant="outline"
                  onClick={handlePasteAddress}
                  title="Dán từ clipboard"
                >
                  <Clipboard className="w-4 h-4" />
                </Button>
                <Button 
                  onClick={handleAddByAddress} 
                  disabled={!isValidEthereumAddress(addressInput)}
                  title="Gửi lời mời kết bạn"
                >
                  <UserPlus className="w-4 h-4" />
                </Button>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  {addressInput && (
                    <p className="text-xs text-muted-foreground font-mono">
                      {addressInput.length}/42
                    </p>
                  )}
                </div>
              </div>
            </div>
            <ScrollArea className="h-64">
              {searchResults.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Search className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Nhập tên để tìm kiếm</p>
                  <p className="text-xs">Hoặc sử dụng địa chỉ Ethereum ở trên</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {searchResults.map((user) => (
                    <div key={user.ethereumAddress} className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50">
                      <Avatar className="w-10 h-10">
                        {user.avatarDataUrl && (
                          <AvatarImage src={user.avatarDataUrl} alt={user.displayName} />
                        )}
                        <AvatarFallback className="bg-primary/10 text-primary">
                          {user.displayName.slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{user.displayName}</div>
                        <div className="text-xs text-muted-foreground truncate font-mono">
                          {user.ethereumAddress.slice(0, 10)}...{user.ethereumAddress.slice(-8)}
                        </div>
                      </div>

                      {isRequestSent(user.ethereumAddress) ? (
                        <Badge variant="outline">
                          <Clock className="w-3 h-3 mr-1" />
                          Đã gửi
                        </Badge>
                      ) : isRequestReceived(user.ethereumAddress) ? (
                        <Badge variant="outline">
                          <UserCheck className="w-3 h-3 mr-1" />
                          Đã nhận lời mời
                        </Badge>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => sendFriendRequest(user.ethereumAddress)}
                        >
                          <UserPlus className="w-4 h-4 mr-1" />
                          Kết bạn
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </DialogContent>

      {/* Unfriend Confirmation Dialog */}
      <Dialog open={showUnfriendDialog.open} onOpenChange={(open) => setShowUnfriendDialog({ open, friend: null })}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hủy kết bạn</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Bạn có chắc chắn muốn hủy kết bạn với{' '}
              <span className="font-medium">{showUnfriendDialog.friend?.displayName}</span>?
            </p>
            
            <div className="bg-muted/50 p-3 rounded-lg">
              <p className="text-xs text-muted-foreground">
                ⚠️ Sau khi hủy kết bạn:
              </p>
              <ul className="text-xs text-muted-foreground mt-1 space-y-1">
                <li>• Bạn sẽ không thể nhắn tin trực tiếp</li>
                <li>• Không thể thêm vào nhóm chat</li>
                <li>• Cần gửi lời mời kết bạn lại để khôi phục</li>
              </ul>
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <Button
              variant="outline"
              onClick={() => setShowUnfriendDialog({ open: false, friend: null })}
            >
              Hủy
            </Button>
            <Button
              variant="destructive"
              onClick={() => showUnfriendDialog.friend && handleUnfriend(showUnfriendDialog.friend)}
            >
              Hủy kết bạn
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
