import React, { useState, useRef, useEffect } from 'react';
import { 
  MoreHorizontal, 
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
  ThumbsUp
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface MessageContextMenuProps {
  isVisible: boolean;
  position: { x: number; y: number };
  isSentByMe: boolean;
  hasMedia: boolean;
  onClose: () => void;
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
}

const QUICK_REACTIONS = ['❤️', '😂', '👍'];

export function MessageContextMenu({
  isVisible,
  position,
  isSentByMe,
  hasMedia,
  onClose,
  onReply,
  onCopy,
  onForward,
  onEdit,
  onDelete,
  onDeleteForMe,
  onUnsend,
  onViewInfo,
  onSaveMedia,
  onReaction
}: MessageContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [showReactions, setShowReactions] = useState(false);

  useEffect(() => {
    if (!isVisible) {
      setShowReactions(false);
      return;
    }

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isVisible, onClose]);

  if (!isVisible) return null;

  const handleAction = (action: () => void) => {
    action();
    onClose();
  };

  const handleReaction = (emoji: string) => {
    if (onReaction) {
      onReaction(emoji);
    }
    onClose();
  };

  // Calculate menu position to stay within viewport
  const menuStyle: React.CSSProperties = {
    position: 'fixed',
    top: Math.min(position.y, window.innerHeight - 400),
    left: Math.min(position.x, window.innerWidth - 280),
    zIndex: 9999,
  };

  return (
    <div
      ref={menuRef}
      style={menuStyle}
      className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden min-w-[260px] animate-in fade-in-0 zoom-in-95 duration-200"
    >
      {/* Quick Reactions */}
      <div className="flex items-center justify-center gap-2 p-3 bg-gray-50 dark:bg-gray-750 border-b border-gray-200 dark:border-gray-700">
        {QUICK_REACTIONS.map((emoji) => (
          <button
            key={emoji}
            onClick={() => handleReaction(emoji)}
            className="emoji-button force-text-emoji w-10 h-10 rounded-full bg-white dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 flex items-center justify-center text-lg transition-all duration-150 hover:scale-110 shadow-sm"
          >
            {emoji}
          </button>
        ))}
        <button
          onClick={() => setShowReactions(!showReactions)}
          className="w-10 h-10 rounded-full bg-white dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 flex items-center justify-center transition-all duration-150 hover:scale-110 shadow-sm"
        >
          <Smile className="w-4 h-4 text-gray-600 dark:text-gray-300" />
        </button>
      </div>

      {/* Extended Reactions */}
      {showReactions && (
        <div className="p-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-750">
          <div className="grid grid-cols-6 gap-2">
            {['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩'].map((emoji) => (
              <button
                key={emoji}
                onClick={() => handleReaction(emoji)}
                className="w-8 h-8 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 flex items-center justify-center text-sm transition-colors duration-150"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Actions */}
      <div className="py-1">
        <MenuItem
          icon={<Reply className="w-4 h-4" />}
          label="Trả lời"
          onClick={() => handleAction(onReply)}
        />
        
        <MenuItem
          icon={<Copy className="w-4 h-4" />}
          label="Sao chép"
          onClick={() => handleAction(onCopy)}
        />
        
        <MenuItem
          icon={<Forward className="w-4 h-4" />}
          label="Chuyển tiếp"
          onClick={() => handleAction(onForward)}
        />

        {hasMedia && onSaveMedia && (
          <MenuItem
            icon={<Download className="w-4 h-4" />}
            label="Lưu media"
            onClick={() => handleAction(onSaveMedia)}
          />
        )}



        {/* Separator */}
        <div className="h-px bg-gray-200 dark:bg-gray-700 my-1" />

        {/* Sender-only actions */}
        {isSentByMe && (
          <>
            {onEdit && (
              <MenuItem
                icon={<Edit3 className="w-4 h-4" />}
                label="Chỉnh sửa"
                onClick={() => handleAction(onEdit)}
              />
            )}
            
            {onUnsend && (
              <MenuItem
                icon={<RotateCcw className="w-4 h-4" />}
                label="Thu hồi"
                onClick={() => handleAction(onUnsend)}
              />
            )}
          </>
        )}

        {/* Delete actions */}
        {onDeleteForMe && (
          <MenuItem
            icon={<Trash2 className="w-4 h-4" />}
            label="Xóa với tôi"
            onClick={() => handleAction(onDeleteForMe)}
          />
        )}

        
      </div>
    </div>
  );
}

interface MenuItemProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  variant?: 'default' | 'danger';
}

function MenuItem({ icon, label, onClick, variant = 'default' }: MenuItemProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors duration-150',
        variant === 'danger'
          ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20'
          : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
      )}
    >
      <span className="flex-shrink-0">{icon}</span>
      <span>{label}</span>
    </button>
  );
}
