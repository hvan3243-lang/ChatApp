import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import type { Conversation } from '@shared/schema';
import { useAuth } from '@/contexts/AuthContext';
import { saveConversation } from '@/lib/storage';
import { createConversation } from '@/lib/api';
import { generateConversationId } from '@/lib/crypto';
import { useToast } from '@/hooks/use-toast';

interface NewConversationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConversationCreated: (conversationId: string) => void;
}

export function NewConversationDialog({
  open,
  onOpenChange,
  onConversationCreated,
}: NewConversationDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [recipientAddress, setRecipientAddress] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  async function handleCreateConversation() {
    if (!user || !recipientAddress.trim()) return;

    const cleanAddress = recipientAddress.trim().toLowerCase();

    if (cleanAddress === user.ethereumAddress.toLowerCase()) {
      toast({
        variant: 'destructive',
        title: 'Địa chỉ không hợp lệ',
        description: 'Bạn không thể bắt đầu cuộc trò chuyện với chính mình',
      });
      return;
    }

    if (!/^0x[a-fA-F0-9]{40}$/.test(cleanAddress)) {
      toast({
        variant: 'destructive',
        title: 'Địa chỉ không hợp lệ',
        description: 'Vui lòng nhập địa chỉ Ethereum hợp lệ',
      });
      return;
    }

    setIsCreating(true);

    try {
      const participants = [user.ethereumAddress, cleanAddress];
      const conversationId = await generateConversationId(participants);

      const conversation: Conversation = {
        id: conversationId,
        type: 'direct',
        participants,
        name: null,
        description: null,
        avatarCid: null,
        avatarDataUrl: null,
        admins: [],
        createdBy: user.ethereumAddress,
        lastMessageId: null,
        lastMessageAt: null,
        createdAt: new Date(),
      };

      await saveConversation(conversation);

      // Persist conversation on backend (best-effort)
      try {
        await createConversation({
          id: conversation.id,
          type: conversation.type,
          participants: conversation.participants,
          createdBy: user.ethereumAddress,
          name: null, // Direct chats don't have names
          description: null,
          avatarDataUrl: null,
          admins: [], // Direct chats don't have admins
          lastMessageId: conversation.lastMessageId,
          lastMessageAt: conversation.lastMessageAt,
        });
      } catch (e) {

      }

      toast({
        title: 'Đã tạo cuộc trò chuyện',
        description: 'Bạn có thể bắt đầu trò chuyện an toàn ngay bây giờ',
      });

      setRecipientAddress('');
      onOpenChange(false);
      onConversationCreated(conversationId);
    } catch (error) {

      toast({
        variant: 'destructive',
        title: 'Tạo cuộc trò chuyện thất bại',
        description: 'Đã xảy ra lỗi. Vui lòng thử lại.',
      });
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5" />
            Cuộc trò chuyện mới
          </DialogTitle>
          <DialogDescription>
            Nhập địa chỉ Ethereum của người bạn muốn trò chuyện
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="recipient-address">Địa chỉ người nhận</Label>
            <Input
              id="recipient-address"
              placeholder="0x..."
              value={recipientAddress}
              onChange={(e) => setRecipientAddress(e.target.value)}
              className="font-mono"
              data-testid="input-recipient-address"
            />
            <p className="text-xs text-muted-foreground">
              Hãy chắc chắn bạn nhập đúng địa chỉ. Tin nhắn sẽ được mã hóa cho người nhận này.
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isCreating}
            data-testid="button-cancel-new-conversation"
          >
            Hủy
          </Button>
          <Button
            onClick={handleCreateConversation}
            disabled={!recipientAddress.trim() || isCreating}
            data-testid="button-create-conversation"
          >
            {isCreating ? 'Đang tạo...' : 'Bắt đầu trò chuyện'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
