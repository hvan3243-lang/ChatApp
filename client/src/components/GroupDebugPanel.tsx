import React, { useState, useEffect } from 'react';
import { Bug, Users, MessageCircle, Wifi, WifiOff } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Conversation } from '@shared/schema';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { useAuth } from '@/contexts/AuthContext';

interface GroupDebugPanelProps {
  conversation: Conversation;
}

export function GroupDebugPanel({ conversation }: GroupDebugPanelProps) {
  const { socket, onlineUsers } = useWebSocket();
  const { user } = useAuth();
  const [debugInfo, setDebugInfo] = useState<any>({});

  useEffect(() => {
    if (conversation.type === 'group') {
      const info = {
        id: conversation.id,
        name: (conversation as any).name,
        participantCount: conversation.participants.length,
        participants: conversation.participants,
        admins: (conversation as any).admins || [],
        createdBy: (conversation as any).createdBy,
        onlineParticipants: conversation.participants.filter(p => onlineUsers.has(p)),
        offlineParticipants: conversation.participants.filter(p => !onlineUsers.has(p)),
        isUserAdmin: ((conversation as any).admins || []).includes(user?.ethereumAddress),
        socketConnected: socket?.connected || false,
        lastMessageAt: conversation.lastMessageAt,
      };
      setDebugInfo(info);
    }
  }, [conversation, onlineUsers, socket, user]);

  if (conversation.type !== 'group') {
    return null;
  }

  return (
    <Dialog>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bug className="w-5 h-5" />
            Group Debug Info
          </DialogTitle>
        </DialogHeader>
        
        <ScrollArea className="max-h-[60vh]">
          <div className="space-y-4">
            {/* Basic Info */}
            <div className="p-4 bg-muted/50 rounded-lg">
              <h3 className="font-semibold mb-2 flex items-center gap-2">
                <Users className="w-4 h-4" />
                Basic Information
              </h3>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><strong>ID:</strong> {debugInfo.id}</div>
                <div><strong>Name:</strong> {debugInfo.name || 'Unnamed Group'}</div>
                <div><strong>Type:</strong> {conversation.type}</div>
                <div><strong>Created By:</strong> {debugInfo.createdBy?.slice(0, 8)}...</div>
                <div><strong>Total Members:</strong> {debugInfo.participantCount}</div>
                <div><strong>Is Admin:</strong> {debugInfo.isUserAdmin ? 'Yes' : 'No'}</div>
              </div>
            </div>

            {/* Connection Status */}
            <div className="p-4 bg-muted/50 rounded-lg">
              <h3 className="font-semibold mb-2 flex items-center gap-2">
                <MessageCircle className="w-4 h-4" />
                Connection Status
              </h3>
              <div className="flex items-center gap-2 mb-2">
                {debugInfo.socketConnected ? (
                  <Badge variant="default" className="gap-1">
                    <Wifi className="w-3 h-3" />
                    Connected
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="gap-1">
                    <WifiOff className="w-3 h-3" />
                    Disconnected
                  </Badge>
                )}
              </div>
              <div className="text-sm">
                <div><strong>Last Message:</strong> {debugInfo.lastMessageAt ? new Date(debugInfo.lastMessageAt).toLocaleString() : 'None'}</div>
              </div>
            </div>

            {/* Participants */}
            <div className="p-4 bg-muted/50 rounded-lg">
              <h3 className="font-semibold mb-2">All Participants ({debugInfo.participantCount})</h3>
              <div className="space-y-2">
                {debugInfo.participants?.map((participant: string) => {
                  const isOnline = onlineUsers.has(participant);
                  const isAdmin = debugInfo.admins?.includes(participant);
                  const isCurrentUser = participant === user?.ethereumAddress;
                  
                  return (
                    <div key={participant} className="flex items-center justify-between p-2 bg-background rounded border">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-gray-400'}`} />
                        <span className="font-mono text-sm">
                          {participant.slice(0, 8)}...{participant.slice(-4)}
                        </span>
                        {isCurrentUser && <Badge variant="outline" className="text-xs">You</Badge>}
                      </div>
                      <div className="flex gap-1">
                        {isAdmin && <Badge variant="secondary" className="text-xs">Admin</Badge>}
                        <Badge variant={isOnline ? 'default' : 'secondary'} className="text-xs">
                          {isOnline ? 'Online' : 'Offline'}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Online/Offline Summary */}
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 bg-green-50 dark:bg-green-950 rounded-lg">
                <h4 className="font-semibold text-green-700 dark:text-green-300 mb-2">
                  Online ({debugInfo.onlineParticipants?.length || 0})
                </h4>
                <div className="space-y-1">
                  {debugInfo.onlineParticipants?.map((p: string) => (
                    <div key={p} className="text-sm font-mono text-green-600 dark:text-green-400">
                      {p.slice(0, 8)}...
                    </div>
                  ))}
                </div>
              </div>
              
              <div className="p-4 bg-gray-50 dark:bg-gray-950 rounded-lg">
                <h4 className="font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  Offline ({debugInfo.offlineParticipants?.length || 0})
                </h4>
                <div className="space-y-1">
                  {debugInfo.offlineParticipants?.map((p: string) => (
                    <div key={p} className="text-sm font-mono text-gray-600 dark:text-gray-400">
                      {p.slice(0, 8)}...
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Raw Data */}
            <div className="p-4 bg-muted/50 rounded-lg">
              <h3 className="font-semibold mb-2">Raw Conversation Data</h3>
              <pre className="text-xs bg-background p-2 rounded border overflow-auto">
                {JSON.stringify(conversation, null, 2)}
              </pre>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
