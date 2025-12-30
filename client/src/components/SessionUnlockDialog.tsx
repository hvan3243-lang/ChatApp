import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Lock } from 'lucide-react';
import { useSessionUnlock } from '@/contexts/SessionUnlockContext';

export function SessionUnlockDialog() {
  const { showUnlockDialog, setShowUnlockDialog, unlockSession } = useSessionUnlock();
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleUnlock = async () => {
    if (!password.trim()) return;
    
    setIsLoading(true);
    const success = unlockSession(password);
    
    if (success) {
      setPassword('');
    }
    setIsLoading(false);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleUnlock();
    }
  };

  return (
    <Dialog open={showUnlockDialog} onOpenChange={setShowUnlockDialog}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-blue-600" />
            Mở khóa tin nhắn
          </DialogTitle>
          <DialogDescription>
            Nhập mật khẩu để xem lại tin nhắn cũ. Tin nhắn mới vẫn gửi được bình thường.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="password">Mật khẩu</Label>
            <Input
              id="password"
              type="password"
              placeholder="Nhập mật khẩu..."
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyPress={handleKeyPress}
              disabled={isLoading}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              Mật khẩu mặc định: 12345678
            </p>
          </div>
          
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowUnlockDialog(false);
                setPassword('');
              }}
              disabled={isLoading}
            >
              Bỏ qua
            </Button>
            <Button
              onClick={handleUnlock}
              disabled={!password.trim() || isLoading}
            >
              {isLoading ? 'Đang mở khóa...' : 'Mở khóa'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
