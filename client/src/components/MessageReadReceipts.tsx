import { useState, useEffect } from 'react';
import { User, Eye, Clock, Check, CheckCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';

interface ReadReceipt {
  id: string;
  messageId: string;
  conversationId: string;
  userAddress: string;
  readAt: Date;
  userProfile?: {
    displayName: string;
    avatarDataUrl?: string;
  };
}

interface MessageReadReceiptsProps {
  messageId: string;
  conversationId: string;
  conversationType: 'direct' | 'group';
  participants: string[];
  senderAddress: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MessageReadReceipts({
  messageId,
  conversationId,
  conversationType,
  participants,
  senderAddress,
  open,
  onOpenChange
}: MessageReadReceiptsProps) {
  const { user } = useAuth();
  const [receipts, setReceipts] = useState<ReadReceipt[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && messageId) {
      fetchReadReceipts();
    }
  }, [open, messageId]);

  const fetchReadReceipts = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/messages/${messageId}/read-receipts`);
      if (response.ok) {
        const data = await response.json();
        setReceipts(data);
      }
    } catch (error) {

    } finally {
      setLoading(false);
    }
  };

  // Filter out sender from participants for read receipt display
  const otherParticipants = participants.filter(p => p !== senderAddress);
  const readByAddresses = receipts.map(r => r.userAddress);
  const unreadParticipants = otherParticipants.filter(p => !readByAddresses.includes(p));

  const allRead = otherParticipants.length > 0 && unreadParticipants.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="w-5 h-5" />
            Thông tin đã xem
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : (
            <>
              {conversationType === 'group' && allRead && (
                <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                  <CheckCheck className="w-4 h-4 text-green-600" />
                  <span className="text-sm font-medium text-green-800 dark:text-green-200">
                    Đã xem bởi tất cả
                  </span>
                </div>
              )}

              {receipts.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center gap-2">
                    <CheckCheck className="w-4 h-4 text-blue-600" />
                    Đã xem ({receipts.length})
                  </h4>
                  
                  {receipts.map((receipt) => (
                    <div key={receipt.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800">
                      <Avatar className="w-8 h-8">
                        <AvatarImage src={receipt.userProfile?.avatarDataUrl} />
                        <AvatarFallback className="bg-blue-100 text-blue-600 text-xs">
                          <User className="w-4 h-4" />
                        </AvatarFallback>
                      </Avatar>
                      
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                          {receipt.userProfile?.displayName || `User ${receipt.userAddress.slice(0, 6)}`}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {new Date(receipt.readAt).toLocaleString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                            day: '2-digit',
                            month: '2-digit'
                          })}
                        </p>
                      </div>
                      
                      <CheckCheck className="w-4 h-4 text-blue-600" />
                    </div>
                  ))}
                </div>
              )}

              {conversationType === 'group' && unreadParticipants.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-gray-500" />
                    Chưa xem ({unreadParticipants.length})
                  </h4>
                  
                  {unreadParticipants.map((address) => (
                    <div key={address} className="flex items-center gap-3 p-2 rounded-lg">
                      <Avatar className="w-8 h-8">
                        <AvatarFallback className="bg-gray-100 text-gray-600 text-xs">
                          <User className="w-4 h-4" />
                        </AvatarFallback>
                      </Avatar>
                      
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400 truncate">
                          User {address.slice(0, 6)}
                        </p>
                        <p className="text-xs text-gray-400 dark:text-gray-500">
                          Chưa xem
                        </p>
                      </div>
                      
                      <Check className="w-4 h-4 text-gray-400" />
                    </div>
                  ))}
                </div>
              )}

              {receipts.length === 0 && conversationType === 'direct' && (
                <div className="flex items-center justify-center py-8 text-gray-500 dark:text-gray-400">
                  <div className="text-center">
                    <Clock className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                    <p className="text-sm">Chưa được xem</p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
