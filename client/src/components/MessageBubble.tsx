import React, { useState, useRef } from 'react';
import { Share2, CheckCheck, Clock } from 'lucide-react';
import { useConversationUnlock } from '../contexts/ConversationUnlockContext';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { format, isToday, isYesterday } from 'date-fns';
import type { Message } from '@shared/schema';
import { MessageContextMenu } from './MessageContextMenu';
import { MessageHoverToolbar } from './MessageHoverToolbar';
import { MessageSeenIndicator } from './MessageSeenIndicator';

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

interface MessageBubbleProps {
  message: Message;
  isSent: boolean;
  showAvatar?: boolean;
  avatarUrl?: string;
  displayName: string;
  conversationId: string;
  conversationType: 'direct' | 'group';
  participants: string[];
  readReceipts?: ReadReceipt[];
  onReply: () => void;
  onCopy: () => void;
  onForward: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onDeleteForMe?: () => void;
  onUnsend?: () => void;
  onViewInfo?: () => void;
  onSaveMedia?: () => void;
  onReaction?: (emoji: string) => void;
  onOpenFile?: (message: Message) => void;
}

export function MessageBubble({
  message,
  isSent,
  showAvatar = true,
  avatarUrl,
  displayName,
  conversationId,
  conversationType,
  participants,
  readReceipts = [],
  onReply,
  onCopy,
  onForward,
  onEdit,
  onDelete,
  onDeleteForMe,
  onUnsend,
  onViewInfo,
  onSaveMedia,
  onReaction,
  onOpenFile
}: MessageBubbleProps) {
  const [contextMenu, setContextMenu] = useState<{ visible: boolean; x: number; y: number }>({
    visible: false,
    x: 0,
    y: 0
  });
  const [isHovered, setIsHovered] = useState(false);
  const bubbleRef = useRef<HTMLDivElement>(null);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setContextMenu({
      visible: true,
      x: e.clientX,
      y: e.clientY
    });
  };

  const handleLongPress = (e: React.TouchEvent) => {
    const timer = setTimeout(() => {
      const touch = e.touches[0];
      setContextMenu({
        visible: true,
        x: touch.clientX,
        y: touch.clientY
      });
    }, 500);

    const handleTouchEnd = () => {
      clearTimeout(timer);
      document.removeEventListener('touchend', handleTouchEnd);
    };

    document.addEventListener('touchend', handleTouchEnd);
  };

  const formatMessageTime = (timestamp: Date): string => {
    const date = new Date(timestamp);
    if (isToday(date)) {
      return format(date, 'HH:mm');
    } else if (isYesterday(date)) {
      return `Hôm qua ${format(date, 'HH:mm')}`;
    } else {
      return format(date, 'dd/MM HH:mm');
    }
  };

  const renderMessageStatus = () => {
    // Don't render basic status - MessageSeenIndicator handles all read receipt display
    return null;
  };

  const renderMessageContent = () => {
    // Handle deleted and unsent messages
    if ((message as any).deleted) {
      return (
        <div className="italic text-sm text-gray-500 dark:text-gray-400">
          Tin nhắn đã bị xóa
        </div>
      );
    }

    if ((message as any).unsent) {
      return (
        <div className="italic text-sm text-gray-500 dark:text-gray-400">
          Tin nhắn đã được thu hồi
        </div>
      );
    }

    // Handle file messages
    if (message.payloadType === 'file' && message.fileCid) {
      const fileData = (message as any).fileData as string | undefined;
      const fileMime = (message as any).fileMime as string | undefined;

      if (fileData && fileMime) {
        if (fileMime.startsWith('image/')) {
          return (
            <div className="relative group cursor-pointer" onClick={() => onOpenFile?.(message)}>
              <img
                src={fileData}
                alt={message.fileName ?? 'image'}
                className="max-w-xs max-h-80 rounded-lg object-cover"
              />
              <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-10 transition-all duration-200 rounded-lg" />
            </div>
          );
        } else if (fileMime.startsWith('video/')) {
          return (
            <div className="relative">
              <video
                src={fileData}
                controls
                className="max-w-xs max-h-80 rounded-lg"
              />
            </div>
          );
        }
      }

      // File attachment
      return (
        <div className="flex items-center gap-3 p-3 bg-gray-100 dark:bg-gray-700 rounded-lg max-w-xs">
          <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
            <span className="text-blue-600 dark:text-blue-400 text-sm font-medium">
              {message.fileName?.split('.').pop()?.toUpperCase() || 'FILE'}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-medium text-sm truncate">{message.fileName || 'File'}</div>
            {message.fileSize && (
              <div className="text-xs text-gray-500 dark:text-gray-400">
                {Math.round(Number(message.fileSize) / 1024)} KB
              </div>
            )}
          </div>
        </div>
      );
    }

    // Text message
    return (
      <div className="text-sm whitespace-pre-wrap break-words">
        {(message as any).decrypted || message.ciphertext || ''}
        {(message as any).decryptionFailed && (
          <div className="mt-1 text-xs text-red-500 flex items-center gap-1">
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            Lỗi giải mã
          </div>
        )}
        {(message as any).signatureValid === false && (
          <div className="mt-1 text-xs text-orange-500 flex items-center gap-1">
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            Chữ ký không hợp lệ
          </div>
        )}
        {(message as any).edited && (
          <span className="ml-2 text-xs text-gray-500 dark:text-gray-400 italic">
            (đã chỉnh sửa)
          </span>
        )}
      </div>
    );
  };

  return (
    <>
      <div
        ref={bubbleRef}
        className={cn(
          'flex items-end gap-2 group relative',
          isSent ? 'justify-end' : 'justify-start'
        )}
        onContextMenu={handleContextMenu}
        onTouchStart={handleLongPress}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {!isSent && showAvatar && (
          <Avatar className="w-8 h-8 flex-shrink-0">
            {avatarUrl && <img src={avatarUrl} alt={displayName} />}
            <AvatarFallback className="bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400 text-xs">
              {displayName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        )}

        <div className="flex flex-col max-w-[70%] relative">
          {/* Hover Toolbar */}
          <MessageHoverToolbar
            isVisible={isHovered}
            isSentByMe={isSent}
            hasMedia={message.payloadType === 'file'}
            position={isSent ? 'right' : 'left'}
            onReply={onReply}
            onCopy={onCopy}
            onForward={onForward}
            onEdit={onEdit}
            onDelete={onDelete}
            onDeleteForMe={onDeleteForMe}
            onUnsend={onUnsend}
            onViewInfo={onViewInfo}
            onSaveMedia={onSaveMedia}
            onReaction={onReaction}
            onMoreOptions={() => {
              // Trigger context menu at center of message
              const rect = bubbleRef.current?.getBoundingClientRect();
              if (rect) {
                setContextMenu({
                  visible: true,
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2
                });
              }
            }}
          />

          {/* Forwarded indicator */}
          {(message as any).forwarded && (
            <div className={cn(
              'text-xs text-gray-500 dark:text-gray-400 mb-1 flex items-center gap-1',
              isSent ? 'justify-end' : 'justify-start'
            )}>
              <Share2 className="w-3 h-3" />
              <span>Đã chuyển tiếp</span>
            </div>
          )}

          {/* Reply reference */}
          {(message as any).replyToId && (
            <div className={cn(
              'mb-2 p-2 border-l-2 bg-gray-50 dark:bg-gray-800 rounded text-xs',
              isSent 
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' 
                : 'border-gray-300 dark:border-gray-600'
            )}>
              <div className="font-medium text-gray-700 dark:text-gray-300">
                {(message as any).replyToSender || 'Unknown'}
              </div>
              <div className="text-gray-600 dark:text-gray-400 truncate">
                {(message as any).replyToText || ''}
              </div>
            </div>
          )}

          {/* Message bubble */}
          <div
            className={cn(
              'relative px-3 py-2 rounded-2xl shadow-sm',
              message.payloadType === 'file' ? 'p-1' : '',
              isSent
                ? 'bg-blue-500 text-white rounded-br-md'
                : 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 rounded-bl-md border border-gray-200 dark:border-gray-600'
            )}
          >
            {renderMessageContent()}

            {/* Message info */}
            <div className={cn(
              'flex items-center gap-1 mt-1 text-xs',
              isSent ? 'justify-end text-blue-100' : 'justify-end text-gray-500 dark:text-gray-400'
            )}>
              <span>{formatMessageTime(message.timestamp)}</span>
              {renderMessageStatus()}
            </div>
          </div>

          {/* Reactions */}
          {(message as any).reactions && Object.keys((message as any).reactions).length > 0 && (
            <div className={cn(
              'flex flex-wrap gap-1 mt-1',
              isSent ? 'justify-end' : 'justify-start'
            )}>
              {Object.entries((message as any).reactions as Record<string, {count: number, users: string[]}>)
                .filter(([, info]) => info.count > 0)
                .map(([emoji, info]) => (
                  <button
                    key={emoji}
                    onClick={() => onReaction?.(emoji)}
                    className="flex items-center gap-1 px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded-full text-xs hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                  >
                    <span>{emoji}</span>
                    <span className="text-gray-600 dark:text-gray-400">{info.count}</span>
                  </button>
                ))}
            </div>
          )}

          {/* Read Receipt Indicator */}
          <div className={cn(
            'flex',
            isSent ? 'justify-end' : 'justify-start'
          )}>
            <MessageSeenIndicator
              messageId={message.id}
              conversationId={conversationId}
              conversationType={conversationType}
              participants={participants}
              senderAddress={message.senderAddress}
              timestamp={message.timestamp}
              isOwnMessage={isSent}
              readReceipts={readReceipts.filter(r => r.messageId === message.id)}
            />
          </div>
        </div>

        {isSent && showAvatar && (
          <div className="w-8 h-8 flex-shrink-0" /> // Spacer for alignment
        )}
      </div>

      <MessageContextMenu
        isVisible={contextMenu.visible}
        position={{ x: contextMenu.x, y: contextMenu.y }}
        isSentByMe={isSent}
        hasMedia={message.payloadType === 'file'}
        onClose={() => setContextMenu({ visible: false, x: 0, y: 0 })}
        onReply={onReply}
        onCopy={onCopy}
        onForward={onForward}
        onEdit={onEdit}
        onDelete={onDelete}
        onDeleteForMe={onDeleteForMe}
        onUnsend={onUnsend}
        onViewInfo={onViewInfo}
        onSaveMedia={onSaveMedia}
        onReaction={onReaction}
      />
    </>
  );
}
