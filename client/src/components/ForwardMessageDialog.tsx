import React, { useState, useEffect } from 'react';
import { Send, Search, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Message, Conversation } from '@shared/schema';
import { getConversations } from '@/lib/storage';

interface ForwardMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: Message | null;
  onForward: (conversationIds: string[], message: Message) => void;
  getDisplayName: (address: string) => string;
  getAvatarUrl?: (address: string) => string | undefined;
  currentUserId: string;
}

export function ForwardMessageDialog({ 
  open, 
  onOpenChange, 
  message, 
  onForward,
  getDisplayName,
  getAvatarUrl,
  currentUserId
}: ForwardMessageDialogProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversations, setSelectedConversations] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [isForwarding, setIsForwarding] = useState(false);

  useEffect(() => {
    if (open) {
      loadConversations();
      setSelectedConversations(new Set());
      setSearchQuery('');
    }
  }, [open]);

  const loadConversations = async () => {
    try {
      const convos = await getConversations();
      setConversations(convos);
    } catch (error) {

    }
  };

  const filteredConversations = conversations.filter(conv => {
    if (!searchQuery) return true;
    
    const otherParticipant = conv.participants.find(p => p !== currentUserId) || conv.participants[0];
    const displayName = getDisplayName(otherParticipant);
    
    return displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
           otherParticipant.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const handleConversationToggle = (conversationId: string) => {
    const newSelected = new Set(selectedConversations);
    if (newSelected.has(conversationId)) {
      newSelected.delete(conversationId);
    } else {
      newSelected.add(conversationId);
    }
    setSelectedConversations(newSelected);
  };

  const handleForward = async () => {
    if (!message || selectedConversations.size === 0) return;
    
    setIsForwarding(true);
    try {
      await onForward(Array.from(selectedConversations), message);
      onOpenChange(false);
    } catch (error) {

    } finally {
      setIsForwarding(false);
    }
  };

  const getConversationDisplayName = (conv: Conversation) => {
    const otherParticipant = conv.participants.find(p => p !== currentUserId) || conv.participants[0];
    return getDisplayName(otherParticipant);
  };

  const getConversationAvatar = (conv: Conversation) => {
    const otherParticipant = conv.participants.find(p => p !== currentUserId) || conv.participants[0];
    return getAvatarUrl ? getAvatarUrl(otherParticipant) : undefined;
  };

  if (!message) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="w-5 h-5" />
            Chuyển tiếp tin nhắn
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 flex flex-col space-y-4 min-h-0">
          {/* Message Preview */}
          <div className="p-3 bg-muted rounded-lg">
            <div className="text-sm text-muted-foreground mb-1">Tin nhắn sẽ được chuyển tiếp:</div>
            <div className="text-sm">
              {message.payloadType === 'file' ? (
                <div className="flex items-center gap-2">
                  <span>📎</span>
                  <span>{message.fileName || 'File'}</span>
                </div>
              ) : (
                <span>{(message as any).decrypted || message.ciphertext || ''}</span>
              )}
            </div>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Tìm kiếm cuộc trò chuyện..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* Conversations List */}
          <ScrollArea className="flex-1 min-h-0">
            <div className="space-y-2">
              {filteredConversations.map((conv) => (
                <div
                  key={conv.id}
                  className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50 cursor-pointer"
                  onClick={() => handleConversationToggle(conv.id)}
                >
                  <Checkbox
                    checked={selectedConversations.has(conv.id)}
                    onChange={() => handleConversationToggle(conv.id)}
                  />
                  <Avatar className="w-10 h-10">
                    {getConversationAvatar(conv) && (
                      <AvatarImage src={getConversationAvatar(conv)} alt="" />
                    )}
                    <AvatarFallback className="bg-primary/10 text-primary">
                      {getConversationDisplayName(conv).slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">
                      {getConversationDisplayName(conv)}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {conv.participants.find(p => p !== currentUserId)?.slice(0, 10)}...
                    </div>
                  </div>
                </div>
              ))}
              
              {filteredConversations.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  {searchQuery ? 'Không tìm thấy cuộc trò chuyện nào' : 'Chưa có cuộc trò chuyện nào'}
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Selected Count */}
          {selectedConversations.size > 0 && (
            <div className="text-sm text-muted-foreground">
              Đã chọn {selectedConversations.size} cuộc trò chuyện
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-2 border-t">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="flex-1"
            >
              Hủy
            </Button>
            <Button
              onClick={handleForward}
              disabled={selectedConversations.size === 0 || isForwarding}
              className="flex-1"
            >
              {isForwarding ? 'Đang gửi...' : `Chuyển tiếp (${selectedConversations.size})`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
