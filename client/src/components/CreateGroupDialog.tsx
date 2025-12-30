import React, { useState, useEffect } from 'react';
import { Users, Search, X, Camera, Check } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import type { User, CreateGroupRequest, FriendProfile } from '@shared/schema';
import { useToast } from '@/hooks/use-toast';

interface CreateGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateGroup: (groupData: CreateGroupRequest) => void;
  currentUserId: string;
}

export function CreateGroupDialog({ 
  open, 
  onOpenChange, 
  onCreateGroup,
  currentUserId
}: CreateGroupDialogProps) {
  const [step, setStep] = useState<'info' | 'members'>('info');
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupAvatar, setGroupAvatar] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [availableFriends, setAvailableFriends] = useState<FriendProfile[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const [isCreating, setIsCreating] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (open && step === 'members') {
      loadFriends();
    }
  }, [open, step]);

  const loadFriends = async () => {
    try {
      const response = await fetch(`/api/friends/${currentUserId}`);
      if (response.ok) {
        const friends = await response.json();
        setAvailableFriends(friends);
      }
    } catch (error) {

    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({ variant: 'destructive', title: 'Chỉ cho phép ảnh' });
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setGroupAvatar(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleMemberToggle = (userAddress: string) => {
    const newSelected = new Set(selectedMembers);
    if (newSelected.has(userAddress)) {
      newSelected.delete(userAddress);
    } else {
      newSelected.add(userAddress);
    }
    setSelectedMembers(newSelected);
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      toast({ variant: 'destructive', title: 'Vui lòng nhập tên nhóm' });
      return;
    }

    if (selectedMembers.size === 0) {
      toast({ variant: 'destructive', title: 'Vui lòng chọn ít nhất 1 thành viên' });
      return;
    }

    setIsCreating(true);
    try {
      const groupData: CreateGroupRequest = {
        name: groupName.trim(),
        description: groupDescription.trim() || undefined,
        participants: Array.from(selectedMembers),
        avatarDataUrl: groupAvatar || undefined,
      };

      await onCreateGroup(groupData);
      
      // Reset form
      setStep('info');
      setGroupName('');
      setGroupDescription('');
      setGroupAvatar('');
      setSelectedMembers(new Set());
      setSearchQuery('');
      
      onOpenChange(false);
      toast({ title: 'Đã tạo nhóm thành công!' });
    } catch (error) {

      toast({ variant: 'destructive', title: 'Không thể tạo nhóm' });
    } finally {
      setIsCreating(false);
    }
  };

  const filteredFriends = availableFriends.filter(friend => 
    friend.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    friend.address.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const canProceed = step === 'info' ? groupName.trim().length > 0 : selectedMembers.size > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-5 h-5" />
            {step === 'info' ? 'Tạo nhóm mới' : 'Thêm thành viên'}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 flex flex-col min-h-0">
          {step === 'info' ? (
            <div className="space-y-4">
              {/* Group Avatar */}
              <div className="flex flex-col items-center gap-3">
                <div className="relative">
                  <Avatar className="w-20 h-20">
                    {groupAvatar && <AvatarImage src={groupAvatar} alt="Group avatar" />}
                    <AvatarFallback className="bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400">
                      <Users className="w-8 h-8" />
                    </AvatarFallback>
                  </Avatar>
                  <label className="absolute -bottom-1 -right-1 w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center cursor-pointer hover:bg-blue-600 transition-colors">
                    <Camera className="w-4 h-4 text-white" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarUpload}
                    />
                  </label>
                </div>
                <p className="text-xs text-muted-foreground text-center">
                  Nhấn vào camera để thêm ảnh nhóm
                </p>
              </div>

              {/* Group Name */}
              <div>
                <label className="text-sm font-medium mb-2 block">
                  Tên nhóm *
                </label>
                <Input
                  placeholder="Nhập tên nhóm..."
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  maxLength={50}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {groupName.length}/50 ký tự
                </p>
              </div>

              {/* Group Description */}
              <div>
                <label className="text-sm font-medium mb-2 block">
                  Mô tả nhóm
                </label>
                <Textarea
                  placeholder="Mô tả về nhóm này..."
                  value={groupDescription}
                  onChange={(e) => setGroupDescription(e.target.value)}
                  maxLength={200}
                  rows={3}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {groupDescription.length}/200 ký tự
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 flex-1 flex flex-col min-h-0">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Tìm kiếm người dùng..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* Selected Members */}
              {selectedMembers.size > 0 && (
                <div>
                  <p className="text-sm font-medium mb-2">
                    Đã chọn ({selectedMembers.size})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {Array.from(selectedMembers).map((address) => {
                      const friend = availableFriends.find(f => f.address === address);
                      return (
                        <Badge
                          key={address}
                          variant="secondary"
                          className="flex items-center gap-1"
                        >
                          <span>{friend?.displayName || `${address.slice(0, 6)}...`}</span>
                          <button
                            onClick={() => handleMemberToggle(address)}
                            className="ml-1 hover:bg-destructive hover:text-destructive-foreground rounded-full p-0.5"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </Badge>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* User List */}
              <div className="flex-1 min-h-0">
                <p className="text-sm font-medium mb-2">Chọn thành viên</p>
                <ScrollArea className="h-full">
                  <div className="space-y-2">
                    {filteredFriends.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <Users className="w-12 h-12 mx-auto mb-2 opacity-50" />
                        <p>Chưa có bạn bè nào</p>
                        <p className="text-xs">Hãy kết bạn trước để tạo nhóm</p>
                      </div>
                    ) : (
                      filteredFriends.map((friend) => (
                        <div
                          key={friend.address}
                          className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50 cursor-pointer"
                          onClick={() => handleMemberToggle(friend.address)}
                        >
                          <Checkbox
                            checked={selectedMembers.has(friend.address)}
                            onChange={() => handleMemberToggle(friend.address)}
                          />
                          <div className="relative">
                            <Avatar className="w-10 h-10">
                              {friend.avatarDataUrl && (
                                <AvatarImage src={friend.avatarDataUrl} alt={friend.displayName} />
                              )}
                              <AvatarFallback className="bg-primary/10 text-primary">
                                {friend.displayName.slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            {friend.isOnline && (
                              <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-background" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm truncate">
                              {friend.displayName}
                            </div>
                            <div className="text-xs text-muted-foreground truncate">
                              {friend.isOnline ? 'Đang hoạt động' : 'Không hoạt động'}
                            </div>
                          </div>
                          {selectedMembers.has(friend.address) && (
                            <Check className="w-4 h-4 text-primary" />
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-4 border-t">
            <Button
              variant="outline"
              onClick={() => {
                if (step === 'members') {
                  setStep('info');
                } else {
                  onOpenChange(false);
                }
              }}
              className="flex-1"
            >
              {step === 'members' ? 'Quay lại' : 'Hủy'}
            </Button>
            <Button
              onClick={() => {
                if (step === 'info') {
                  setStep('members');
                } else {
                  handleCreateGroup();
                }
              }}
              disabled={!canProceed || isCreating}
              className="flex-1"
            >
              {isCreating ? 'Đang tạo...' : step === 'info' ? 'Tiếp tục' : 'Tạo nhóm'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
