import { useState, useEffect } from 'react';
import { Check, CheckCheck, Clock } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MessageReadReceipts } from './MessageReadReceipts';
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

interface MessageSeenIndicatorProps {
  messageId: string;
  conversationId: string;
  conversationType: 'direct' | 'group';
  participants: string[];
  senderAddress: string;
  timestamp: Date;
  isOwnMessage: boolean;
  readReceipts?: ReadReceipt[];
}

export function MessageSeenIndicator({
  messageId,
  conversationId,
  conversationType,
  participants,
  senderAddress,
  timestamp,
  isOwnMessage,
  readReceipts = []
}: MessageSeenIndicatorProps) {
  const { user } = useAuth();
  const [showReadReceipts, setShowReadReceipts] = useState(false);

  // Only show indicators for own messages
  if (!isOwnMessage) return null;

  // Filter out sender from participants
  const otherParticipants = participants.filter(p => p !== senderAddress);
  const readByAddresses = readReceipts.map(r => r.userAddress);
  const unreadParticipants = otherParticipants.filter(p => !readByAddresses.includes(p));

  const allRead = otherParticipants.length > 0 && unreadParticipants.length === 0;
  const someRead = readReceipts.length > 0 && readReceipts.length < otherParticipants.length;
  const noneRead = readReceipts.length === 0;

  if (conversationType === 'direct') {
    // 1-on-1 chat: Show single avatar or checkmark
    const otherUser = readReceipts[0];
    
    return (
      <div className="flex items-center justify-end gap-1 mt-1">
        {otherUser ? (
          <div 
            className="cursor-pointer hover:scale-110 transition-transform"
            onClick={() => setShowReadReceipts(true)}
          >
            <Avatar className="w-4 h-4 border border-white shadow-sm">
              <AvatarImage src={otherUser.userProfile?.avatarDataUrl} />
              <AvatarFallback className="bg-blue-100 text-blue-600 text-xs">
                {otherUser.userProfile?.displayName?.charAt(0) || 'U'}
              </AvatarFallback>
            </Avatar>
          </div>
        ) : (
          <CheckCheck className="w-3 h-3 text-gray-400" />
        )}
        
        <MessageReadReceipts
          messageId={messageId}
          conversationId={conversationId}
          conversationType={conversationType}
          participants={participants}
          senderAddress={senderAddress}
          open={showReadReceipts}
          onOpenChange={setShowReadReceipts}
        />
      </div>
    );
  } else {
    // Group chat: Show multiple avatars or status
    return (
      <div className="flex items-center justify-end gap-1 mt-1">
        {allRead ? (
          <div 
            className="flex items-center gap-1 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 rounded px-1 py-0.5 transition-colors"
            onClick={() => setShowReadReceipts(true)}
          >
            <CheckCheck className="w-3 h-3 text-blue-600" />
            <span className="text-xs text-blue-600 font-medium">Tất cả đã xem</span>
          </div>
        ) : readReceipts.length > 0 ? (
          <div 
            className="flex items-center gap-1 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 rounded px-1 py-0.5 transition-colors"
            onClick={() => setShowReadReceipts(true)}
          >
            {/* Show first few avatars */}
            <div className="flex -space-x-1">
              {readReceipts.slice(0, 3).map((receipt, index) => (
                <Avatar key={receipt.id} className="w-4 h-4 border border-white shadow-sm" style={{ zIndex: 3 - index }}>
                  <AvatarImage src={receipt.userProfile?.avatarDataUrl} />
                  <AvatarFallback className="bg-blue-100 text-blue-600 text-xs">
                    {receipt.userProfile?.displayName?.charAt(0) || 'U'}
                  </AvatarFallback>
                </Avatar>
              ))}
              {readReceipts.length > 3 && (
                <div className="w-4 h-4 bg-gray-200 dark:bg-gray-700 rounded-full border border-white shadow-sm flex items-center justify-center">
                  <span className="text-xs text-gray-600 dark:text-gray-300 font-medium">
                    +{readReceipts.length - 3}
                  </span>
                </div>
              )}
            </div>
            {someRead && (
              <span className="text-xs text-gray-500 ml-1">
                {readReceipts.length}/{otherParticipants.length}
              </span>
            )}
          </div>
        ) : (
          <CheckCheck className="w-3 h-3 text-gray-400" />
        )}
        
        <MessageReadReceipts
          messageId={messageId}
          conversationId={conversationId}
          conversationType={conversationType}
          participants={participants}
          senderAddress={senderAddress}
          open={showReadReceipts}
          onOpenChange={setShowReadReceipts}
        />
      </div>
    );
  }
}
