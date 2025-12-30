import React, { useState, useEffect } from 'react';
import { UserPlus, Search, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { getUserProfile } from '@/lib/userCache';
import { truncateAddress } from '@/lib/crypto';

interface AddMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  currentMembers: string[];
  onAddMembers: (memberAddresses: string[]) => void;
}

interface User {
  address: string;
  displayName: string;
  avatarDataUrl?: string;
}

export function AddMemberDialog({
  open,
  onOpenChange,
  groupId,
  currentMembers,
  onAddMembers,
}: AddMemberDialogProps) {
  const { user } = useAuth();
  const { socket } = useWebSocket();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [availableUsers, setAvailableUsers] = useState<User[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (open) {
      loadAvailableUsers();
    }
  }, [open]);

  async function loadAvailableUsers() {
    setIsLoading(true);
    try {
      if (!user?.ethereumAddress) {
        setAvailableUsers([]);
        return;
      }

      // First try to get friends list from API
      let users: User[] = [];
      
      try {
        const response = await fetch(`/api/friends/${user.ethereumAddress}`);
        if (response.ok) {
          const friends = await response.json();
          // Filter out current members and add friend profiles
          for (const friend of friends) {
            if (!currentMembers.includes(friend.address)) {
              try {
                const profile = await getUserProfile(friend.address);
                users.push({
                  address: friend.address,
                  displayName: profile.displayName,
                  avatarDataUrl: profile.avatarDataUrl,
                });
              } catch (error) {
                users.push({
                  address: friend.address,
                  displayName: friend.displayName || `User ${friend.address.slice(0, 6)}`,
                });
              }
            }
          }
        }
      } catch (error) {
      }

      // Fallback: get users from localStorage conversations if friends API is not available
      if (users.length === 0) {
        const conversations = JSON.parse(localStorage.getItem('conversations') || '[]');
        const userAddresses = new Set<string>();
        
        conversations.forEach((conv: any) => {
          conv.participants?.forEach((addr: string) => {
            if (addr !== user?.ethereumAddress && !currentMembers.includes(addr)) {
              userAddresses.add(addr);
            }
          });
        });

        const addressArray = Array.from(userAddresses);
        for (const address of addressArray) {
          try {
            const profile = await getUserProfile(address);
            users.push({
              address,
              displayName: profile.displayName,
              avatarDataUrl: profile.avatarDataUrl,
            });
          } catch (error) {
            users.push({
              address,
              displayName: `User ${address.slice(0, 6)}`,
            });
          }
        }
      }

      setAvailableUsers(users);
    } catch (error) {
      toast({
        title: 'Lỗi khi tải danh sách người dùng',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }

  function toggleUserSelection(address: string) {
    setSelectedUsers(prev => {
      const next = new Set(prev);
      if (next.has(address)) {
        next.delete(address);
      } else {
        next.add(address);
      }
      return next;
    });
  }

  function handleAddMembers() {
    if (selectedUsers.size === 0) {
      toast({
        title: 'Vui lòng chọn ít nhất một người',
        variant: 'destructive',
      });
      return;
    }

    onAddMembers(Array.from(selectedUsers));
    setSelectedUsers(new Set());
    onOpenChange(false);
  }

  const filteredUsers = availableUsers.filter(user =>
    user.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.address.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5" />
            Thêm thành viên
          </DialogTitle>
          <DialogDescription>
            Chọn người dùng để thêm vào nhóm
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Tìm kiếm người dùng..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Selected users */}
          {selectedUsers.size > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Đã chọn ({selectedUsers.size})</p>
              <div className="flex flex-wrap gap-2">
                {Array.from(selectedUsers).map(address => {
                  const user = availableUsers.find(u => u.address === address);
                  return (
                    <Badge key={address} variant="secondary" className="gap-1">
                      {user?.displayName || truncateAddress(address)}
                      <X
                        className="w-3 h-3 cursor-pointer"
                        onClick={() => toggleUserSelection(address)}
                      />
                    </Badge>
                  );
                })}
              </div>
            </div>
          )}

          {/* User list */}
          <ScrollArea className="h-64">
            {isLoading ? (
              <div className="flex items-center justify-center h-32">
                <p className="text-sm text-muted-foreground">Đang tải...</p>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="flex items-center justify-center h-32">
                <p className="text-sm text-muted-foreground">
                  {searchQuery ? 'Không tìm thấy người dùng' : 'Không có người dùng khả dụng'}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredUsers.map(user => (
                  <div
                    key={user.address}
                    onClick={() => toggleUserSelection(user.address)}
                    className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${
                      selectedUsers.has(user.address)
                        ? 'bg-primary/10 border border-primary/20'
                        : 'hover:bg-muted/50'
                    }`}
                  >
                    <Avatar className="w-8 h-8">
                      {user.avatarDataUrl && (
                        <AvatarImage src={user.avatarDataUrl} alt={user.displayName} />
                      )}
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">
                        {user.displayName.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{user.displayName}</p>
                      <p className="text-xs text-muted-foreground font-mono">
                        {truncateAddress(user.address)}
                      </p>
                    </div>
                    {selectedUsers.has(user.address) && (
                      <div className="w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                        <div className="w-2 h-2 rounded-full bg-white" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button onClick={handleAddMembers} disabled={selectedUsers.size === 0}>
            Thêm {selectedUsers.size > 0 && `(${selectedUsers.size})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
