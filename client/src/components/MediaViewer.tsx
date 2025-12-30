import React, { useState, useEffect } from 'react';
import { X, Download, Share2, ZoomIn, ZoomOut, RotateCw, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Message } from '@shared/schema';

interface MediaViewerProps {
  message: Message | null;
  isOpen: boolean;
  onClose: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

export function MediaViewer({
  message,
  isOpen,
  onClose,
  onNext,
  onPrevious,
  hasNext = false,
  hasPrevious = false
}: MediaViewerProps) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Reset state when message changes
  useEffect(() => {
    if (message) {
      setZoom(1);
      setRotation(0);
      setPosition({ x: 0, y: 0 });
    }
  }, [message?.id]);

  // Handle keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          onClose();
          break;
        case 'ArrowLeft':
          if (hasPrevious) onPrevious?.();
          break;
        case 'ArrowRight':
          if (hasNext) onNext?.();
          break;
        case '+':
        case '=':
          setZoom(prev => Math.min(prev * 1.2, 5));
          break;
        case '-':
          setZoom(prev => Math.max(prev / 1.2, 0.1));
          break;
        case '0':
          setZoom(1);
          setPosition({ x: 0, y: 0 });
          break;
        case 'r':
          setRotation(prev => (prev + 90) % 360);
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, hasNext, hasPrevious, onNext, onPrevious, onClose]);

  if (!isOpen || !message) return null;

  const isImage = message.payloadType === 'file' && 
    (message as any).fileMime?.startsWith('image/');
  const isVideo = message.payloadType === 'file' && 
    (message as any).fileMime?.startsWith('video/');

  const fileUrl = (message as any).fileData || `/api/files/${message.fileCid}`;
  const fileName = message.fileName || 'Unknown file';

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom > 1) {
      setIsDragging(true);
      setDragStart({
        x: e.clientX - position.x,
        y: e.clientY - position.y
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && zoom > 1) {
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: fileName,
          url: fileUrl
        });
      } catch (error) {

      }
    } else {
      // Fallback: copy to clipboard
      navigator.clipboard.writeText(fileUrl);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center">
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 z-10 bg-gradient-to-b from-black/50 to-transparent p-4">
        <div className="flex items-center justify-between text-white">
          <div className="flex-1 min-w-0">
            <h3 className="font-medium truncate">{fileName}</h3>
            <p className="text-sm text-white/70">
              {isImage ? 'Hình ảnh' : isVideo ? 'Video' : 'File'}
            </p>
          </div>
          
          <div className="flex items-center gap-2 ml-4">
            {/* Navigation */}
            {(hasNext || hasPrevious) && (
              <>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-white hover:bg-white/20"
                  onClick={onPrevious}
                  disabled={!hasPrevious}
                >
                  <ChevronLeft className="w-5 h-5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-white hover:bg-white/20"
                  onClick={onNext}
                  disabled={!hasNext}
                >
                  <ChevronRight className="w-5 h-5" />
                </Button>
              </>
            )}
            
            {/* Actions */}
            <Button
              size="icon"
              variant="ghost"
              className="text-white hover:bg-white/20"
              onClick={handleDownload}
            >
              <Download className="w-5 h-5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="text-white hover:bg-white/20"
              onClick={handleShare}
            >
              <Share2 className="w-5 h-5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="text-white hover:bg-white/20"
              onClick={onClose}
            >
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Media Content */}
      <div 
        className="flex-1 flex items-center justify-center p-16 cursor-move"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {isImage ? (
          <img
            src={fileUrl}
            alt={fileName}
            className={cn(
              "max-w-full max-h-full object-contain transition-transform",
              isDragging ? "cursor-grabbing" : zoom > 1 ? "cursor-grab" : "cursor-default"
            )}
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg) translate(${position.x / zoom}px, ${position.y / zoom}px)`,
            }}
            draggable={false}
          />
        ) : isVideo ? (
          <video
            src={fileUrl}
            controls
            className="max-w-full max-h-full"
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg) translate(${position.x / zoom}px, ${position.y / zoom}px)`,
            }}
          />
        ) : (
          <div className="text-center text-white">
            <div className="w-24 h-24 mx-auto mb-4 bg-white/20 rounded-lg flex items-center justify-center">
              <span className="text-2xl">📄</span>
            </div>
            <p className="text-lg font-medium mb-2">{fileName}</p>
            <p className="text-white/70 mb-4">Không thể xem trước file này</p>
            <Button onClick={handleDownload} className="bg-white text-black hover:bg-white/90">
              <Download className="w-4 h-4 mr-2" />
              Tải xuống
            </Button>
          </div>
        )}
      </div>

      {/* Controls */}
      {(isImage || isVideo) && (
        <div className="absolute bottom-0 left-0 right-0 z-10 bg-gradient-to-t from-black/50 to-transparent p-4">
          <div className="flex items-center justify-center gap-2">
            <Button
              size="icon"
              variant="ghost"
              className="text-white hover:bg-white/20"
              onClick={() => setZoom(prev => Math.max(prev / 1.2, 0.1))}
            >
              <ZoomOut className="w-5 h-5" />
            </Button>
            
            <span className="text-white text-sm min-w-[60px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            
            <Button
              size="icon"
              variant="ghost"
              className="text-white hover:bg-white/20"
              onClick={() => setZoom(prev => Math.min(prev * 1.2, 5))}
            >
              <ZoomIn className="w-5 h-5" />
            </Button>
            
            {isImage && (
              <Button
                size="icon"
                variant="ghost"
                className="text-white hover:bg-white/20 ml-2"
                onClick={() => setRotation(prev => (prev + 90) % 360)}
              >
                <RotateCw className="w-5 h-5" />
              </Button>
            )}
            
            <Button
              size="sm"
              variant="ghost"
              className="text-white hover:bg-white/20 ml-2"
              onClick={() => {
                setZoom(1);
                setRotation(0);
                setPosition({ x: 0, y: 0 });
              }}
            >
              Reset
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
