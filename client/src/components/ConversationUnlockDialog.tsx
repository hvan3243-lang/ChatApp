import React from 'react';
import { Lock, Unlock, Shield, Clock } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface ConversationUnlockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function ConversationUnlockDialog({
  open,
  onOpenChange,
  onConfirm
}: ConversationUnlockDialogProps) {
  const handleConfirm = () => {
    onConfirm();
    onOpenChange(false);
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader className="text-center space-y-4">
          <div className="flex items-center justify-center w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-blue-500 to-purple-600">
            <Unlock className="w-8 h-8 text-white" />
          </div>
          <div>
            <AlertDialogTitle className="text-xl">Mở khóa hội thoại</AlertDialogTitle>
            <AlertDialogDescription className="text-base mt-2">
              Bạn có muốn mở khóa hội thoại này để xem lại nội dung tin nhắn không?
            </AlertDialogDescription>
          </div>
        </AlertDialogHeader>
        
        <div className="space-y-3 py-4">
          <div className="flex items-start gap-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
            <Shield className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
            <div className="text-sm">
              <p className="font-medium text-blue-900 dark:text-blue-100">Bảo mật</p>
              <p className="text-blue-700 dark:text-blue-300">
                Sau khi mở khóa, bạn có thể xem lại nội dung tin nhắn của mình
              </p>
            </div>
          </div>
          
          <div className="flex items-start gap-3 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
            <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
            <div className="text-sm">
              <p className="font-medium text-amber-900 dark:text-amber-100">Tự động khóa</p>
              <p className="text-amber-700 dark:text-amber-300">
                Hội thoại sẽ tự động khóa lại sau 5 phút hoặc khi bạn thoát ứng dụng
              </p>
            </div>
          </div>
        </div>
        
        <AlertDialogFooter>
          <AlertDialogCancel>Hủy</AlertDialogCancel>
          <AlertDialogAction 
            onClick={handleConfirm}
            className="bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700"
          >
            <Unlock className="w-4 h-4 mr-2" />
            Mở khóa
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
