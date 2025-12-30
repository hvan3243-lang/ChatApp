import type { Express } from "express";
import { createServer, type Server } from "http";
import { Server as SocketIOServer, Socket } from "socket.io";
import { storage } from "./storage";
import multer from 'multer';
import { insertUserSchema, insertConversationSchema, insertMessageSchema, insertFileSchema, type ReadReceipt, type Message } from "@shared/schema";

interface UserSocket extends Socket {
  userAddress?: string;
  displayName?: string;
}

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    },
  });

  // Use memory storage for multipart uploads in development
  const upload = multer({ storage: multer.memoryStorage() });

  const onlineUsers = new Map<string, string>();
  
  // Store disappearing messages settings per conversation
  // TODO: Move this to database storage
  const disappearingMessagesSettings = new Map<string, number>(); // conversationId -> hours
  
  // Store offline message queue
  // TODO: Move this to database storage
  const offlineMessageQueue = new Map<string, Message[]>(); // userAddress -> messages[]
  
  // Rate limiting for messages
  const messageRateLimit = new Map<string, { count: number; resetTime: number }>(); // userAddress -> rate limit info
  const MAX_MESSAGES_PER_MINUTE = 10; // Reduced from 30 to prevent spam

  // Health check endpoint for deployment platforms
  app.get('/api/health', (req, res) => {
    res.status(200).json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      onlineUsers: onlineUsers.size
    });
  });

  // Test endpoint for Railway health check
  app.get('/api/test', (req, res) => {
    res.status(200).json({ message: 'Server is running' });
  });

  io.on('connection', (socket: UserSocket) => {

    socket.on('disconnect', () => {
      
      if (socket.userAddress) {
        onlineUsers.delete(socket.userAddress);
        io.emit('user-offline', socket.userAddress);
        io.emit('online-users', Array.from(onlineUsers.keys()));
      }
    });

    if (socket.handshake.auth) {
      const { userAddress, displayName, publicKey } = socket.handshake.auth;
      
      if (userAddress) {
        socket.userAddress = userAddress;
        socket.displayName = displayName || `User ${userAddress.slice(0, 6)}`;
        
        // Auto-register user if they don't exist (async operation)
        (async () => {
          try {
            let user = await storage.getUserByEthereumAddress(userAddress);
            if (!user) {
              if (publicKey) {
                user = await storage.createUser({
                  ethereumAddress: userAddress,
                  publicKey: publicKey,
                  displayName: displayName || `User ${userAddress.slice(0, 6)}`
                });
              } else {

              }
            } else {
            }
          } catch (error) {
            console.error(`❌ Failed to auto-register user ${userAddress.slice(0, 8)}...:`, error);
          }
        })();
        
        onlineUsers.set(userAddress, socket.id);
        io.emit('user-online', userAddress);
        socket.emit('online-users', Array.from(onlineUsers.keys()));

        // Send any offline messages when user connects
        const offlineMessages = offlineMessageQueue.get(userAddress) || [];
        if (offlineMessages.length > 0) {
          offlineMessages.forEach(message => {
            socket.emit('new-message', message);
          });
          offlineMessageQueue.delete(userAddress); // Clear after delivery
        }

        // Send any pending friend requests and disappearing messages settings when user connects
        setTimeout(async () => {
          try {
            const requests = await storage.getFriendRequests(userAddress);
            if (requests.received.length > 0) {
              socket.emit('pending-friend-requests', requests.received);
            }

            // Send current disappearing messages settings for conversations user is part of
            const conversations = await storage.getConversationsByParticipant(userAddress);
            conversations.forEach(conversation => {
              const disappearingTime = disappearingMessagesSettings.get(conversation.id);
              if (disappearingTime !== undefined) {
                socket.emit('disappearing-messages-changed', {
                  conversationId: conversation.id,
                  disappearingTime,
                  changedBy: 'system' // Indicate this is a sync, not a user change
                });
              }
            });
          } catch (error) {
            console.error('Failed to send pending friend requests or disappearing messages settings:', error);
          }
        }, 1000); // Small delay to ensure client is ready
      }
    }

    socket.on('message', async (message) => {
      try {
        // Rate limiting
        const userAddress = socket.userAddress;
        if (userAddress) {
          const now = Date.now();
          const rateLimitInfo = messageRateLimit.get(userAddress);
          
          if (rateLimitInfo) {
            if (now < rateLimitInfo.resetTime) {
              if (rateLimitInfo.count >= MAX_MESSAGES_PER_MINUTE) {
                return socket.emit('message-error', { error: 'Rate limit exceeded. Please slow down.' });
              }
              rateLimitInfo.count++;
            } else {
              // Reset rate limit
              messageRateLimit.set(userAddress, { count: 1, resetTime: now + 60000 });
            }
          } else {
            messageRateLimit.set(userAddress, { count: 1, resetTime: now + 60000 });
          }
        }
        
        const savedMessage = await storage.createMessage(message);
        
        await storage.updateConversation(message.conversationId, {
          lastMessageId: savedMessage.id,
          lastMessageAt: savedMessage.timestamp,
        });

        const conversation = await storage.getConversation(message.conversationId);
        if (conversation) {
          
          // Check for disappearing messages setting
          // TODO: Get from database, for now check if any participant has it set
          // This is a simplified implementation - in production, store per-conversation
          
          // Gửi tin nhắn tới tất cả người tham gia cuộc trò chuyện
          let sentCount = 0;
          conversation.participants.forEach(participant => {
            const recipientSocketId = onlineUsers.get(participant);
            if (recipientSocketId) {
              // Gửi tin nhắn tới tất cả (bao gồm cả người gửi để đồng bộ)
              io.to(recipientSocketId).emit('new-message', savedMessage);
              sentCount++;
            } else {
              // Queue message for offline participant
              const queue = offlineMessageQueue.get(participant) || [];
              queue.push(savedMessage);
              offlineMessageQueue.set(participant, queue);
            }
          });
          

          // Set up auto-deletion timer for new message if disappearing messages is enabled
          const disappearingTime = disappearingMessagesSettings.get(message.conversationId);
          if (disappearingTime && disappearingTime > 0) {
            const deleteAfterMs = disappearingTime * 60 * 60 * 1000; // Convert hours to milliseconds
            
            setTimeout(async () => {
              try {
                // Actually delete message from server storage
                await storage.deleteMessage(savedMessage.id);
                
                // Notify all participants to delete the message
                conversation.participants.forEach(participantAddress => {
                  const participantSocketId = onlineUsers.get(participantAddress);
                  if (participantSocketId) {
                    io.to(participantSocketId).emit('message-auto-deleted', {
                      messageId: savedMessage.id,
                      conversationId: message.conversationId
                    });
                  }
                });
                
              } catch (error) {
                console.error('Failed to auto-delete message:', error);
              }
            }, deleteAfterMs);
          }

          // Gửi thông báo delivered riêng cho người nhận (không gửi cho người gửi)
          conversation.participants.forEach(participant => {
            const recipientSocketId = onlineUsers.get(participant);
            if (recipientSocketId && participant !== socket.userAddress) {
              io.to(recipientSocketId).emit('message-delivered', {
                messageId: savedMessage.id,
                conversationId: message.conversationId,
              });
            }
          });
        } else {
          console.error('Conversation not found:', message.conversationId);
        }
      } catch (error) {
        console.error('Error handling message:', error);
        socket.emit('message-error', { error: 'Failed to send message' });
      }
    });

    socket.on('typing', async (data) => {
      try {
        const conversation = await storage.getConversation(data.conversationId);
        if (conversation) {
          // Chỉ gửi typing indicator tới những người trong cuộc trò chuyện
          conversation.participants.forEach(participant => {
            const recipientSocketId = onlineUsers.get(participant);
            if (recipientSocketId && participant !== socket.userAddress) {
              io.to(recipientSocketId).emit('typing', data);
            }
          });
        }
      } catch (error) {
        console.error('Error handling typing indicator:', error);
      }
    });

    socket.on('file-uploaded', (data: { cid: string; conversationId: string }) => {
      try {
        // Broadcast to other clients so they can fetch the file and update UI
        const { cid, conversationId } = data;
        io.emit('file-uploaded', { cid, conversationId });
      } catch (err) {
        console.error('Failed to broadcast file-uploaded', err);
      }
    });

    socket.on('reaction-toggle', async (data: { conversationId: string; messageId: string; userAddress?: string; emoji: string }) => {
      try {
        const { conversationId, messageId, userAddress, emoji } = data;
        const msg = await storage.getMessage(messageId);
        if (!msg) return socket.emit('error', { error: 'Message not found' });

        const current = (msg as any).reactions || {};
        const existing = current[emoji] || { count: 0, users: [] };
        let users: string[] = Array.isArray(existing.users) ? [...existing.users] : [];

        if (userAddress && users.includes(userAddress)) {
          users = users.filter(u => u !== userAddress);
        } else if (userAddress) {
          users.push(userAddress);
        }

        current[emoji] = { count: users.length, users };

        await storage.updateMessage(messageId, { reactions: current } as any);

        // Chỉ gửi reaction update tới những người trong cuộc trò chuyện
        const conversation = await storage.getConversation(conversationId);
        if (conversation) {
          conversation.participants.forEach(participant => {
            const recipientSocketId = onlineUsers.get(participant);
            if (recipientSocketId) {
              io.to(recipientSocketId).emit('reaction-updated', { conversationId, messageId, reactions: current });
            }
          });
        }
      } catch (err) {
        console.error('Failed handling reaction-toggle', err);
      }
    });

    socket.on('message-delete', async (data: { conversationId: string; messageId: string; userAddress?: string; mode?: string }) => {
      try {
        const { conversationId, messageId, userAddress, mode } = data;
        const msg = await storage.getMessage(messageId);
        if (!msg) return socket.emit('error', { error: 'Message not found' });

        if (mode === 'everyone') {
          // Only allow sender to delete for everyone
          if (msg.senderAddress !== userAddress) {
            return socket.emit('error', { error: 'Forbidden' });
          }
          const updated = await storage.updateMessage(messageId, { deleted: true } as any);
          
          // Chỉ gửi message update tới những người trong cuộc trò chuyện
          const conversation = await storage.getConversation(conversationId);
          if (conversation) {
            conversation.participants.forEach(participant => {
              const recipientSocketId = onlineUsers.get(participant);
              if (recipientSocketId) {
                io.to(recipientSocketId).emit('message-updated', updated);
              }
            });
          }
        } else {
          // Delete for me only - just update locally, don't broadcast
          socket.emit('message-deleted-for-me', { messageId, conversationId });
        }
      } catch (err) {
        console.error('Failed handling message-delete', err);
      }
    });

    socket.on('message-unsend', async (data: { conversationId: string; messageId: string; userAddress?: string }) => {
      try {
        const { conversationId, messageId, userAddress } = data;
        const msg = await storage.getMessage(messageId);
        if (!msg) return socket.emit('error', { error: 'Message not found' });

        // Only allow sender to unsend
        if (msg.senderAddress !== userAddress) {
          return socket.emit('error', { error: 'Forbidden' });
        }

        const updated = await storage.updateMessage(messageId, { 
          ciphertext: 'Tin nhắn đã được thu hồi',
          payloadType: 'text',
          unsent: true,
          fileCid: null,
          fileName: null,
          fileSize: null
        } as any);
        
        // Chỉ gửi unsend update tới những người trong cuộc trò chuyện
        const conversation = await storage.getConversation(conversationId);
        if (conversation) {
          conversation.participants.forEach(participant => {
            const recipientSocketId = onlineUsers.get(participant);
            if (recipientSocketId) {
              io.to(recipientSocketId).emit('message-updated', updated);
            }
          });
        }
      } catch (err) {
        console.error('Failed handling message-unsend', err);
      }
    });

    socket.on('message-edit', async (data: { conversationId: string; messageId: string; userAddress?: string; newText: string }) => {
      try {
        const { conversationId, messageId, userAddress, newText } = data;
        const msg = await storage.getMessage(messageId);
        if (!msg) return socket.emit('error', { error: 'Message not found' });

        // Only allow sender to edit
        if (msg.senderAddress !== userAddress) {
          return socket.emit('error', { error: 'Forbidden' });
        }

        const updated = await storage.updateMessage(messageId, { 
          ciphertext: newText,
          edited: true
        } as any);
        
        // Chỉ gửi edit update tới những người trong cuộc trò chuyện
        const conversation = await storage.getConversation(conversationId);
        if (conversation) {
          conversation.participants.forEach(participant => {
            const recipientSocketId = onlineUsers.get(participant);
            if (recipientSocketId) {
              io.to(recipientSocketId).emit('message-updated', updated);
            }
          });
        }
      } catch (err) {
        console.error('Failed handling message-edit', err);
      }
    });

    // Group-specific socket events
    socket.on('group-action', async (data: { 
      type: 'add_member' | 'remove_member' | 'make_admin' | 'remove_admin' | 'update_info' | 'leave_group';
      groupId: string;
      targetAddress?: string;
      performedBy: string;
      data?: any;
    }) => {
      try {
        const { type, groupId, targetAddress, performedBy } = data;
        
        const conversation = await storage.getConversation(groupId);
        if (!conversation || conversation.type !== 'group') {
          return socket.emit('error', { error: 'Group not found' });
        }

        const admins = (conversation as any).admins || [];
        const isAdmin = admins.includes(performedBy);
        
        switch (type) {
          case 'leave_group':
            if (targetAddress && targetAddress !== performedBy) {
              return socket.emit('error', { error: 'Can only leave for yourself' });
            }
            
            const participants = conversation.participants.filter(p => p !== performedBy);
            const updatedAdmins = admins.filter((a: string) => a !== performedBy);
            
            await storage.updateConversation(groupId, { 
              participants,
              admins: updatedAdmins
            });
            
            io.emit('group-member-removed', {
              groupId,
              memberAddress: performedBy,
              removedBy: performedBy,
              participants,
              isLeave: true
            });
            break;
            
          default:
            // Other actions handled via HTTP endpoints
            break;
        }
      } catch (err) {
        console.error('Failed handling group-action', err);
        socket.emit('error', { error: 'Group action failed' });
      }
    });

    // Disappearing messages handler
    socket.on('disappearing-messages-updated', async (data: {
      conversationId: string;
      userAddress: string;
      disappearingTime: number; // hours, 0 = disabled
    }) => {
      try {
        const { conversationId, userAddress, disappearingTime } = data;
        
        // Verify user is part of the conversation
        const conversation = await storage.getConversation(conversationId);
        if (!conversation || !conversation.participants.includes(userAddress)) {
          return socket.emit('error', { error: 'Not authorized to change disappearing messages' });
        }

        // Store disappearing messages setting
        if (disappearingTime === 0) {
          disappearingMessagesSettings.delete(conversationId);
        } else {
          disappearingMessagesSettings.set(conversationId, disappearingTime);
        }
        
        const participants = conversation.participants;
        
        participants.forEach(participantAddress => {
          const participantSocketId = onlineUsers.get(participantAddress);
          if (participantSocketId) {
            io.to(participantSocketId).emit('disappearing-messages-changed', {
              conversationId,
              disappearingTime,
              changedBy: userAddress
            });
          }
        });

        // Set up automatic message deletion for new messages
        if (disappearingTime > 0) {
          // Get recent messages to apply disappearing timer
          const messages = await storage.getMessagesByConversation(conversationId);
          const recentMessages = messages.filter((msg: Message) => {
            const messageAge = Date.now() - new Date(msg.timestamp).getTime();
            const maxAge = disappearingTime * 60 * 60 * 1000; // Convert hours to milliseconds
            return messageAge < maxAge; // Only apply to messages newer than the disappearing time
          });

          // Set timers for recent messages
          recentMessages.forEach((message: Message) => {
            const messageAge = Date.now() - new Date(message.timestamp).getTime();
            const timeLeft = (disappearingTime * 60 * 60 * 1000) - messageAge;
            
            if (timeLeft > 0) {
              setTimeout(async () => {
                try {
                  // Actually delete message from server storage
                  await storage.deleteMessage(message.id);
                  
                  // Notify all participants
                  participants.forEach(participantAddress => {
                    const participantSocketId = onlineUsers.get(participantAddress);
                    if (participantSocketId) {
                      io.to(participantSocketId).emit('message-auto-deleted', {
                        messageId: message.id,
                        conversationId: conversationId
                      });
                    }
                  });
                  
                } catch (error) {
                  console.error('Failed to auto-delete message:', error);
                }
              }, timeLeft);
            }
          });
        }
        
      } catch (err) {
        console.error('Failed handling disappearing-messages-updated', err);
        socket.emit('error', { error: 'Failed to update disappearing messages' });
      }
    });

    socket.on('read-receipt', async (data) => {
      try {
        await storage.updateMessage(data.messageId, { read: true });
        
        // Chỉ gửi read receipt tới những người trong cuộc trò chuyện
        const conversation = await storage.getConversation(data.conversationId);
        if (conversation) {
          conversation.participants.forEach(participant => {
            const recipientSocketId = onlineUsers.get(participant);
            if (recipientSocketId) {
              io.to(recipientSocketId).emit('message-read', data);
            }
          });
        }
      } catch (error) {
        console.error('Error marking message as read:', error);
      }
    });

    // Enhanced read receipt system - mark multiple messages as seen
    socket.on('messages-seen', async (data: { 
      messageIds: string[]; 
      conversationId: string; 
      userAddress: string; 
    }) => {
      try {
        const { messageIds, conversationId, userAddress } = data;
        
        // Create read receipts for all messages
        for (const messageId of messageIds) {
          await storage.createReadReceipt({
            messageId,
            conversationId,
            userAddress
          });
        }
        
        // Broadcast to all participants in the conversation
        const conversation = await storage.getConversation(conversationId);
        if (conversation) {
          conversation.participants.forEach(participant => {
            const recipientSocketId = onlineUsers.get(participant);
            if (recipientSocketId) {
              io.to(recipientSocketId).emit('messages-seen-update', {
                messageIds,
                conversationId,
                seenBy: userAddress,
                seenAt: new Date()
              });
            }
          });
        }
      } catch (error) {
        console.error('Error handling messages-seen:', error);
      }
    });

    // Call signaling events
    socket.on('call-start', async (data: {
      callId: string;
      type: 'voice' | 'video';
      conversationId: string;
      participants: string[];
    }) => {
      try {
        const { callId, type, conversationId, participants } = data;
        
        // Get caller info
        const callerProfile = await storage.getUserByEthereumAddress(socket.userAddress || '');
        
        // Get all participant profiles
        const participantProfiles = new Map<string, any>();
        for (const participantAddress of participants) {
          try {
            const profile = await storage.getUserByEthereumAddress(participantAddress);
            participantProfiles.set(participantAddress, {
              address: participantAddress,
              displayName: profile?.displayName || `User ${participantAddress.slice(0, 6)}`,
              avatarUrl: profile?.avatarDataUrl
            });
          } catch (error) {
            participantProfiles.set(participantAddress, {
              address: participantAddress,
              displayName: `User ${participantAddress.slice(0, 6)}`,
              avatarUrl: undefined
            });
          }
        }
        
        // Send call invitation to all participants (except caller)
        participants.forEach(participantAddress => {
          if (participantAddress !== socket.userAddress) {
            const recipientSocketId = onlineUsers.get(participantAddress);
            if (recipientSocketId) {
              io.to(recipientSocketId).emit('incoming-call', {
                callId,
                type,
                conversationId,
                caller: {
                  address: socket.userAddress,
                  displayName: callerProfile?.displayName || socket.displayName,
                  avatarUrl: callerProfile?.avatarDataUrl
                },
                participants,
                participantProfiles: Array.from(participantProfiles.values())
              });
            }
          }
        });
      } catch (error) {
        console.error('Error handling call-start:', error);
      }
    });

    socket.on('call-answer', async (data: { callId: string; userAddress: string }) => {
      try {
        // Broadcast to all participants that someone answered
        io.emit('call-answered', data);
      } catch (error) {
        console.error('Error handling call-answer:', error);
      }
    });

    socket.on('call-decline', async (data: { callId: string; userAddress: string }) => {
      try {
        // Broadcast to all participants that call was declined
        io.emit('call-declined', data);
      } catch (error) {
        console.error('Error handling call-decline:', error);
      }
    });

    socket.on('call-end', async (data: { callId: string; userAddress?: string }) => {
      try {
        // Broadcast to all participants that call ended
        io.emit('call-ended', data);
      } catch (error) {
        console.error('Error handling call-end:', error);
      }
    });

    // Call signaling events
    socket.on('call:start', (data: {
      to: string;
      type: 'audio' | 'video';
      from: string;
      displayName: string;
    }) => {
      try {
        const targetSocketId = onlineUsers.get(data.to);
        if (targetSocketId) {
          const callId = `call-${Date.now()}-${data.from}-${data.to}`;
          io.to(targetSocketId).emit('call:incoming', {
            from: data.from,
            type: data.type,
            displayName: data.displayName,
            callId
          });
        } else {
          // User offline - send busy signal
          socket.emit('call:rejected');
        }
      } catch (error) {
        console.error('Error handling call:start:', error);
      }
    });

    socket.on('call:accept', (data: { to: string }) => {
      try {
        const targetSocketId = onlineUsers.get(data.to);
        if (targetSocketId) {
          io.to(targetSocketId).emit('call:accepted', {
            from: socket.userAddress
          });
        }
      } catch (error) {
        console.error('Error handling call:accept:', error);
      }
    });

    socket.on('call:reject', (data: { to: string }) => {
      try {
        const targetSocketId = onlineUsers.get(data.to);
        if (targetSocketId) {
          io.to(targetSocketId).emit('call:rejected');
        }
      } catch (error) {
        console.error('Error handling call:reject:', error);
      }
    });

    socket.on('call:offer', (data: {
      to: string;
      offer: RTCSessionDescriptionInit;
    }) => {
      try {
        const targetSocketId = onlineUsers.get(data.to);
        if (targetSocketId) {
          io.to(targetSocketId).emit('call:offer', {
            from: socket.userAddress,
            offer: data.offer
          });
        }
      } catch (error) {
        console.error('Error handling call:offer:', error);
      }
    });

    socket.on('call:answer', (data: {
      to: string;
      answer: RTCSessionDescriptionInit;
    }) => {
      try {
        const targetSocketId = onlineUsers.get(data.to);
        if (targetSocketId) {
          io.to(targetSocketId).emit('call:answer', {
            from: socket.userAddress,
            answer: data.answer
          });
        }
      } catch (error) {
        console.error('Error handling call:answer:', error);
      }
    });

    socket.on('call:ice', (data: {
      to: string;
      candidate: RTCIceCandidateInit;
    }) => {
      try {
        const targetSocketId = onlineUsers.get(data.to);
        if (targetSocketId) {
          io.to(targetSocketId).emit('call:ice', {
            from: socket.userAddress,
            candidate: data.candidate
          });
        }
      } catch (error) {
        console.error('Error handling call:ice:', error);
      }
    });

    socket.on('call:end', (data: { to: string }) => {
      try {
        const targetSocketId = onlineUsers.get(data.to);
        if (targetSocketId) {
          io.to(targetSocketId).emit('call:ended');
        }
      } catch (error) {
        console.error('Error handling call:end:', error);
      }
    });
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const userData = insertUserSchema.parse(req.body);
      
      const existing = await storage.getUserByEthereumAddress(userData.ethereumAddress);
      if (existing) {
        return res.json(existing);
      }

      const user = await storage.createUser(userData);
      res.json(user);
    } catch (error: any) {
      console.error('Registration error:', error);
      res.status(400).json({ error: error.message });
    }
  });

  app.get('/api/users/:address', async (req, res) => {
    try {
      const address = req.params.address;      
      const user = await storage.getUserByEthereumAddress(address);
      if (!user) {
        return res.status(404).json({ 
          error: 'User not found',
          address: address,
          suggestion: 'User needs to connect via WebSocket first to auto-register'
        });
      }
      res.json(user);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.patch('/api/users/:address', async (req, res) => {
    try {
      const { address } = req.params;
      const { displayName, avatarDataUrl } = req.body;
      
      const user = await storage.getUserByEthereumAddress(address);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      const updates: any = {};
      if (displayName !== undefined) updates.displayName = displayName;
      if (avatarDataUrl !== undefined) updates.avatarDataUrl = avatarDataUrl;

      const updatedUser = await storage.updateUser(address, updates);
      
      // Broadcast profile update to all connected clients
      io.emit('user-profile-updated', {
        address,
        displayName: updatedUser?.displayName,
        avatarDataUrl: updatedUser?.avatarDataUrl,
      });
      
      res.json(updatedUser);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/conversations', async (req, res) => {
    try {
      const conversationData = insertConversationSchema.parse(req.body);
      
      const existing = await storage.getConversation(conversationData.id);
      if (existing) {
        return res.json(existing);
      }

      // Validate participants
      if (conversationData.type === 'direct') {
        // For direct chats, validate that both participants exist
        if (conversationData.participants.length !== 2) {
          return res.status(400).json({ 
            error: 'Direct conversations must have exactly 2 participants' 
          });
        }
        
        for (const participantAddress of conversationData.participants) {
          const user = await storage.getUserByEthereumAddress(participantAddress);
          if (!user) {
            return res.status(400).json({ 
              error: `User ${participantAddress} not found. They need to register first.` 
            });
          }
        }
      } else if (conversationData.type === 'group') {
        // For group chats, validate minimum participants and creator
        if (conversationData.participants.length < 2) {
          return res.status(400).json({ 
            error: 'Group conversations must have at least 2 participants' 
          });
        }
        
        if (!conversationData.createdBy) {
          return res.status(400).json({ 
            error: 'Group conversations must have a creator' 
          });
        }
        
        // Ensure creator is in participants list
        if (!conversationData.participants.includes(conversationData.createdBy)) {
          conversationData.participants.push(conversationData.createdBy);
        }
        
        // Validate group name
        if (!(conversationData as any).name || (conversationData as any).name.trim().length === 0) {
          return res.status(400).json({ 
            error: 'Group conversations must have a name' 
          });
        }
      }

      const conversation = await storage.createConversation(conversationData);
      res.json(conversation);
    } catch (error: any) {
      console.error('Error creating conversation:', error.message);
      res.status(400).json({ error: error.message });
    }
  });

  app.get('/api/conversations/:address', async (req, res) => {
    try {
      const conversations = await storage.getConversationsByParticipant(req.params.address);
      res.json(conversations);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/messages/:conversationId', async (req, res) => {
    try {
      const messages = await storage.getMessagesByConversation(req.params.conversationId);
      res.json(messages);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Accept multipart/form-data uploads with a `file` field and additional
  // metadata fields: cid, mimeType, size, name, uploadedBy
  app.post('/api/files', upload.single('file'), async (req, res) => {
    try {
      // if we received a file buffer, convert to base64 data URL
      let dataUrl: string | undefined = undefined;
      if (req.file && req.file.buffer) {
        const b64 = req.file.buffer.toString('base64');
        dataUrl = `data:${req.file.mimetype};base64,${b64}`;
      }

      // build insert object; allow clients to provide cid and other fields
      const payload: any = {
        cid: req.body.cid,
        data: dataUrl || req.body.data,
        mimeType: req.body.mimeType || req.file?.mimetype || 'application/octet-stream',
        size: req.body.size || (req.file ? String(req.file.size) : '0'),
        uploadedBy: req.body.uploadedBy || 'unknown',
        pinned: req.body.pinned !== undefined ? (req.body.pinned === 'true' || req.body.pinned === true) : true,
      };

      // Only allow image and video uploads
      const mime = payload.mimeType || '';
      if (!(mime.startsWith('image/') || mime.startsWith('video/'))) {
        return res.status(400).json({ error: 'Chỉ cho phép upload ảnh và video (only image/video allowed)' });
      }

      const fileData = insertFileSchema.parse(payload);
      const file = await storage.createFile(fileData);
      res.json(file);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get('/api/files/:cid', async (req, res) => {
    try {
      const file = await storage.getFile(req.params.cid);
      if (!file) {
        return res.status(404).json({ error: 'File not found' });
      }
      res.json(file);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Friend management endpoints
  app.get('/api/users/search', async (req, res) => {
    try {
      const { q } = req.query;
      if (!q || typeof q !== 'string') {
        return res.json([]);
      }

      const users = await storage.searchUsers(q);
      res.json(users);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/friend-requests', async (req, res) => {
    
    try {
      const { requesterAddress, addresseeAddress } = req.body;
      
      // Debug: Show all existing friend requests
      const allExisting = await storage.getAllFriendRequests();
      
      if (!requesterAddress || !addresseeAddress) {
        return res.status(400).json({ error: 'Missing requesterAddress or addresseeAddress' });
      }
      
      // Check if friendship already exists
      const existingFriendship = await storage.getFriendship(requesterAddress, addresseeAddress);
      if (existingFriendship) {

        return res.status(400).json({ error: 'Friendship already exists or pending' });
      }

      const friendRequest = await storage.createFriendRequest({
        requesterAddress,
        addresseeAddress,
        status: 'pending'
      });



      // Get requester profile for notification
      const requesterProfile = await storage.getUserByEthereumAddress(requesterAddress);
      
      // Try to notify addressee via socket if they're online
      // Note: addressee might not be registered yet, so we don't require them to exist
      const addresseeSocketId = onlineUsers.get(addresseeAddress);
      if (addresseeSocketId) {
        const notification = {
          id: friendRequest.id,
          fromAddress: requesterAddress,
          fromDisplayName: requesterProfile?.displayName || `User ${requesterAddress.slice(0, 6)}`,
          fromAvatarUrl: requesterProfile?.avatarDataUrl,
          createdAt: friendRequest.createdAt
        };
        
        io.to(addresseeSocketId).emit('new-friend-request', notification);
      }

      res.json(friendRequest);
    } catch (error: any) {
      console.error('Error in POST /api/friend-requests:', error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/friend-requests/:userAddress', async (req, res) => {
    try {
      const { userAddress } = req.params;
      const requests = await storage.getFriendRequests(userAddress);

      res.json(requests);
    } catch (error: any) {
      console.error('Error getting friend requests:', error);
      res.status(500).json({ error: error.message });
    }
  });

  app.patch('/api/friend-requests/:requestId', async (req, res) => {
    try {
      const { requestId } = req.params;
      const { action } = req.body; // 'accept' | 'decline'
      
      const request = await storage.getFriendRequest(requestId);
      if (!request) {
        return res.status(404).json({ error: 'Friend request not found' });
      }

      if (action === 'accept') {
        await storage.updateFriendRequest(requestId, { status: 'accepted' });
        
        // Get profiles for notification
        const requesterProfile = await storage.getUserByEthereumAddress(request.requesterAddress);
        const addresseeProfile = await storage.getUserByEthereumAddress(request.addresseeAddress);
        
        // Notify requester via socket
        const requesterSocketId = onlineUsers.get(request.requesterAddress);
        if (requesterSocketId) {
          io.to(requesterSocketId).emit('friend-request-accepted', {
            friendAddress: request.addresseeAddress,
            friendProfile: {
              displayName: addresseeProfile?.displayName,
              avatarDataUrl: addresseeProfile?.avatarDataUrl
            }
          });
        }
      } else {
        await storage.updateFriendRequest(requestId, { status: 'declined' });
        
        // Notify requester via socket
        const requesterSocketId = onlineUsers.get(request.requesterAddress);
        if (requesterSocketId) {
          io.to(requesterSocketId).emit('friend-request-declined', {
            friendAddress: request.addresseeAddress
          });
        }
      }

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/friends/:userAddress', async (req, res) => {
    try {
      const { userAddress } = req.params;
      const friends = await storage.getFriends(userAddress);
      res.json(friends);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Check friendship status between two users
  app.get('/api/friends/:userAddress/:friendAddress', async (req, res) => {
    try {
      const { userAddress, friendAddress } = req.params;
      
      // Find the friendship
      const friendship = await storage.getFriendship(userAddress, friendAddress);
      if (!friendship) {
        return res.status(404).json({ error: 'Friendship not found' });
      }

      res.json({
        id: friendship.id,
        status: friendship.status,
        createdAt: friendship.createdAt,
        updatedAt: friendship.updatedAt
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Unfriend endpoint
  app.delete('/api/friends/:userAddress/:friendAddress', async (req, res) => {
    try {
      const { userAddress, friendAddress } = req.params;
      
      // Find the friendship
      const friendship = await storage.getFriendship(userAddress, friendAddress);
      if (!friendship || friendship.status !== 'accepted') {
        return res.status(404).json({ error: 'Friendship not found' });
      }

      // Delete the friendship
      await storage.deleteFriendship(friendship.id);
      
      // Notify both users via socket
      const userSocketId = onlineUsers.get(userAddress);
      const friendSocketId = onlineUsers.get(friendAddress);
      
      if (userSocketId) {
        io.to(userSocketId).emit('friendship-ended', {
          friendAddress,
          endedBy: userAddress
        });
      }
      
      if (friendSocketId) {
        io.to(friendSocketId).emit('friendship-ended', {
          friendAddress: userAddress,
          endedBy: userAddress
        });
      }

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Debug endpoint to check all friend requests
  app.get('/api/debug/friend-requests', async (req, res) => {
    try {
      const allRequests = await storage.getAllFriendRequests();
      res.json({
        total: allRequests.length,
        requests: allRequests.map(req => ({
          id: req.id,
          from: req.requesterAddress,
          to: req.addresseeAddress,
          status: req.status,
          createdAt: req.createdAt
        }))
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Debug endpoint to clear all friend requests (for testing)
  app.delete('/api/debug/friend-requests', async (req, res) => {
    try {
      const deletedCount = await storage.clearAllFriendRequests();
      res.json({ message: `Cleared ${deletedCount} friend requests`, count: deletedCount });
    } catch (error: any) {
      console.error('❌ Error clearing friend requests:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Simple test endpoint
  app.get('/api/test', (req, res) => {
    res.json({ 
      message: 'Server is working!', 
      timestamp: new Date().toISOString(),
      endpoints: [
        'GET /api/test',
        'POST /api/friend-requests',
        'GET /api/friend-requests/:userAddress',
        'GET /api/debug/friend-requests'
      ]
    });
  });

  // Debug endpoint for group conversations
  app.get('/api/debug/conversations', async (req, res) => {
    try {
      const allConversations = await storage.getAllConversations();
      const groupConversations = allConversations.filter(c => c.type === 'group');
      
      res.json({
        total: allConversations.length,
        groups: groupConversations.length,
        direct: allConversations.length - groupConversations.length,
        onlineUsers: Array.from(onlineUsers.keys()),
        conversations: allConversations.map(conv => ({
          id: conv.id,
          type: conv.type,
          name: (conv as any).name,
          participantCount: conv.participants.length,
          participants: conv.participants,
          admins: (conv as any).admins,
          lastMessageAt: conv.lastMessageAt,
          createdAt: conv.createdAt
        }))
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Group management endpoints
  app.post('/api/groups/:groupId/members', async (req, res) => {
    try {
      const { groupId } = req.params;
      const { memberAddress, addedBy } = req.body;
      
      const conversation = await storage.getConversation(groupId);
      if (!conversation || conversation.type !== 'group') {
        return res.status(404).json({ error: 'Group not found' });
      }

      // Check if requester is admin
      const admins = (conversation as any).admins || [];
      if (!admins.includes(addedBy)) {
        return res.status(403).json({ error: 'Only admins can add members' });
      }

      // Add member to participants
      const participants = [...conversation.participants];
      if (!participants.includes(memberAddress)) {
        participants.push(memberAddress);
        
        await storage.updateConversation(groupId, { participants });
        
        // Broadcast group update
        io.emit('group-member-added', {
          groupId,
          memberAddress,
          addedBy,
          participants
        });
      }

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete('/api/groups/:groupId/members/:memberAddress', async (req, res) => {
    try {
      const { groupId, memberAddress } = req.params;
      const { removedBy } = req.body;
      
      const conversation = await storage.getConversation(groupId);
      if (!conversation || conversation.type !== 'group') {
        return res.status(404).json({ error: 'Group not found' });
      }

      // Check if requester is admin or removing themselves
      const admins = (conversation as any).admins || [];
      if (!admins.includes(removedBy) && removedBy !== memberAddress) {
        return res.status(403).json({ error: 'Only admins can remove members' });
      }

      // Remove member from participants and admins
      const participants = conversation.participants.filter(p => p !== memberAddress);
      const updatedAdmins = admins.filter((a: string) => a !== memberAddress);
      
      await storage.updateConversation(groupId, { 
        participants,
        admins: updatedAdmins
      });
      
      // Broadcast group update
      io.emit('group-member-removed', {
        groupId,
        memberAddress,
        removedBy,
        participants
      });

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.patch('/api/groups/:groupId/admins', async (req, res) => {
    try {
      const { groupId } = req.params;
      const { memberAddress, action, performedBy } = req.body; // action: 'add' | 'remove'
      
      const conversation = await storage.getConversation(groupId);
      if (!conversation || conversation.type !== 'group') {
        return res.status(404).json({ error: 'Group not found' });
      }

      // Check if requester is admin
      const admins = (conversation as any).admins || [];
      if (!admins.includes(performedBy)) {
        return res.status(403).json({ error: 'Only admins can manage admin roles' });
      }

      let updatedAdmins = [...admins];
      if (action === 'add' && !updatedAdmins.includes(memberAddress)) {
        updatedAdmins.push(memberAddress);
      } else if (action === 'remove') {
        updatedAdmins = updatedAdmins.filter(a => a !== memberAddress);
      }
      
      await storage.updateConversation(groupId, { admins: updatedAdmins });
      
      // Broadcast admin update
      io.emit('group-admin-updated', {
        groupId,
        memberAddress,
        action,
        performedBy,
        admins: updatedAdmins
      });

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.patch('/api/groups/:groupId', async (req, res) => {
    try {
      const { groupId } = req.params;
      const { name, description, avatarDataUrl, updatedBy } = req.body;
      
      const conversation = await storage.getConversation(groupId);
      if (!conversation || conversation.type !== 'group') {
        return res.status(404).json({ error: 'Group not found' });
      }

      // Check if requester is admin
      const admins = (conversation as any).admins || [];
      if (!admins.includes(updatedBy)) {
        return res.status(403).json({ error: 'Only admins can update group info' });
      }

      const updates: any = {};
      if (name !== undefined) updates.name = name;
      if (description !== undefined) updates.description = description;
      if (avatarDataUrl !== undefined) updates.avatarDataUrl = avatarDataUrl;
      
      await storage.updateConversation(groupId, updates);
      
      // Broadcast group info update
      io.emit('group-info-updated', {
        groupId,
        updates,
        updatedBy
      });

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Disband group (only group owner)
  app.delete('/api/groups/:groupId/disband', async (req, res) => {
    try {
      const { groupId } = req.params;
      const { disbandedBy } = req.body;
      
      const conversation = await storage.getConversation(groupId);
      if (!conversation || conversation.type !== 'group') {
        return res.status(404).json({ error: 'Group not found' });
      }

      // Check if requester is the group owner
      const createdBy = (conversation as any).createdBy;
      if (createdBy !== disbandedBy) {
        return res.status(403).json({ error: 'Only group owner can disband the group' });
      }

      // Notify all members before deleting
      conversation.participants.forEach(participant => {
        const recipientSocketId = onlineUsers.get(participant);
        if (recipientSocketId) {
          io.to(recipientSocketId).emit('group-disbanded', {
            groupId,
            disbandedBy,
            groupName: (conversation as any).name || 'Nhóm'
          });
        }
      });

      // Delete the conversation (this will cascade delete messages)
      await storage.deleteConversation(groupId);

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Read receipt endpoints
  app.get('/api/messages/:messageId/read-receipts', async (req, res) => {
    try {
      const { messageId } = req.params;
      const receipts = await storage.getReadReceipts(messageId);
      
      // Enrich with user profiles
      const enrichedReceipts = await Promise.all(
        receipts.map(async (receipt) => {
          const user = await storage.getUserByEthereumAddress(receipt.userAddress);
          return {
            ...receipt,
            userProfile: user ? {
              displayName: user.displayName,
              avatarDataUrl: (user as any).avatarDataUrl
            } : {
              displayName: `User ${receipt.userAddress.slice(0, 6)}`,
              avatarDataUrl: undefined
            }
          };
        })
      );
      
      res.json(enrichedReceipts);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/conversations/:conversationId/read-receipts', async (req, res) => {
    try {
      const { conversationId } = req.params;
      const receipts = await storage.getReadReceiptsForConversation(conversationId);
      
      // Group by message ID for easier client processing
      const receiptsByMessage = receipts.reduce((acc, receipt) => {
        if (!acc[receipt.messageId]) {
          acc[receipt.messageId] = [];
        }
        acc[receipt.messageId].push(receipt);
        return acc;
      }, {} as Record<string, ReadReceipt[]>);
      
      res.json(receiptsByMessage);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Friend request API
  app.post('/api/friends/request', async (req, res) => {
    try {
      const { fromAddress, toAddress } = req.body;
      
      if (!fromAddress || !toAddress) {
        return res.status(400).json({ error: 'Missing fromAddress or toAddress' });
      }

      // Create friend request
      const friendRequest = await storage.createFriendRequest({
        requesterAddress: fromAddress,
        addresseeAddress: toAddress,
        status: 'pending'
      });

      // Send real-time notification to recipient if they're online
      const recipientSocketId = onlineUsers.get(toAddress);
      if (recipientSocketId) {
        // Get sender profile for notification
        const senderUser = await storage.getUserByEthereumAddress(fromAddress);
        
        const notification = {
          id: friendRequest.id,
          fromAddress,
          fromDisplayName: senderUser?.displayName || `User ${fromAddress.slice(0, 6)}`,
          createdAt: friendRequest.createdAt
        };
        
        io.to(recipientSocketId).emit('new-friend-request', notification);
      } else {
      }

      res.json({ success: true, friendRequest });
    } catch (error: any) {
      console.error('Failed to create friend request:', error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/friends/accept', async (req, res) => {
    try {
      const { requestId, userAddress } = req.body;
      
      if (!requestId || !userAddress) {
        return res.status(400).json({ error: 'Missing requestId or userAddress' });
      }

      // Update friend request status
      const updatedRequest = await storage.updateFriendRequest(requestId, { 
        status: 'accepted'
      });

      if (!updatedRequest) {
        return res.status(404).json({ error: 'Friend request not found' });
      }

      // Send notification to requester if they're online
      const requesterSocketId = onlineUsers.get(updatedRequest.requesterAddress);
      if (requesterSocketId) {
        const accepterUser = await storage.getUserByEthereumAddress(userAddress);
        
        io.to(requesterSocketId).emit('friend-request-accepted', {
          fromAddress: userAddress,
          fromDisplayName: accepterUser?.displayName || `User ${userAddress.slice(0, 6)}`,
          acceptedAt: updatedRequest.updatedAt
        });
      }

      res.json({ success: true, friendRequest: updatedRequest });
    } catch (error: any) {
      console.error('Failed to accept friend request:', error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/friends/decline', async (req, res) => {
    try {
      const { requestId } = req.body;
      
      if (!requestId) {
        return res.status(400).json({ error: 'Missing requestId' });
      }

      // Update friend request status
      const updatedRequest = await storage.updateFriendRequest(requestId, { 
        status: 'declined'
      });

      if (!updatedRequest) {
        return res.status(404).json({ error: 'Friend request not found' });
      }

      res.json({ success: true, friendRequest: updatedRequest });
    } catch (error: any) {
      console.error('Failed to decline friend request:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return httpServer;
}
