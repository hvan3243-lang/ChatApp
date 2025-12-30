import { useState, useEffect, useRef } from 'react';
import { Settings, User, Shield, Network, LogOut, Trash2, Copy } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';

import { useAuth } from '@/contexts/AuthContext';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { useToast } from '@/hooks/use-toast';
import { clearAllData, getAvatar } from '@/lib/storage';
import { useLocation } from 'wouter';

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenKeyManagement: () => void;
}

export function SettingsDialog({ open, onOpenChange, onOpenKeyManagement }: SettingsDialogProps) {
  const { user, updateDisplayName, logout, updateAvatar } = useAuth();
  const { isConnected } = useWebSocket();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [theme, setTheme] = useState<string>(() => typeof window !== 'undefined' ? localStorage.getItem('theme') || 'system' : 'system');
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => typeof window !== 'undefined' ? (localStorage.getItem('notifications') !== 'false') : true);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(() => (user as any)?.avatarDataUrl || null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load avatar from storage/localStorage on mount so it shows even if auth isn't ready
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        let data = await getAvatar();
        if (!data && typeof window !== 'undefined') data = localStorage.getItem('avatarDataUrl') || undefined;
        if (mounted && data) setAvatarPreview(data);
      } catch (e) {
        // ignore
      }
    })();
    return () => { mounted = false; };
  }, []);

  function handleSaveProfile() {
    if (displayName.trim()) {
      updateDisplayName(displayName.trim());
      toast({
        title: 'Đã cập nhật hồ sơ',
        description: 'Tên hiển thị của bạn đã được lưu',
      });
    }
  }

  function handleCopyAddress() {
    if (!user?.ethereumAddress) return;
    try {
      navigator.clipboard.writeText(user.ethereumAddress);
      toast({ title: 'Đã sao chép', description: 'Địa chỉ Ethereum đã được sao chép vào clipboard' });
    } catch {
      toast({ variant: 'destructive', title: 'Không thành công', description: 'Không thể sao chép địa chỉ' });
    }
  }

  function onSelectAvatarFile(file?: File) {
    if (!file) return;
    setAvatarFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setAvatarPreview(result);
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveAvatar() {
    if (!avatarPreview) return;
    try {
      await updateAvatar(avatarPreview);
      toast({ title: 'Đã lưu ảnh', description: 'Ảnh đại diện đã được cập nhật' });
      setAvatarFile(null);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể lưu ảnh' });
    }
  }

  function handleRemoveAvatar() {
    setAvatarPreview(null);
    setAvatarFile(null);
    updateAvatar('');
    toast({ title: 'Đã xóa ảnh' });
  }



  function handleThemeChange(next: string) {
    setTheme(next);
    try { localStorage.setItem('theme', next); } catch {}
    toast({ title: 'Đã cập nhật giao diện', description: `Giao diện được đặt thành ${next}` });
  }

  // Apply theme to document: supports 'light', 'dark', and 'system'
  function applyThemeToDocument(t: string) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (t === 'dark') {
      root.classList.add('dark');
    } else if (t === 'light') {
      root.classList.remove('dark');
    } else {
      try {
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (prefersDark) root.classList.add('dark');
        else root.classList.remove('dark');
      } catch {
        root.classList.remove('dark');
      }
    }
  }

  function toggleNotifications() {
    const next = !notificationsEnabled;
    setNotificationsEnabled(next);
    try { localStorage.setItem('notifications', String(next)); } catch {}
    toast({ title: next ? 'Đã bật thông báo' : 'Đã tắt thông báo' });
  }

  useEffect(() => {
    // ensure theme is applied on mount
    try {
      const stored = typeof window !== 'undefined' ? (localStorage.getItem('theme') || theme) : theme;
      setTheme(stored);
      applyThemeToDocument(stored);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Listen to OS theme changes when in system mode
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if (theme === 'system') applyThemeToDocument('system');
    };
    try {
      if (mq.addEventListener) mq.addEventListener('change', handler as EventListener);
      else mq.addListener(handler as any);
    } catch {}
    return () => {
      try {
        if (mq.removeEventListener) mq.removeEventListener('change', handler as EventListener);
        else mq.removeListener(handler as any);
      } catch {}
    };
  }, [theme]);

  async function handleLogout() {
    if (!confirm('Bạn có chắc muốn đăng xuất? Hãy chắc rằng bạn đã sao lưu khóa của mình.')) {
      return;
    }

    await logout();
    onOpenChange(false);
    setLocation('/login');
    
    toast({
      title: 'Đã đăng xuất',
      description: 'Bạn đã đăng xuất thành công',
    });
  }

  async function handleClearData() {
    if (!confirm('Hành động này sẽ xóa tất cả tin nhắn, cuộc trò chuyện và tệp của bạn. Khóa của bạn sẽ được giữ lại. Tiếp tục?')) {
      return;
    }

    if (!confirm('Bạn có hoàn toàn chắc chắn? Hành động này không thể hoàn tác.')) {
      return;
    }

    await clearAllData();
    
    toast({
      title: 'Đã xóa dữ liệu',
      description: 'Tất cả tin nhắn và cuộc trò chuyện đã bị xóa',
    });

    window.location.reload();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full max-w-6xl max-h-[95vh] md:overflow-hidden overflow-y-auto p-0 mobile-scroll">
        <div className="flex flex-col min-h-full md:h-full">
          <DialogHeader className="px-4 md:px-6 py-3 md:py-4 border-b bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-gray-800 dark:to-gray-900 sticky top-0 z-10">
            <DialogTitle className="flex items-center gap-3 text-lg md:text-xl font-semibold">
              <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
                <Settings className="w-4 h-4 md:w-5 md:h-5 text-blue-600 dark:text-blue-400" />
              </div>
              Cài đặt
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto mobile-scroll">
            <Tabs defaultValue="account" className="w-full h-full">
              <div className="px-4 md:px-6 py-3 md:py-4 border-b bg-gray-50/50 dark:bg-gray-800/50 sticky top-0 z-10 bg-background">
                <TabsList className="grid w-full max-w-lg grid-cols-3 bg-white dark:bg-gray-800 shadow-sm text-xs md:text-sm">
                  <TabsTrigger value="account" className="flex items-center gap-1 md:gap-2 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 dark:data-[state=active]:bg-blue-900 dark:data-[state=active]:text-blue-300 px-2 md:px-3">
                    <User className="w-3 h-3 md:w-4 md:h-4" />
                    <span className="hidden sm:inline">Tài khoản</span>
                    <span className="sm:hidden">TK</span>
                  </TabsTrigger>
                  <TabsTrigger value="security" className="flex items-center gap-1 md:gap-2 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 dark:data-[state=active]:bg-blue-900 dark:data-[state=active]:text-blue-300 px-2 md:px-3">
                    <Shield className="w-3 h-3 md:w-4 md:h-4" />
                    <span className="hidden sm:inline">Bảo mật</span>
                    <span className="sm:hidden">BM</span>
                  </TabsTrigger>
                  <TabsTrigger value="network" className="flex items-center gap-1 md:gap-2 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 dark:data-[state=active]:bg-blue-900 dark:data-[state=active]:text-blue-300 px-2 md:px-3">
                    <Network className="w-3 h-3 md:w-4 md:h-4" />
                    <span className="hidden sm:inline">Mạng</span>
                    <span className="sm:hidden">M</span>
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="account" className="p-4 md:p-6 space-y-4 md:space-y-6 mobile-scroll">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Avatar Section */}
                  <div className="lg:col-span-1 flex flex-col items-center space-y-6">
                    <div className="relative group">
                      <div className="relative w-40 h-40 rounded-full bg-gradient-to-br from-blue-100 to-indigo-100 dark:from-blue-900 dark:to-indigo-900 flex items-center justify-center shadow-lg overflow-hidden border-4 border-white dark:border-gray-800 transition-all duration-300 group-hover:shadow-xl">
                        {avatarPreview ? (
                          <img src={avatarPreview} alt="Avatar" className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-16 h-16 text-blue-600 dark:text-blue-400" />
                        )}
                      </div>
                      <div className="absolute -bottom-2 -right-2 p-2 bg-blue-600 text-white rounded-full shadow-lg cursor-pointer hover:bg-blue-700 transition-colors" onClick={() => fileInputRef.current?.click()}>
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                        </svg>
                      </div>
                    </div>
                    <div className="w-full space-y-3">
                      {avatarFile && (
                        <div className="flex gap-2">
                          <Button 
                            onClick={handleSaveAvatar} 
                            disabled={!avatarPreview}
                            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                            Lưu
                          </Button>
                          <Button 
                            variant="outline" 
                            onClick={handleRemoveAvatar} 
                            disabled={!avatarPreview}
                            className="flex-1 hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                          >
                            <Trash2 className="w-4 h-4 mr-2" />
                            Xóa
                          </Button>
                        </div>
                      )}
                    
                      
                      <Button 
                        variant="outline" 
                        onClick={handleCopyAddress} 
                        className="w-full justify-center gap-2 py-3 hover:bg-gray-50 hover:text-gray-700 transition-colors"
                      >
                        <Copy className="w-4 h-4" />
                        Sao chép địa chỉ
                      </Button>
                      
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => onSelectAvatarFile(e.target.files?.[0])}
                      />
                    </div>
                  </div>

                  {/* Profile Information */}
                  <div className="lg:col-span-2 space-y-6">
                    <Card className="shadow-sm border-0 bg-gradient-to-br from-white to-gray-50 dark:from-gray-800 dark:to-gray-900">
                      <CardContent className="space-y-6">
                        <div className="space-y-3">
                          <Label htmlFor="display-name" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                            Tên hiển thị
                          </Label>
                          <Input
                            id="display-name"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Nhập tên hiển thị của bạn"
                            className="h-11 border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                            data-testid="input-display-name"
                          />
                        </div>

                        <div className="space-y-3">
                          <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                            Địa chỉ Ethereum
                          </Label>
                          <div className="relative">
                            <Input
                              value={user?.ethereumAddress || ''}
                              readOnly
                              className="font-mono bg-gray-50 dark:bg-gray-800 border-gray-200 h-11 pr-10"
                            />
                            <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                              <Shield className="w-4 h-4 text-green-500" />
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            Danh tính blockchain của bạn. Không thể thay đổi.
                          </p>
                        </div>

                        <Separator className="my-6" />
                        
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">Giao diện</Label>
                              <p className="text-xs text-gray-500 dark:text-gray-400">Chọn giao diện sáng hoặc tối</p>
                            </div>
                            <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
                              <Button
                                variant={theme === 'light' ? 'default' : 'ghost'}
                                size="sm"
                                onClick={() => handleThemeChange('light')}
                                className={`px-3 py-1.5 text-xs ${theme === 'light' ? 'bg-white shadow-sm' : 'hover:bg-gray-200 dark:hover:bg-gray-700'}`}
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                                </svg>
                                Sáng
                              </Button>
                              <Button
                                variant={theme === 'dark' ? 'default' : 'ghost'}
                                size="sm"
                                onClick={() => handleThemeChange('dark')}
                                className={`px-3 py-1.5 text-xs ${theme === 'dark' ? 'bg-gray-800 text-white shadow-sm' : 'hover:bg-gray-200 dark:hover:bg-gray-700'}`}
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                                </svg>
                                Tối
                              </Button>
                            </div>
                          </div>

                          
                        </div>

                        <div className="flex justify-end pt-4">
                          <Button 
                            onClick={handleSaveProfile} 
                            data-testid="button-save-profile" 
                            className="px-8 py-2.5 bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                            Lưu thay đổi
                          </Button>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Danger Zone */}
                      <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <Button
                          variant="outline"
                          className="w-full justify-center gap-2 py-2.5 border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/20"
                          onClick={handleClearData}
                          data-testid="button-clear-data"
                        >
                          <Trash2 className="w-4 h-4" />
                          Xóa tất cả dữ liệu
                        </Button>

                        <Button
                          variant="destructive"
                          className="w-full justify-center gap-2 py-2.5 bg-red-600 hover:bg-red-700 shadow-sm"
                          onClick={handleLogout}
                          data-testid="button-logout"
                        >
                          <LogOut className="w-4 h-4" />
                          Đăng xuất
                        </Button>
                      </CardContent>
                  </div>
                </div>
              </TabsContent>



              <TabsContent value="security" className="p-4 md:p-6 space-y-4 md:space-y-6 mobile-scroll">
                <Card className="shadow-sm border-0 bg-gradient-to-br from-white to-gray-50 dark:from-gray-800 dark:to-gray-900">
                  <CardHeader className="pb-4">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <Shield className="w-5 h-5 text-green-600" />
                      Mã hóa & Bảo mật
                    </CardTitle>
                    <CardDescription>
                      Quản lý khóa mã hóa và cài đặt bảo mật
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="flex items-center justify-between p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
                          <Shield className="w-5 h-5 text-green-600 dark:text-green-400" />
                        </div>
                        <div>
                          <p className="font-medium text-green-800 dark:text-green-200">Mã hóa đầu cuối</p>
                          <p className="text-sm text-green-600 dark:text-green-400">Tất cả tin nhắn được bảo vệ</p>
                        </div>
                      </div>
                      <Badge className="bg-green-100 text-green-700 border-green-200 dark:bg-green-900 dark:text-green-300 dark:border-green-800">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                        </svg>
                        Hoạt động
                      </Badge>
                    </div>

                    <Separator />

                    <div className="space-y-4">
                      <Button
                        variant="outline"
                        className="w-full justify-start h-12 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700 transition-colors"
                        onClick={() => {
                          onOpenChange(false);
                          onOpenKeyManagement();
                        }}
                        data-testid="button-open-key-management"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                        </svg>
                        Quản lý khóa mã hóa
                      </Button>

                      <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                        <div className="flex items-center gap-2 mb-3">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <p className="font-medium text-blue-800 dark:text-blue-200">Tính năng bảo mật</p>
                        </div>
                        <ul className="space-y-2 text-sm text-blue-700 dark:text-blue-300">
                          <li className="flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                            Mã hóa RSA-2048 cho tin nhắn
                          </li>
                          <li className="flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                            Ký và xác thực tin nhắn
                          </li>
                          <li className="flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                            Ngăn tấn công phát lại bằng nonces
                          </li>
                          <li className="flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                            Hỗ trợ xoay khóa
                          </li>
                          <li className="flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                            Sao lưu keystore được mã hóa
                          </li>
                        </ul>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="network" className="p-4 md:p-6 space-y-4 md:space-y-6 mobile-scroll">
                <Card className="shadow-sm border-0 bg-gradient-to-br from-white to-gray-50 dark:from-gray-800 dark:to-gray-900">
                  <CardHeader className="pb-4">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <Network className="w-5 h-5 text-blue-600" />
                      Trạng thái kết nối
                    </CardTitle>
                    <CardDescription>
                      Thông tin nhắn tin thời gian thực và mạng
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800 rounded-lg border">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${isConnected ? 'bg-green-100 dark:bg-green-900' : 'bg-red-100 dark:bg-red-900'}`}>
                          <Network className={`w-5 h-5 ${isConnected ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`} />
                        </div>
                        <div>
                          <p className="font-medium">Kết nối WebSocket</p>
                          <p className="text-sm text-muted-foreground">Trạng thái nhắn tin thời gian thực</p>
                        </div>
                      </div>
                      {isConnected ? (
                        <Badge className="bg-green-100 text-green-700 border-green-200 dark:bg-green-900 dark:text-green-300 dark:border-green-800">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                          </svg>
                          Đã kết nối
                        </Badge>
                      ) : (
                        <Badge className="bg-red-100 text-red-700 border-red-200 dark:bg-red-900 dark:text-red-300 dark:border-red-800">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                          Đã ngắt kết nối
                        </Badge>
                      )}
                    </div>

                    <Separator />

                    <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                      <div className="flex items-center gap-2 mb-3">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p className="font-medium text-blue-800 dark:text-blue-200">Thông tin mạng</p>
                      </div>
                      <ul className="space-y-2 text-sm text-blue-700 dark:text-blue-300">
                        <li className="flex items-center gap-2">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                          </svg>
                          Kết nối P2P trực tiếp
                        </li>
                        <li className="flex items-center gap-2">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                          </svg>
                          Không có máy chủ trung gian
                        </li>
                        <li className="flex items-center gap-2">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                          </svg>
                          Tự động kết nối lại
                        </li>
                        <li className="flex items-center gap-2">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                          </svg>
                          Đồng bộ thời gian thực
                        </li>
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </DialogContent>
      

    </Dialog>
  );
}
