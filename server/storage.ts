import { 
  type User, 
  type InsertUser,
  type Conversation,
  type InsertConversation,
  type Message,
  type InsertMessage,
  type FileMetadata,
  type InsertFile,
  type Friend,
  type InsertFriend,
  type ReadReceipt,
  type InsertReadReceipt
} from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEthereumAddress(address: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<User>): Promise<User | undefined>;

  getConversation(id: string): Promise<Conversation | undefined>;
  getConversationsByParticipant(address: string): Promise<Conversation[]>;
  getAllConversations(): Promise<Conversation[]>;
  createConversation(conversation: InsertConversation): Promise<Conversation>;
  updateConversation(id: string, updates: Partial<Conversation>): Promise<Conversation | undefined>;
  deleteConversation(id: string): Promise<boolean>;

  getMessage(id: string): Promise<Message | undefined>;
  getMessagesByConversation(conversationId: string): Promise<Message[]>;
  createMessage(message: InsertMessage): Promise<Message>;
  updateMessage(id: string, updates: Partial<Message>): Promise<Message | undefined>;
  deleteMessage(id: string): Promise<boolean>;

  getFile(cid: string): Promise<FileMetadata | undefined>;
  createFile(file: InsertFile): Promise<FileMetadata>;
  deleteFile(cid: string): Promise<boolean>;

  // Friend management
  searchUsers(query: string): Promise<User[]>;
  getFriendship(address1: string, address2: string): Promise<Friend | undefined>;
  createFriendRequest(friend: InsertFriend): Promise<Friend>;
  getFriendRequest(id: string): Promise<Friend | undefined>;
  getFriendRequests(userAddress: string): Promise<{ received: any[]; sent: any[] }>;
  updateFriendRequest(id: string, updates: Partial<Friend>): Promise<Friend | undefined>;
  getFriends(userAddress: string): Promise<any[]>;
  getAllFriendRequests(): Promise<Friend[]>;
  deleteFriendship(friendshipId: string): Promise<boolean>;
  clearAllFriendRequests(): Promise<number>;

  // Read receipts
  createReadReceipt(receipt: InsertReadReceipt): Promise<ReadReceipt>;
  getReadReceipts(messageId: string): Promise<ReadReceipt[]>;
  getReadReceiptsForConversation(conversationId: string): Promise<ReadReceipt[]>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private conversations: Map<string, Conversation>;
  private messages: Map<string, Message>;
  private files: Map<string, FileMetadata>;
  private friends: Map<string, Friend>;
  private readReceipts: Map<string, ReadReceipt>;

  constructor() {
    this.users = new Map();
    this.conversations = new Map();
    this.messages = new Map();
    this.files = new Map();
    this.friends = new Map();
    this.readReceipts = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByEthereumAddress(address: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.ethereumAddress.toLowerCase() === address.toLowerCase()
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { 
      ...insertUser,
      avatarCid: insertUser.avatarCid || null,
      id,
      lastSeen: new Date(),
      createdAt: new Date(),
      ...(insertUser as any).avatarDataUrl ? { avatarDataUrl: (insertUser as any).avatarDataUrl } : {},
    } as any;
    this.users.set(id, user);
    return user;
  }

  async updateUser(idOrAddress: string, updates: Partial<User>): Promise<User | undefined> {
    // Try to find by ID first
    let user = this.users.get(idOrAddress);
    
    // If not found by ID, try by Ethereum address
    if (!user) {
      user = Array.from(this.users.values()).find(
        (u) => u.ethereumAddress.toLowerCase() === idOrAddress.toLowerCase()
      );
    }
    
    if (!user) return undefined;
    
    const updated = { ...user, ...updates };
    this.users.set(user.id, updated);
    return updated;
  }

  async getConversation(id: string): Promise<Conversation | undefined> {
    return this.conversations.get(id);
  }

  async getConversationsByParticipant(address: string): Promise<Conversation[]> {
    return Array.from(this.conversations.values()).filter(
      (conv) => conv.participants.some(p => p.toLowerCase() === address.toLowerCase())
    );
  }

  async getAllConversations(): Promise<Conversation[]> {
    return Array.from(this.conversations.values());
  }

  async createConversation(insertConvo: InsertConversation): Promise<Conversation> {
    const conversation: Conversation = {
      ...insertConvo,
      name: insertConvo.name || null,
      description: insertConvo.description || null,
      avatarCid: insertConvo.avatarCid || null,
      avatarDataUrl: (insertConvo as any).avatarDataUrl || null,
      admins: (insertConvo as any).admins || null,
      lastMessageId: null,
      lastMessageAt: null,
      createdAt: new Date(),
    };
    this.conversations.set(conversation.id, conversation);
    return conversation;
  }

  async updateConversation(id: string, updates: Partial<Conversation>): Promise<Conversation | undefined> {
    const conversation = this.conversations.get(id);
    if (!conversation) return undefined;
    
    const updated = { ...conversation, ...updates };
    this.conversations.set(id, updated);
    return updated;
  }

  async deleteConversation(id: string): Promise<boolean> {
    const conversation = this.conversations.get(id);
    if (!conversation) return false;
    
    // Delete all messages in this conversation
    const messagesToDelete = Array.from(this.messages.values())
      .filter(msg => msg.conversationId === id);
    
    messagesToDelete.forEach(msg => {
      this.messages.delete(msg.id);
    });
    
    // Delete the conversation
    this.conversations.delete(id);
    return true;
  }

  async getMessage(id: string): Promise<Message | undefined> {
    return this.messages.get(id);
  }

  async getMessagesByConversation(conversationId: string): Promise<Message[]> {
    return Array.from(this.messages.values())
      .filter((msg) => msg.conversationId === conversationId)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }

  async createMessage(insertMsg: InsertMessage): Promise<Message> {
    // Respect client-provided ID/timestamp when available to allow client-server reconciliation
    const id = (insertMsg as any).id || randomUUID();
    const timestamp = (insertMsg as any).timestamp ? new Date((insertMsg as any).timestamp) : new Date();
    const message: Message = {
      ...insertMsg,
      fileCid: insertMsg.fileCid || null,
      fileName: insertMsg.fileName || null,
      fileSize: insertMsg.fileSize || null,
      id,
      timestamp,
      delivered: false,
      read: false,
    };
    this.messages.set(id, message);
    return message;
  }

  async updateMessage(id: string, updates: Partial<Message>): Promise<Message | undefined> {
    const message = this.messages.get(id);
    if (!message) return undefined;
    
    const updated = { ...message, ...updates };
    this.messages.set(id, updated);
    return updated;
  }

  async deleteMessage(id: string): Promise<boolean> {
    return this.messages.delete(id);
  }

  async getFile(cid: string): Promise<FileMetadata | undefined> {
    return this.files.get(cid);
  }

  async createFile(insertFile: InsertFile): Promise<FileMetadata> {
    const file: FileMetadata = {
      ...insertFile,
      pinned: insertFile.pinned !== undefined ? insertFile.pinned : true,
      uploadedAt: new Date(),
    };
    this.files.set(file.cid, file);
    return file;
  }

  async deleteFile(cid: string): Promise<boolean> {
    return this.files.delete(cid);
  }

  // Friend management methods
  async searchUsers(query: string): Promise<User[]> {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.users.values()).filter(user => 
      user.displayName.toLowerCase().includes(lowerQuery) ||
      user.ethereumAddress.toLowerCase().includes(lowerQuery)
    ).slice(0, 20); // Limit results
  }

  async getFriendship(address1: string, address2: string): Promise<Friend | undefined> {
    return Array.from(this.friends.values()).find(friend => 
      (friend.requesterAddress.toLowerCase() === address1.toLowerCase() && 
       friend.addresseeAddress.toLowerCase() === address2.toLowerCase()) ||
      (friend.requesterAddress.toLowerCase() === address2.toLowerCase() && 
       friend.addresseeAddress.toLowerCase() === address1.toLowerCase())
    );
  }

  async createFriendRequest(insertFriend: InsertFriend): Promise<Friend> {
    const id = randomUUID();
    const friend: Friend = {
      ...insertFriend,
      id,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.friends.set(id, friend);
    return friend;
  }

  async getFriendRequest(id: string): Promise<Friend | undefined> {
    return this.friends.get(id);
  }

  async getFriendRequests(userAddress: string): Promise<{ received: any[]; sent: any[] }> {
    const allRequests = Array.from(this.friends.values());
    
    const received = allRequests
      .filter(req => 
        req.addresseeAddress.toLowerCase() === userAddress.toLowerCase() && 
        req.status === 'pending'
      )
      .map(req => {
        const requesterProfile = Array.from(this.users.values()).find(
          user => user.ethereumAddress.toLowerCase() === req.requesterAddress.toLowerCase()
        );
        return {
          ...req,
          requesterProfile: requesterProfile ? {
            displayName: requesterProfile.displayName,
            avatarDataUrl: (requesterProfile as any).avatarDataUrl
          } : {
            displayName: `User ${req.requesterAddress.slice(0, 6)}`,
            avatarDataUrl: undefined
          }
        };
      });

    const sent = allRequests.filter(req => 
      req.requesterAddress.toLowerCase() === userAddress.toLowerCase() && 
      req.status === 'pending'
    );

    return { received, sent };
  }

  async getAllFriendRequests(): Promise<Friend[]> {
    return Array.from(this.friends.values());
  }

  async deleteFriendship(friendshipId: string): Promise<boolean> {
    return this.friends.delete(friendshipId);
  }

  async clearAllFriendRequests(): Promise<number> {
    const count = this.friends.size;
    this.friends.clear();
    return count;
  }

  async updateFriendRequest(id: string, updates: Partial<Friend>): Promise<Friend | undefined> {
    const friend = this.friends.get(id);
    if (!friend) return undefined;
    
    const updated = { ...friend, ...updates, updatedAt: new Date() };
    this.friends.set(id, updated);
    return updated;
  }

  async getFriends(userAddress: string): Promise<any[]> {
    const acceptedFriendships = Array.from(this.friends.values()).filter(friend => 
      friend.status === 'accepted' &&
      (friend.requesterAddress.toLowerCase() === userAddress.toLowerCase() ||
       friend.addresseeAddress.toLowerCase() === userAddress.toLowerCase())
    );

    return acceptedFriendships.map(friendship => {
      const friendAddress = friendship.requesterAddress.toLowerCase() === userAddress.toLowerCase() 
        ? friendship.addresseeAddress 
        : friendship.requesterAddress;
      
      const friendProfile = Array.from(this.users.values()).find(
        user => user.ethereumAddress.toLowerCase() === friendAddress.toLowerCase()
      );

      return {
        address: friendAddress,
        displayName: friendProfile?.displayName || `User ${friendAddress.slice(0, 6)}`,
        avatarDataUrl: (friendProfile as any)?.avatarDataUrl || undefined,
        friendshipDate: friendship.updatedAt
      };
    });
  }

  // Read receipt methods
  async createReadReceipt(insertReceipt: InsertReadReceipt): Promise<ReadReceipt> {
    const id = randomUUID();
    const receipt: ReadReceipt = {
      ...insertReceipt,
      id,
      readAt: new Date(),
    };
    this.readReceipts.set(id, receipt);
    return receipt;
  }

  async getReadReceipts(messageId: string): Promise<ReadReceipt[]> {
    return Array.from(this.readReceipts.values())
      .filter(receipt => receipt.messageId === messageId)
      .sort((a, b) => new Date(a.readAt).getTime() - new Date(b.readAt).getTime());
  }

  async getReadReceiptsForConversation(conversationId: string): Promise<ReadReceipt[]> {
    return Array.from(this.readReceipts.values())
      .filter(receipt => receipt.conversationId === conversationId)
      .sort((a, b) => new Date(a.readAt).getTime() - new Date(b.readAt).getTime());
  }
}

// For now, just use MemStorage in production to get the app working
// TODO: Fix database integration later
export const storage = new MemStorage();
