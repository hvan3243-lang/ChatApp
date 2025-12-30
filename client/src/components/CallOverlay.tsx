import { useEffect, useRef } from 'react';
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { useCall } from '../contexts/CallContext';

export function CallOverlay() {
  const { callState, answerCall, declineCall, endCall, toggleMute, toggleCamera, toggleSpeaker } = useCall();
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  // Handle local stream
  useEffect(() => {
    if (localVideoRef.current && callState.localStream) {
      localVideoRef.current.srcObject = callState.localStream;
    }
  }, [callState.localStream]);

  // Handle remote stream
  useEffect(() => {
    if (callState.remoteStream) {
      if (remoteVideoRef.current && callState.type === 'video') {
        remoteVideoRef.current.srcObject = callState.remoteStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = callState.remoteStream;
      }
    }
  }, [callState.remoteStream, callState.type]);

  if (callState.status === 'idle') return null;

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusText = (): string => {
    switch (callState.status) {
      case 'calling': return 'Đang gọi...';
      case 'ringing': return callState.isIncoming ? 'Cuộc gọi đến' : 'Đổ chuông...';
      case 'connecting': return 'Đang kết nối...';
      case 'connected': return formatDuration(callState.duration);
      case 'ended': return 'Đã kết thúc';
      default: return '';
    }
  };

  // Incoming call UI
  if (callState.status === 'ringing' && callState.isIncoming) {
    return (
      <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
        <div className="bg-white dark:bg-gray-900 rounded-2xl p-8 max-w-sm w-full mx-4 text-center">
          <div className="mb-6">
            <div className="w-24 h-24 mx-auto mb-4">
              <Avatar className="w-full h-full">
                <AvatarImage src={callState.remoteUser?.avatarUrl} />
                <AvatarFallback className="text-2xl">
                  {callState.remoteUser?.displayName?.charAt(0) || '?'}
                </AvatarFallback>
              </Avatar>
            </div>
            <h2 className="text-xl font-semibold mb-2">
              📞 Cuộc gọi đến
            </h2>
            <p className="text-lg font-medium">
              {callState.remoteUser?.displayName}
            </p>
            <p className="text-sm text-muted-foreground">
              {callState.type === 'video' ? 'Video call' : 'Audio call'}
            </p>
          </div>
          
          <div className="flex justify-center gap-6">
            <Button
              size="lg"
              variant="destructive"
              onClick={declineCall}
              className="rounded-full w-16 h-16"
            >
              <PhoneOff className="w-6 h-6" />
            </Button>
            <Button
              size="lg"
              onClick={answerCall}
              className="rounded-full w-16 h-16 bg-green-600 hover:bg-green-700"
            >
              <Phone className="w-6 h-6" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Video call UI
  if (callState.type === 'video' && callState.status === 'connected') {
    return (
      <div className="fixed inset-0 bg-black z-50">
        {/* Remote video */}
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="w-full h-full object-cover"
        />
        
        {/* Local video (picture-in-picture) */}
        <div className="absolute top-4 right-4 w-32 h-24 bg-gray-900 rounded-lg overflow-hidden">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
        </div>
        
        {/* Controls */}
        <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2">
          <div className="bg-black/50 rounded-full px-6 py-4 flex items-center gap-4">
            <div className="text-white text-sm font-medium">
              {getStatusText()}
            </div>
            
            <Button
              size="sm"
              variant={callState.isMuted ? "destructive" : "secondary"}
              onClick={toggleMute}
              className="rounded-full w-12 h-12"
            >
              {callState.isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </Button>
            
            <Button
              size="sm"
              variant={callState.isCameraOff ? "destructive" : "secondary"}
              onClick={toggleCamera}
              className="rounded-full w-12 h-12"
            >
              {callState.isCameraOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
            </Button>
            
            <Button
              size="sm"
              variant="destructive"
              onClick={endCall}
              className="rounded-full w-12 h-12"
            >
              <PhoneOff className="w-4 h-4" />
            </Button>
          </div>
        </div>
        
        {/* Hidden audio element for remote audio */}
        <audio ref={remoteAudioRef} autoPlay />
      </div>
    );
  }

  // Audio call UI
  return (
    <div className="fixed top-4 right-4 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl p-6 min-w-80 z-50">
      <div className="text-center mb-6">
        <div className="w-16 h-16 mx-auto mb-4">
          <Avatar className="w-full h-full">
            <AvatarImage src={callState.remoteUser?.avatarUrl} />
            <AvatarFallback className="text-xl">
              {callState.remoteUser?.displayName?.charAt(0) || '?'}
            </AvatarFallback>
          </Avatar>
        </div>
        <h3 className="font-semibold text-lg">
          {callState.remoteUser?.displayName}
        </h3>
        <p className={cn(
          "text-sm font-medium",
          callState.status === 'connected' ? 'text-green-600' : 'text-blue-600'
        )}>
          {getStatusText()}
        </p>
      </div>
      
      <div className="flex justify-center gap-3">
        {callState.status === 'connected' && (
          <>
            <Button
              size="sm"
              variant={callState.isMuted ? "destructive" : "secondary"}
              onClick={toggleMute}
              className="rounded-full w-10 h-10"
            >
              {callState.isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </Button>
            
            <Button
              size="sm"
              variant={callState.isSpeakerOn ? "default" : "secondary"}
              onClick={toggleSpeaker}
              className="rounded-full w-10 h-10"
            >
              {callState.isSpeakerOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </Button>
          </>
        )}
        
        <Button
          size="sm"
          variant="destructive"
          onClick={endCall}
          className="rounded-full w-10 h-10"
        >
          <PhoneOff className="w-4 h-4" />
        </Button>
      </div>
      
      {/* Hidden audio element for remote audio */}
      <audio ref={remoteAudioRef} autoPlay />
    </div>
  );
}
