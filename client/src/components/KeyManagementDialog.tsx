import { useState } from 'react';
import { Key, Download, Upload, RotateCw, ShieldCheck, AlertTriangle, Copy, Check } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { 
  generateKeyPair, 
  encryptKeyStore, 
  decryptKeyStore, 
  truncateAddress 
} from '@/lib/crypto';
import { 
  saveKeyPair, 
  getKeyPair, 
  saveEncryptedKeyStore, 
  getEncryptedKeyStore 
} from '@/lib/storage';
import type { EncryptedKeyStore } from '@shared/schema';

interface KeyManagementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function KeyManagementDialog({ open, onOpenChange }: KeyManagementDialogProps) {
  const { keyPair, user } = useAuth();
  const { toast } = useToast();
  const [backupPassword, setBackupPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function handleRotateKeys() {
    if (!confirm('Xoay khóa sẽ tạo các khóa mã hóa mới. Bạn sẽ cần thiết lập lại kênh bảo mật với các liên hệ của mình. Tiếp tục?')) {
      return;
    }

    setIsProcessing(true);
    try {
      const newKeyPair = await generateKeyPair();
      await saveKeyPair(newKeyPair);

      toast({
        title: 'Xoay khóa thành công',
        description: 'Đã tạo khóa mã hóa mới. Vui lòng sao lưu khóa của bạn.',
      });

      window.location.reload();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Xoay khóa thất bại',
        description: 'Xoay khóa không thành công. Vui lòng thử lại.',
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleBackupKeys() {
    if (!keyPair || !backupPassword) return;

      if (backupPassword.length < 8) {
      toast({
        variant: 'destructive',
        title: 'Mật khẩu yếu',
        description: 'Mật khẩu phải có ít nhất 8 ký tự',
      });
      return;
    }

    setIsProcessing(true);
    try {
      const encrypted = await encryptKeyStore(keyPair, backupPassword);
      await saveEncryptedKeyStore(encrypted);

      const blob = new Blob([JSON.stringify(encrypted, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chatapp-keystore-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);

      toast({
        title: 'Đã xuất keystore',
        description: 'Keystore được mã hóa đã được tải xuống. Hãy giữ an toàn!',
      });

      setBackupPassword('');
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Xuất thất bại',
        description: 'Xuất keystore không thành công. Vui lòng thử lại.',
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleRestoreKeys(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !restorePassword) return;

    setIsProcessing(true);
    try {
      const text = await file.text();
      const encrypted: EncryptedKeyStore = JSON.parse(text);

      const decrypted = await decryptKeyStore(encrypted, restorePassword);
      await saveKeyPair(decrypted);

      toast({
        title: 'Đã khôi phục keystore',
        description: 'Khóa của bạn đã được khôi phục thành công.',
      });

      setRestorePassword('');
      window.location.reload();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Khôi phục thất bại',
        description: 'Keystore hoặc mật khẩu không hợp lệ. Vui lòng thử lại.',
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function copyToClipboard(text: string, type: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(type);
    setTimeout(() => setCopiedKey(null), 2000);
    
    toast({
      title: 'Đã sao chép',
      description: `${type} đã được sao chép`,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Key className="w-5 h-5" />
            Quản lý khóa
          </DialogTitle>
          <DialogDescription>
            Quản lý khóa mã hóa, sao lưu và khôi phục keystore của bạn
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="current" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="current">Khóa hiện tại</TabsTrigger>
            <TabsTrigger value="backup">Sao lưu</TabsTrigger>
            <TabsTrigger value="restore">Khôi phục</TabsTrigger>
          </TabsList>

          <TabsContent value="current" className="space-y-4">
            <Card>
              <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-status-online" />
                  Khóa mã hóa đang hoạt động
                </CardTitle>
                <CardDescription>
                  Khóa công khai hiện tại của bạn dùng cho mã hóa đầu cuối
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Khóa công khai</Label>
                  <div className="flex gap-2">
                    <Input
                      value={keyPair?.publicKey.slice(0, 60) + '...'}
                      readOnly
                      className="font-mono text-xs"
                    />
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => keyPair && copyToClipboard(keyPair.publicKey, 'Khóa công khai')}
                    >
                      {copiedKey === 'Khóa công khai' ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Địa chỉ Ethereum</Label>
                  <div className="flex gap-2">
                    <Input
                      value={user?.ethereumAddress || ''}
                      readOnly
                      className="font-mono"
                    />
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => user && copyToClipboard(user.ethereumAddress, 'Địa chỉ')}
                    >
                      {copiedKey === 'Địa chỉ' ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="pt-4 border-t space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">Xoay khóa</p>
                      <p className="text-sm text-muted-foreground">
                        Tạo khóa mã hóa mới để đảm bảo forward secrecy
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      onClick={handleRotateKeys}
                      disabled={isProcessing}
                      className="gap-2"
                    >
                      <RotateCw className="w-4 h-4" />
                      Xoay khóa
                    </Button>
                  </div>
                  <div className="flex items-start gap-2 p-3 bg-muted rounded-lg">
                    <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-muted-foreground">
                      Xoay khóa sẽ làm vô hiệu các phiên mã hóa hiện có. Hãy sao lưu khóa hiện tại trước.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="backup" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Xuất Keystore được mã hóa</CardTitle>
                <CardDescription>
                  Tải xuống khóa của bạn ở định dạng được mã hóa và bảo vệ bằng mật khẩu
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="backup-password">Mật khẩu mã hóa</Label>
                  <Input
                    id="backup-password"
                    type="password"
                    placeholder="Nhập mật khẩu mạnh"
                    value={backupPassword}
                    onChange={(e) => setBackupPassword(e.target.value)}
                    data-testid="input-backup-password"
                  />
                  <p className="text-xs text-muted-foreground">
                    Tối thiểu 8 ký tự. Sử dụng mật khẩu mạnh và duy nhất.
                  </p>
                </div>

                <Button
                  onClick={handleBackupKeys}
                  disabled={!backupPassword || isProcessing}
                  className="w-full gap-2"
                  data-testid="button-export-keystore"
                >
                  <Download className="w-4 h-4" />
                  Xuất Keystore
                </Button>

                <div className="flex items-start gap-2 p-3 bg-muted rounded-lg">
                  <ShieldCheck className="w-4 h-4 text-status-online mt-0.5 flex-shrink-0" />
                  <div className="text-xs text-muted-foreground space-y-1">
                    <p className="font-medium text-foreground">Keystore của bạn được mã hóa bằng:</p>
                    <ul className="list-disc list-inside space-y-0.5 ml-1">
                      <li>PBKDF2 với 100,000 lần lặp</li>
                      <li>Mã hóa AES-256-GCM</li>
                      <li>Salt và IV ngẫu nhiên cho mỗi lần xuất</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="restore" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Khôi phục từ Keystore</CardTitle>
                <CardDescription>
                  Nhập tệp keystore đã được xuất và mã hóa trước đó
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="restore-password">Mật khẩu giải mã</Label>
                  <Input
                    id="restore-password"
                    type="password"
                    placeholder="Nhập mật khẩu keystore của bạn"
                    value={restorePassword}
                    onChange={(e) => setRestorePassword(e.target.value)}
                    data-testid="input-restore-password"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="keystore-file">Tệp keystore</Label>
                  <Input
                    id="keystore-file"
                    type="file"
                    accept=".json"
                    onChange={handleRestoreKeys}
                    disabled={!restorePassword || isProcessing}
                    data-testid="input-keystore-file"
                  />
                </div>

                <div className="flex items-start gap-2 p-3 bg-destructive/10 rounded-lg">
                  <AlertTriangle className="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-destructive">
                      Khôi phục sẽ thay thế khóa hiện tại của bạn. Hãy chắc chắn rằng bạn đã sao lưu khóa hiện tại.
                    </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
