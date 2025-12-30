import React from 'react';
import { X, Check, CheckCheck, Clock, Eye } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import type { Message } from '@shared/schema';

interface MessageInfoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: Message | null;
  getDisplayName: (address: string) => string;
  getAvatarUrl?: (address: string) => string | undefined;
}

export function MessageInfoDialog({ 
  open, 
  onOpenChange, 
  message, 
  getDisplayName,
  getAvatarUrl 
}: MessageInfoDialogProps) {
  if (!message) return null;

  const formatTime = (timestamp: Date) => {
    return format(new Date(timestamp), 'dd/MM/yyyy HH:mm:ss');
  };

  const getStatusIcon = (delivered: boolean, read: boolean) => {
    if (read) return <CheckCheck className="w-4 h-4 text-blue-500" />;
    if (delivered) return <Check className="w-4 h-4 text-gray-500" />;
    return <Clock className="w-4 h-4 text-gray-400" />;
  };

  const getStatusText = (delivered: boolean, read: boolean) => {
    if (read) return 'Đã xem';
    if (delivered) return 'Đã gửi';
    return 'Đang gửi';
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">

        <div className="space-y-6">
          {/* Message Preview */}
          <div className="p-3 bg-muted rounded-lg">
            <div className="flex items-start gap-3">
              <Avatar className="w-8 h-8">
                {getAvatarUrl && getAvatarUrl(message.senderAddress) && (
                  <img src={getAvatarUrl(message.senderAddress)} alt="" />
                )}
                <AvatarFallback className="bg-primary/10 text-primary text-xs">
                  {getDisplayName(message.senderAddress).slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm">{getDisplayName(message.senderAddress)}</div>
                <div className="text-sm text-muted-foreground mt-1">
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
            </div>
          </div>

          {/* Message Details */}
          <div className="space-y-4">
            <div>
              <h4 className="font-medium text-sm mb-2">Chi tiết</h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Thời gian gửi:</span>
                  <span>{formatTime(message.timestamp)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Loại:</span>
                  <span className="capitalize">{message.payloadType}</span>
                </div>
                {message.payloadType === 'file' && message.fileSize && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Kích thước:</span>
                    <span>{Math.round(Number(message.fileSize) / 1024)} KB</span>
                  </div>
                )}
                {(message as any).edited && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Đã chỉnh sửa:</span>
                    <Badge variant="secondary" className="text-xs">Có</Badge>
                  </div>
                )}
              </div>
            </div>

            {/* Delivery Status */}
            <div>
              <h4 className="font-medium text-sm mb-2">Trạng thái</h4>
              <div className="flex items-center gap-3 p-2 bg-muted/50 rounded">
                {getStatusIcon(message.delivered || false, message.read || false)}
                <div className="flex-1">
                  <div className="text-sm font-medium">{getStatusText(message.delivered || false, message.read || false)}</div>
                  <div className="text-xs text-muted-foreground">
                    {message.read ? `Đã xem lúc ${formatTime(message.timestamp)}` :
                     message.delivered ? `Đã gửi lúc ${formatTime(message.timestamp)}` :
                     'Đang gửi...'}
                  </div>
                </div>
              </div>
            </div>

            {/* Technical Info */}
            <div>
              <h4 className="font-medium text-sm mb-2">Thông tin kỹ thuật</h4>
              <div className="space-y-2 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>ID tin nhắn:</span>
                  <span className="font-mono">{message.id.slice(0, 8)}...</span>
                </div>
                <div className="flex justify-between">
                  <span>Nonce:</span>
                  <span className="font-mono">{message.nonce.slice(0, 12)}...</span>
                </div>
                {message.fileCid && (
                  <div className="flex justify-between">
                    <span>File CID:</span>
                    <span className="font-mono">{message.fileCid.slice(0, 12)}...</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
