import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { useAuth } from './AuthContext';
import { useWebSocket } from './WebSocketContext';
import { useToast } from '@/hooks/use-toast';

export type CallStatus = 
  | 'idle'         // Không có cuộc gọi
  | 'calling'      // Đang gọi (outgoing)
  | 'ringing'      // Đổ chuông (incoming)
  | 'connecting'   // Đang kết nối WebRTC
  | 'connected'    // Đang trong cuộc gọi
  | 'ended';       // Đã kết thúc

export type CallType = 'audio' | 'video';

export interface CallState {
  id: string | null;
  type: CallType | null;
  status: CallStatus;
  isIncoming: boolean;
  remoteUser: {
    address: string;
    displayName: string;
    avatarUrl?: string;
  } | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  startTime: Date | null;
  duration: number; // seconds
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
}

interface CallContextType {
  callState: CallState;
  startCall: (remoteAddress: string, type: CallType, displayName?: string) => Promise<void>;
  answerCall: () => Promise<void>;
  declineCall: () => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
  toggleSpeaker: () => void;
}

const CallContext = createContext<CallContextType | undefined>(undefined);

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { socket } = useWebSocket();
  const { toast } = useToast();
  
  const [callState, setCallState] = useState<CallState>({
    id: null,
    type: null,
    status: 'idle',
    isIncoming: false,
    remoteUser: null,
    localStream: null,
    remoteStream: null,
    startTime: null,
    duration: 0,
    isMuted: false,
    isCameraOff: false,
    isSpeakerOn: false,
  });

  // WebRTC refs
  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const durationInterval = useRef<NodeJS.Timeout | null>(null);

  // WebRTC configuration
  const rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ]
  };

  // Cleanup function
  const cleanup = useCallback(() => {
    // Stop local stream
    if (callState.localStream) {
      callState.localStream.getTracks().forEach(track => track.stop());
    }
    
    // Close peer connection
    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }
    
    // Clear duration timer
    if (durationInterval.current) {
      clearInterval(durationInterval.current);
      durationInterval.current = null;
    }
    
    // Reset state
    setCallState({
      id: null,
      type: null,
      status: 'idle',
      isIncoming: false,
      remoteUser: null,
      localStream: null,
      remoteStream: null,
      startTime: null,
      duration: 0,
      isMuted: false,
      isCameraOff: false,
      isSpeakerOn: false,
    });
  }, [callState.localStream]);

  // Start call function
  const startCall = useCallback(async (remoteAddress: string, type: CallType, displayName?: string) => {
    if (!socket || !user) return;
    
    try {
      // Set calling state
      setCallState(prev => ({
        ...prev,
        id: `call-${Date.now()}`,
        type,
        status: 'calling',
        isIncoming: false,
        remoteUser: {
          address: remoteAddress,
          displayName: displayName || `User ${remoteAddress.slice(0, 6)}`,
        }
      }));
      
      // Emit call start
      socket.emit('call:start', {
        to: remoteAddress,
        type,
        from: user.ethereumAddress,
        displayName: user.displayName || `User ${user.ethereumAddress.slice(0, 6)}`
      });
      
    } catch (error) {

      toast({
        title: 'Lỗi cuộc gọi',
        description: 'Không thể bắt đầu cuộc gọi',
        variant: 'destructive'
      });
      cleanup();
    }
  }, [socket, user, toast, cleanup]);

  // Answer call function
  const answerCall = useCallback(async () => {
    if (!socket || !user || callState.status !== 'ringing') return;
    
    try {
      // Get user media
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callState.type === 'video'
      });
      
      setCallState(prev => ({
        ...prev,
        status: 'connecting',
        localStream: stream
      }));
      
      // Create peer connection
      const pc = new RTCPeerConnection(rtcConfig);
      peerConnection.current = pc;
      
      // Add local stream
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });
      
      // Handle remote stream
      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        setCallState(prev => ({
          ...prev,
          remoteStream,
          status: 'connected',
          startTime: new Date()
        }));
        
        // Start duration timer
        durationInterval.current = setInterval(() => {
          setCallState(prev => ({
            ...prev,
            duration: prev.duration + 1
          }));
        }, 1000);
      };
      
      // Handle ICE candidates
      pc.onicecandidate = (event) => {
        if (event.candidate && socket) {
          socket.emit('call:ice', {
            to: callState.remoteUser?.address,
            candidate: event.candidate
          });
        }
      };
      
      // Accept call
      socket.emit('call:accept', {
        to: callState.remoteUser?.address
      });
      
    } catch (error) {

      toast({
        title: 'Lỗi cuộc gọi',
        description: 'Không thể trả lời cuộc gọi',
        variant: 'destructive'
      });
      declineCall();
    }
  }, [socket, user, callState.status, callState.type, callState.remoteUser?.address, toast]);

  // Decline call function
  const declineCall = useCallback(() => {
    if (!socket || !callState.remoteUser) return;
    
    socket.emit('call:reject', {
      to: callState.remoteUser.address
    });
    
    cleanup();
  }, [socket, callState.remoteUser, cleanup]);

  // End call function
  const endCall = useCallback(() => {
    if (!socket || !callState.remoteUser) return;
    
    socket.emit('call:end', {
      to: callState.remoteUser.address
    });
    
    cleanup();
  }, [socket, callState.remoteUser, cleanup]);

  // Toggle mute with proper track control
  const toggleMute = useCallback(() => {
    if (callState.localStream) {
      const audioTrack = callState.localStream.getAudioTracks()[0];
      if (audioTrack) {
        if (callState.isMuted) {
          // Unmute: enable track
          audioTrack.enabled = true;
        } else {
          // Mute: disable track completely
          audioTrack.enabled = false;
        }
        setCallState(prev => ({
          ...prev,
          isMuted: !prev.isMuted
        }));
      }
    }
  }, [callState.localStream, callState.isMuted]);

  // Force mute function for emergency situations
  const forceMute = useCallback(() => {
    if (callState.localStream) {
      const audioTrack = callState.localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = false;
        setCallState(prev => ({
          ...prev,
          isMuted: true
        }));
      }
    }
  }, [callState.localStream]);

  // Toggle camera
  const toggleCamera = useCallback(() => {
    if (callState.localStream) {
      const videoTrack = callState.localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setCallState(prev => ({
          ...prev,
          isCameraOff: !videoTrack.enabled
        }));
      }
    }
  }, [callState.localStream]);

  // Toggle speaker
  const toggleSpeaker = useCallback(() => {
    setCallState(prev => ({
      ...prev,
      isSpeakerOn: !prev.isSpeakerOn
    }));
  }, []);

  // Socket event listeners
  useEffect(() => {
    if (!socket) return;

    // Incoming call
    socket.on('call:incoming', (data: {
      from: string;
      type: CallType;
      displayName: string;
      callId: string;
    }) => {
      setCallState({
        id: data.callId,
        type: data.type,
        status: 'ringing',
        isIncoming: true,
        remoteUser: {
          address: data.from,
          displayName: data.displayName,
        },
        localStream: null,
        remoteStream: null,
        startTime: null,
        duration: 0,
        isMuted: false,
        isCameraOff: false,
        isSpeakerOn: false,
      });
    });

    // Call accepted
    socket.on('call:accepted', async (data: { from: string }) => {
      if (callState.status !== 'calling') return;
      
      try {
        // Get user media
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: callState.type === 'video'
        });
        
        setCallState(prev => ({
          ...prev,
          status: 'connecting',
          localStream: stream
        }));
        
        // Create peer connection
        const pc = new RTCPeerConnection(rtcConfig);
        peerConnection.current = pc;
        
        // Add local stream
        stream.getTracks().forEach(track => {
          pc.addTrack(track, stream);
        });
        
        // Handle remote stream
        pc.ontrack = (event) => {
          const [remoteStream] = event.streams;
          setCallState(prev => ({
            ...prev,
            remoteStream,
            status: 'connected',
            startTime: new Date()
          }));
          
          // Start duration timer
          durationInterval.current = setInterval(() => {
            setCallState(prev => ({
              ...prev,
              duration: prev.duration + 1
            }));
          }, 1000);
        };
        
        // Handle ICE candidates
        pc.onicecandidate = (event) => {
          if (event.candidate && socket) {
            socket.emit('call:ice', {
              to: data.from,
              candidate: event.candidate
            });
          }
        };
        
        // Create offer
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        
        socket.emit('call:offer', {
          to: data.from,
          offer
        });
        
      } catch (error) {

        endCall();
      }
    });

    // Call rejected
    socket.on('call:rejected', () => {
      toast({
        title: 'Cuộc gọi bị từ chối',
        description: 'Người dùng đã từ chối cuộc gọi'
      });
      cleanup();
    });

    // Receive offer
    socket.on('call:offer', async (data: {
      from: string;
      offer: RTCSessionDescriptionInit;
    }) => {
      if (!peerConnection.current) return;
      
      try {
        await peerConnection.current.setRemoteDescription(data.offer);
        
        const answer = await peerConnection.current.createAnswer();
        await peerConnection.current.setLocalDescription(answer);
        
        socket.emit('call:answer', {
          to: data.from,
          answer
        });
        
      } catch (error) {

        endCall();
      }
    });

    // Receive answer
    socket.on('call:answer', async (data: {
      from: string;
      answer: RTCSessionDescriptionInit;
    }) => {
      if (!peerConnection.current) return;
      
      try {
        await peerConnection.current.setRemoteDescription(data.answer);
      } catch (error) {

        endCall();
      }
    });

    // Receive ICE candidate
    socket.on('call:ice', async (data: {
      from: string;
      candidate: RTCIceCandidateInit;
    }) => {
      if (!peerConnection.current) return;
      
      try {
        await peerConnection.current.addIceCandidate(data.candidate);
      } catch (error) {

      }
    });

    // Call ended
    socket.on('call:ended', () => {
      cleanup();
    });

    return () => {
      socket.off('call:incoming');
      socket.off('call:accepted');
      socket.off('call:rejected');
      socket.off('call:offer');
      socket.off('call:answer');
      socket.off('call:ice');
      socket.off('call:ended');
    };
  }, [socket, callState.status, callState.type, toast, cleanup, endCall]);

  return (
    <CallContext.Provider value={{
      callState,
      startCall,
      answerCall,
      declineCall,
      endCall,
      toggleMute,
      toggleCamera,
      toggleSpeaker
    }}>
      {children}
    </CallContext.Provider>
  );
}

export function useCall() {
  const context = useContext(CallContext);
  if (context === undefined) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return context;
}
