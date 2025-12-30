import React from 'react';
import { MoreHorizontal, Trash2, Copy, Share2, Flag, CornerDownRight, Edit2, Undo2, Eye, Download, Info } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';

interface Props {
  onReply?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onDeleteForMe?: () => void;
  onUnsend?: () => void;
  onCopy?: () => void;
  onForward?: () => void;
  onPin?: () => void;
  onMarkUnread?: () => void;
  onViewInfo?: () => void;
  onSaveMedia?: () => void;
  className?: string;
  showTrigger?: boolean;
  isSentByMe?: boolean;
  hasMedia?: boolean;
}

export default function MessageMenu({ 
  onReply, onEdit, onDelete, onDeleteForMe, onUnsend, onCopy, onForward, onPin, onMarkUnread, 
  onViewInfo, onSaveMedia, className, showTrigger = true, isSentByMe = false, hasMedia = false 
}: Props) {
  const content = (
    <div className="min-w-[200px] bg-slate-800 text-white rounded-lg overflow-hidden shadow-lg">
      <div className="flex flex-col">
        <button className="flex items-center justify-between px-4 py-3 text-base hover:bg-slate-700" onClick={() => onReply && onReply()}>
          <span>Trả lời</span>
          <CornerDownRight className="w-5 h-5 opacity-90" />
        </button>

        <div className="border-t border-slate-700" />

        <button className="flex items-center justify-between px-4 py-3 text-base hover:bg-slate-700" onClick={() => onCopy && onCopy()}>
          <span>Sao chép</span>
          <Copy className="w-5 h-5 opacity-90" />
        </button>

        <div className="border-t border-slate-700" />

        <button className="flex items-center justify-between px-4 py-3 text-base hover:bg-slate-700" onClick={() => onForward && onForward()}>
          <span>Chuyển tiếp</span>
          <Share2 className="w-5 h-5 opacity-90" />
        </button>

        {hasMedia && (
          <>
            <div className="border-t border-slate-700" />
            <button className="flex items-center justify-between px-4 py-3 text-base hover:bg-slate-700" onClick={() => onSaveMedia && onSaveMedia()}>
              <span>Lưu media</span>
              <Download className="w-5 h-5 opacity-90" />
            </button>
          </>
        )}

        <div className="border-t border-slate-700" />

        <button className="flex items-center justify-between px-4 py-3 text-base hover:bg-slate-700" onClick={() => onViewInfo && onViewInfo()}>
          <span>Xem thông tin</span>
          <Info className="w-5 h-5 opacity-90" />
        </button>

        {isSentByMe && (
          <>
            <div className="border-t border-slate-700" />
            <button className="flex items-center justify-between px-4 py-3 text-base hover:bg-slate-700" onClick={() => onEdit && onEdit()}>
              <span>Chỉnh sửa</span>
              <Edit2 className="w-5 h-5 opacity-90" />
            </button>

            <div className="border-t border-slate-700" />
            <button className="flex items-center justify-between px-4 py-3 text-base hover:bg-slate-700" onClick={() => onUnsend && onUnsend()}>
              <span>Thu hồi</span>
              <Undo2 className="w-5 h-5 opacity-90" />
            </button>
          </>
        )}

        <div className="border-t border-slate-700" />

        <button className="flex items-center justify-between px-4 py-3 text-base hover:bg-slate-700" onClick={() => onDeleteForMe && onDeleteForMe()}>
          <span>Xóa với tôi</span>
          <Trash2 className="w-5 h-5 opacity-90" />
        </button>

        
      </div>
    </div>
  );

  return (
    <div className={className}>
      {showTrigger ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label="More" className="p-1 rounded hover:bg-muted">
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="!p-0 bg-transparent shadow-none">
            <DropdownMenuItem className="flex items-center justify-between px-4 py-3 hover:bg-slate-700" onSelect={() => onReply && onReply()}>
              <span>Trả lời</span>
              <CornerDownRight className="w-5 h-5 opacity-90" />
            </DropdownMenuItem>
            <DropdownMenuSeparator className="border-slate-700" />

            <DropdownMenuItem className="flex items-center justify-between px-4 py-3 hover:bg-slate-700" onSelect={() => onCopy && onCopy()}>
              <span>Sao chép</span>
              <Copy className="w-5 h-5 opacity-90" />
            </DropdownMenuItem>
            <DropdownMenuSeparator className="border-slate-700" />

            <DropdownMenuItem className="flex items-center justify-between px-4 py-3 hover:bg-slate-700" onSelect={() => onForward && onForward()}>
              <span>Chuyển tiếp</span>
              <Share2 className="w-5 h-5 opacity-90" />
            </DropdownMenuItem>

            {hasMedia && (
              <>
                <DropdownMenuSeparator className="border-slate-700" />
                <DropdownMenuItem className="flex items-center justify-between px-4 py-3 hover:bg-slate-700" onSelect={() => onSaveMedia && onSaveMedia()}>
                  <span>Lưu media</span>
                  <Download className="w-5 h-5 opacity-90" />
                </DropdownMenuItem>
              </>
            )}

            <DropdownMenuSeparator className="border-slate-700" />
            <DropdownMenuItem className="flex items-center justify-between px-4 py-3 hover:bg-slate-700" onSelect={() => onViewInfo && onViewInfo()}>
              <span>Xem thông tin</span>
              <Info className="w-5 h-5 opacity-90" />
            </DropdownMenuItem>

            {isSentByMe && (
              <>
                <DropdownMenuSeparator className="border-slate-700" />
                <DropdownMenuItem className="flex items-center justify-between px-4 py-3 hover:bg-slate-700" onSelect={() => onEdit && onEdit()}>
                  <span>Chỉnh sửa</span>
                  <Edit2 className="w-5 h-5 opacity-90" />
                </DropdownMenuItem>

                <DropdownMenuSeparator className="border-slate-700" />
                <DropdownMenuItem className="flex items-center justify-between px-4 py-3 hover:bg-slate-700" onSelect={() => onUnsend && onUnsend()}>
                  <span>Thu hồi</span>
                  <Undo2 className="w-5 h-5 opacity-90" />
                </DropdownMenuItem>
              </>
            )}

            <DropdownMenuSeparator className="border-slate-700" />
            <DropdownMenuItem className="flex items-center justify-between px-4 py-3 hover:bg-slate-700" onSelect={() => onDeleteForMe && onDeleteForMe()}>
              <span>Xóa với tôi</span>
              <Trash2 className="w-5 h-5 opacity-90" />
            </DropdownMenuItem>

            

          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        content
      )}
    </div>
  );
}
