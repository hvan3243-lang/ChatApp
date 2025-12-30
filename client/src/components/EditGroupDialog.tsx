import React, { useState, useRef } from 'react';
import { Edit3, Camera, X } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useWebSocket } from '@/contexts/WebSocketContext';
import type { Conversation } from '@shared/schema';

interface EditGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: Conversation;
  onUpdateGroup: (updates: { name?: string; description?: string; avatarDataUrl?: string }) => void;
}

export function EditGroupDialog({
  open,
  onOpenChange,
  group,
  onUpdateGroup,
}: EditGroupDialogProps) {
  const { user } = useAuth();
  const { socket } = useWebSocket();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [name, setName] = useState((group as any).name || '');
  const [description, setDescription] = useState((group as any).description || '');
  const [avatarDataUrl, setAvatarDataUrl] = useState((group as any).avatarDataUrl || '');
  const [isLoading, setIsLoading] = useState(false);

  React.useEffect(() => {
    if (open) {
      setName((group as any).name || '');
      setDescription((group as any).description || '');
      setAvatarDataUrl((group as any).avatarDataUrl || '');
    }
  }, [open, group]);

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({
        title: 'Vui lòng chọn file ảnh',
        variant: 'destructive',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setAvatarDataUrl(dataUrl);
    };
    reader.readAsDataURL(file);
  }

  function removeAvatar() {
    setAvatarDataUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleSave() {
    if (!name.trim()) {
      toast({
        title: 'Vui lòng nhập tên nhóm',
        variant: 'destructive',
      });
      return;
    }

    setIsLoading(true);
    try {
      const updates = {
        name: name.trim(),
        description: description.trim() || undefined,
        avatarDataUrl: avatarDataUrl || undefined,
      };

      onUpdateGroup(updates);
      onOpenChange(false);
      
      toast({
        title: 'Đã cập nhật thông tin nhóm',
      });
    } catch (error) {

      toast({
        title: 'Lỗi khi cập nhật nhóm',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Edit3 className="w-5 h-5" />
            Chỉnh sửa nhóm
          </DialogTitle>
          <DialogDescription>
            Cập nhật thông tin nhóm của bạn
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              <Avatar className="w-20 h-20">
                {avatarDataUrl ? (
                  <AvatarImage src={avatarDataUrl} alt="Group avatar" />
                ) : (
                  <AvatarFallback className="bg-primary/10 text-primary text-lg">
                    {name.slice(0, 2).toUpperCase() || 'GR'}
                  </AvatarFallback>
                )}
              </Avatar>
              {avatarDataUrl && (
                <Button
                  size="icon"
                  variant="destructive"
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full"
                  onClick={removeAvatar}
                >
                  <X className="w-3 h-3" />
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="gap-2"
              >
                <Camera className="w-4 h-4" />
                {avatarDataUrl ? 'Đổi ảnh' : 'Thêm ảnh'}
              </Button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
          </div>

          {/* Group Name */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Tên nhóm</label>
            <Input
              placeholder="Nhập tên nhóm..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
            />
            <p className="text-xs text-muted-foreground">
              {name.length}/50 ký tự
            </p>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Mô tả (tùy chọn)</label>
            <Textarea
              placeholder="Mô tả về nhóm..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={200}
              rows={3}
            />
            <p className="text-xs text-muted-foreground">
              {description.length}/200 ký tự
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button onClick={handleSave} disabled={isLoading || !name.trim()}>
            {isLoading ? 'Đang lưu...' : 'Lưu thay đổi'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
