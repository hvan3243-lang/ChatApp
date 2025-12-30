import { useState, useRef, useEffect } from 'react';
import { Upload, File, X, CheckCircle2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { generateCID } from '@/lib/crypto';
import { saveFile } from '@/lib/storage';
import { useToast } from '@/hooks/use-toast';

interface FileUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFileUploaded: (cid: string, fileName: string, fileSize: string, mimeType: string) => void;
}

export function FileUploadDialog({
  open,
  onOpenChange,
  onFileUploaded,
}: FileUploadDialogProps) {
  const { toast } = useToast();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [cid, setCid] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast({
          variant: 'destructive',
          title: 'Ảnh/Video quá lớn',
          description: 'Kích thước tối đa là 10MB',
        });
        return;
      }
      setSelectedFile(file);
      // create preview URL for images/videos
      try {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
      } catch {}
      setCid(null);
      setUploadProgress(0);
    }
  }

  // cleanup preview URL when file changes/unmount
  useEffect(() => {
    return () => {
      if (previewUrl) {
        try { URL.revokeObjectURL(previewUrl); } catch {}
      }
    };
  }, [previewUrl]);

  async function handleUpload() {
    if (!selectedFile) return;

    setIsUploading(true);
    setUploadProgress(0);

    try {
      const reader = new FileReader();
      
      reader.onprogress = (e) => {
        if (e.lengthComputable) {
          setUploadProgress((e.loaded / e.total) * 100);
        }
      };

      reader.onload = async (e) => {
        const base64Data = e.target?.result as string;
        
        const generatedCid = await generateCID(base64Data);
        setCid(generatedCid);

        await saveFile(
          generatedCid,
          base64Data,
          selectedFile.type || 'application/octet-stream',
          selectedFile.size.toString()
        );

        setUploadProgress(100);

        toast({
          title: 'Tải ảnh/Video lên thành công',
          description: `CID: ${generatedCid.slice(0, 12)}...`,
        });
      };

      reader.readAsDataURL(selectedFile);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Tải lên thất bại',
        description: 'Tải ảnh/video thất bại. Vui lòng thử lại.',
      });
      setIsUploading(false);
    }
  }

  function handleSendFile() {
    if (!selectedFile || !cid) return;

    onFileUploaded(
      cid,
      selectedFile.name,
      selectedFile.size.toString(),
      selectedFile.type || 'application/octet-stream'
    );

    setSelectedFile(null);
    setCid(null);
    setUploadProgress(0);
    setIsUploading(false);
    onOpenChange(false);
  }

  function formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tải ảnh/Video lên</DialogTitle>
          <DialogDescription>
            Tải ảnh hoặc video lên IPFS. Nội dung được lưu bằng mã định danh theo nội dung (CID).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!selectedFile ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover-elevate active-elevate-2"
              data-testid="file-drop-zone"
            >
              <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-sm font-medium mb-1">Nhấn để chọn ảnh hoặc video</p>
              <p className="text-xs text-muted-foreground">Kích thước tối đa: 10MB</p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={handleFileSelect}
                data-testid="input-file"
              />
            </div>
          ) : (
            <div className="space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                    <div className="w-10 h-10 flex-shrink-0">
                      {selectedFile.type.startsWith('image') ? (
                        <img src={previewUrl ?? undefined} alt="preview" className="w-10 h-10 object-cover rounded" />
                      ) : selectedFile.type.startsWith('video') ? (
                        <video src={previewUrl ?? undefined} className="w-10 h-10 object-cover rounded" />
                      ) : (
                        <File className="w-10 h-10 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{selectedFile.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatFileSize(selectedFile.size)}
                      </p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        setSelectedFile(null);
                        setCid(null);
                        setUploadProgress(0);
                        if (previewUrl) { try { URL.revokeObjectURL(previewUrl); } catch {} }
                        setPreviewUrl(null);
                      }}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>

              {isUploading && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                      {uploadProgress === 100 ? 'Đang tạo CID...' : 'Đang tải lên...'}
                    </span>
                    <span className="font-medium">{Math.round(uploadProgress)}%</span>
                  </div>
                  <Progress value={uploadProgress} />
                </div>
              )}

              {cid && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-status-online">
                    <CheckCircle2 className="w-4 h-4" />
                    <span className="font-medium">Ảnh/Video đã được tải lên thành công</span>
                  </div>
                  <div className="p-3 bg-muted rounded-lg">
                    <p className="text-xs text-muted-foreground mb-1">ID nội dung (CID)</p>
                    <code className="text-xs font-mono break-all">{cid}</code>
                  </div>
                  <Badge variant="outline" className="w-full justify-center">
                    Đã ghim lên IPFS
                  </Badge>
                </div>
              )}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isUploading}
            data-testid="button-cancel-upload"
          >
            Hủy
          </Button>
          {!cid ? (
            <Button
              onClick={handleUpload}
              disabled={!selectedFile || isUploading}
              data-testid="button-upload-file"
            >
              {isUploading ? 'Đang tải lên...' : 'Tải ảnh/Video lên IPFS'}
            </Button>
          ) : (
            <Button onClick={handleSendFile} data-testid="button-send-file">
              Gửi ảnh/Video
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
