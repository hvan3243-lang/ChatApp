import React, { useState } from 'react';
import { 
  Users, 
  Settings, 
  UserPlus, 
  UserMinus, 
  Crown, 
  Shield, 
  LogOut, 
  Edit3,
  Camera,
  MoreHorizontal,
  Copy,
  Share2,
  X
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu';
import type { GroupInfo, GroupMember } from '@shared/schema';
import { cn } from '@/lib/utils';

interface GroupInfoPanelProps {
  group: GroupInfo;
  members: GroupMember[];
  currentUserId: string;
  onClose?: () => void;
  onEditGroup?: () => void;
  onAddMember?: () => void;
  onRemoveMember?: (memberAddress: string) => void;
  onMakeAdmin?: (memberAddress: string) => void;
  onRemoveAdmin?: (memberAddress: string) => void;
  onLeaveGroup?: () => void;
  onCopyInviteLink?: () => void;
  onShareGroup?: () => void;
}

export function GroupInfoPanel({
  group,
  members,
  currentUserId,
  onClose,
  onEditGroup,
  onAddMember,
  onRemoveMember,
  onMakeAdmin,
  onRemoveAdmin,
  onLeaveGroup,
  onCopyInviteLink,
  onShareGroup
}: GroupInfoPanelProps) {
  const [showAllMembers, setShowAllMembers] = useState(false);
  
  const currentUser = members.find(m => m.address === currentUserId);
  const isAdmin = currentUser?.isAdmin || false;
  const isCreator = group.createdBy === currentUserId;
  
  const admins = members.filter(m => m.isAdmin);
  const regularMembers = members.filter(m => !m.isAdmin);
  
  const displayMembers = showAllMembers ? members : members.slice(0, 8);

  const handleMemberAction = (action: string, memberAddress: string) => {
    switch (action) {
      case 'make_admin':
        onMakeAdmin?.(memberAddress);
        break;
      case 'remove_admin':
        onRemoveAdmin?.(memberAddress);
        break;
      case 'remove_member':
        onRemoveMember?.(memberAddress);
        break;
    }
  };

  return (
    <div className="w-full bg-background border-l flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Thông tin nhóm</h2>
          <div className="flex items-center gap-1">
            {isAdmin && (
              <Button size="icon" variant="ghost" onClick={onEditGroup}>
                <Settings className="w-4 h-4" />
              </Button>
            )}
            {onClose && (
              <Button size="icon" variant="ghost" onClick={onClose}>
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6">
          {/* Group Avatar & Info */}
          <div className="text-center space-y-3">
            <div className="relative inline-block">
              <Avatar className="w-20 h-20">
                {group.avatarDataUrl && (
                  <AvatarImage src={group.avatarDataUrl} alt={group.name} />
                )}
                <AvatarFallback className="bg-primary/10 text-primary text-lg">
                  <Users className="w-8 h-8" />
                </AvatarFallback>
              </Avatar>
              {isAdmin && (
                <button className="absolute -bottom-1 -right-1 w-8 h-8 bg-primary rounded-full flex items-center justify-center hover:bg-primary/90 transition-colors">
                  <Camera className="w-4 h-4 text-primary-foreground" />
                </button>
              )}
            </div>
            
            <div>
              <h3 className="font-semibold text-lg">{group.name}</h3>
              {group.description && (
                <p className="text-sm text-muted-foreground mt-1">
                  {group.description}
                </p>
              )}
              <p className="text-xs text-muted-foreground mt-2">
                {group.memberCount} thành viên
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-2 gap-2">
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={onAddMember}>
                <UserPlus className="w-4 h-4 mr-2" />
                Thêm thành viên
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={onCopyInviteLink}>
              <Copy className="w-4 h-4 mr-2" />
              Sao chép link
            </Button>
            <Button variant="outline" size="sm" onClick={onShareGroup}>
              <Share2 className="w-4 h-4 mr-2" />
              Chia sẻ nhóm
            </Button>
            <Button variant="outline" size="sm" onClick={onLeaveGroup}>
              <LogOut className="w-4 h-4 mr-2" />
              Rời nhóm
            </Button>
          </div>

          <Separator />

          {/* Admins */}
          {admins.length > 0 && (
            <div>
              <h4 className="font-medium text-sm mb-3 flex items-center gap-2">
                <Crown className="w-4 h-4 text-yellow-500" />
                Quản trị viên ({admins.length})
              </h4>
              <div className="space-y-2">
                {admins.map((member) => (
                  <MemberItem
                    key={member.address}
                    member={member}
                    isCurrentUser={member.address === currentUserId}
                    canManage={isAdmin && member.address !== currentUserId}
                    isCreator={member.address === group.createdBy}
                    onAction={handleMemberAction}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Members */}
          <div>
            <h4 className="font-medium text-sm mb-3 flex items-center gap-2">
              <Users className="w-4 h-4" />
              Thành viên ({regularMembers.length})
            </h4>
            <div className="space-y-2">
              {displayMembers
                .filter(m => !m.isAdmin)
                .map((member) => (
                  <MemberItem
                    key={member.address}
                    member={member}
                    isCurrentUser={member.address === currentUserId}
                    canManage={isAdmin && member.address !== currentUserId}
                    isCreator={false}
                    onAction={handleMemberAction}
                  />
                ))}
            </div>
            
            {members.length > 8 && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full mt-2"
                onClick={() => setShowAllMembers(!showAllMembers)}
              >
                {showAllMembers ? 'Ẩn bớt' : `Xem thêm ${members.length - 8} thành viên`}
              </Button>
            )}
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}

interface MemberItemProps {
  member: GroupMember;
  isCurrentUser: boolean;
  canManage: boolean;
  isCreator: boolean;
  onAction: (action: string, memberAddress: string) => void;
}

function MemberItem({ 
  member, 
  isCurrentUser, 
  canManage, 
  isCreator,
  onAction 
}: MemberItemProps) {
  return (
    <div className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50">
      <div className="relative">
        <Avatar className="w-10 h-10">
          {member.avatarDataUrl && (
            <AvatarImage src={member.avatarDataUrl} alt={member.displayName} />
          )}
          <AvatarFallback className="bg-primary/10 text-primary text-xs">
            {member.displayName.slice(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        {member.isOnline && (
          <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-background" />
        )}
      </div>
      
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm truncate">
            {member.displayName}
            {isCurrentUser && ' (Bạn)'}
          </span>
          {isCreator && (
            <Crown className="w-3 h-3 text-yellow-500" />
          )}
          {member.isAdmin && !isCreator && (
            <Shield className="w-3 h-3 text-blue-500" />
          )}
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {member.isOnline ? 'Đang hoạt động' : 
           member.lastSeen ? `Hoạt động ${new Date(member.lastSeen).toLocaleDateString()}` : 
           'Chưa hoạt động'}
        </div>
      </div>

      {canManage && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="w-8 h-8">
              <MoreHorizontal className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!member.isAdmin ? (
              <DropdownMenuItem onClick={() => onAction('make_admin', member.address)}>
                <Crown className="w-4 h-4 mr-2" />
                Làm quản trị viên
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => onAction('remove_admin', member.address)}>
                <Shield className="w-4 h-4 mr-2" />
                Gỡ quyền quản trị
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem 
              onClick={() => onAction('remove_member', member.address)}
              className="text-destructive"
            >
              <UserMinus className="w-4 h-4 mr-2" />
              Xóa khỏi nhóm
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
