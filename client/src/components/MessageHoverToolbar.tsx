import React from 'react';
import { 
  Reply, 
  Copy, 
  Forward, 
  Edit3, 
  Trash2, 
  Download, 
  Info,
  RotateCcw,
  Heart,
  Smile,
  ThumbsUp,
  MoreHorizontal
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface MessageHoverToolbarProps {
  isVisible: boolean;
  isSentByMe: boolean;
  hasMedia: boolean;
  position: 'left' | 'right';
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
  onMoreOptions?: () => void;
}

const QUICK_REACTIONS = ['❤️', '😂', '👍'];

export function MessageHoverToolbar({
  isVisible,
  isSentByMe,
  hasMedia,
  position,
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
  onMoreOptions
}: MessageHoverToolbarProps) {
  if (!isVisible) return null;

  return (
    <div
      className={cn(
        'absolute z-10 flex items-center gap-1 bg-white dark:bg-gray-800 rounded-full shadow-lg border border-gray-200 dark:border-gray-700 px-2 py-1 transition-all duration-200',
        'animate-in fade-in-0 zoom-in-95',
        position === 'right' ? 'right-0 top-0 -translate-y-full -translate-x-2' : 'left-0 top-0 -translate-y-full translate-x-2'
      )}
    >
      {/* Quick Reactions */}
      {QUICK_REACTIONS.map((emoji) => (
        <button
          key={emoji}
          onClick={() => onReaction?.(emoji)}
          className="w-8 h-8 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center text-sm transition-colors duration-150 hover:scale-110"
          title={`React ${emoji}`}
        >
          {emoji}
        </button>
      ))}

      {/* Divider */}
      <div className="w-px h-6 bg-gray-200 dark:bg-gray-600 mx-1" />

      {/* Main Actions */}
      <ToolbarButton
        icon={<Reply className="w-4 h-4" />}
        onClick={onReply}
        tooltip="Trả lời"
      />

      <ToolbarButton
        icon={<Copy className="w-4 h-4" />}
        onClick={onCopy}
        tooltip="Sao chép"
      />

      <ToolbarButton
        icon={<Forward className="w-4 h-4" />}
        onClick={onForward}
        tooltip="Chuyển tiếp"
      />

      {/* Sender-only actions */}
      {isSentByMe && onEdit && (
        <ToolbarButton
          icon={<Edit3 className="w-4 h-4" />}
          onClick={onEdit}
          tooltip="Chỉnh sửa"
        />
      )}

      {isSentByMe && onUnsend && (
        <ToolbarButton
          icon={<RotateCcw className="w-4 h-4" />}
          onClick={onUnsend}
          tooltip="Thu hồi"
        />
      )}

      {/* Media actions */}
      {hasMedia && onSaveMedia && (
        <ToolbarButton
          icon={<Download className="w-4 h-4" />}
          onClick={onSaveMedia}
          tooltip="Lưu media"
        />
      )}

      {/* More options */}
      {onMoreOptions && (
        <ToolbarButton
          icon={<MoreHorizontal className="w-4 h-4" />}
          onClick={onMoreOptions}
          tooltip="Thêm tùy chọn"
        />
      )}
    </div>
  );
}

interface ToolbarButtonProps {
  icon: React.ReactNode;
  onClick: () => void;
  tooltip: string;
  variant?: 'default' | 'danger';
}

function ToolbarButton({ icon, onClick, tooltip, variant = 'default' }: ToolbarButtonProps) {
  return (
    <button
      onClick={onClick}
      title={tooltip}
      className={cn(
        'w-8 h-8 rounded-full flex items-center justify-center transition-all duration-150 hover:scale-110',
        variant === 'danger'
          ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20'
          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
      )}
    >
      {icon}
    </button>
  );
}
