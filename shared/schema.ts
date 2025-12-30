import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, jsonb, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// User Profile - linked to Ethereum address
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ethereumAddress: text("ethereum_address").notNull().unique(),
  displayName: text("display_name").notNull(),
  publicKey: text("public_key").notNull(), // Long-term encryption public key
  avatarCid: text("avatar_cid"), // IPFS CID for avatar
  avatarDataUrl: text("avatar_data_url"), // Base64 data URL for avatar
  lastSeen: timestamp("last_seen"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Conversations (1-1 or group)
export const conversations = pgTable("conversations", {
  id: varchar("id").primaryKey(), // Deterministic: hash of participant addresses
  type: text("type").notNull(), // 'direct' or 'group'
  name: text("name"), // Group name (null for direct chats)
  description: text("description"), // Group description
  avatarCid: text("avatar_cid"), // Group avatar IPFS CID
  avatarDataUrl: text("avatar_data_url"), // Group avatar base64
  participants: text("participants").array().notNull(), // Ethereum addresses
  admins: text("admins").array().default([]), // Admin addresses
  createdBy: text("created_by").notNull(), // Creator address
  lastMessageId: varchar("last_message_id"),
  lastMessageAt: timestamp("last_message_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Messages - encrypted content
export const messages = pgTable("messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conversationId: varchar("conversation_id").notNull().references(() => conversations.id),
  senderAddress: text("sender_address").notNull(),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  ciphertext: text("ciphertext").notNull(), // Encrypted message content
  payloadType: text("payload_type").notNull(), // 'text', 'image', 'file'
  fileCid: text("file_cid"), // IPFS CID if file attached
  fileName: text("file_name"), // Original filename
  fileSize: text("file_size"), // File size in bytes
  signature: text("signature").notNull(), // Sender's signature for integrity
  nonce: text("nonce").notNull(), // For replay attack prevention
  delivered: boolean("delivered").default(false),
  read: boolean("read").default(false),
});

// File metadata (IPFS simulation)
export const files = pgTable("files", {
  cid: varchar("cid").primaryKey(), // Content-addressed ID (SHA-256 hash)
  data: text("data").notNull(), // Base64 encoded file data
  mimeType: text("mime_type").notNull(),
  size: text("size").notNull(),
  uploadedBy: text("uploaded_by").notNull(),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
  pinned: boolean("pinned").default(true),
});

// Friend relationships
export const friends = pgTable("friends", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  requesterAddress: text("requester_address").notNull(), // Who sent the friend request
  addresseeAddress: text("addressee_address").notNull(), // Who received the friend request
  status: text("status").notNull(), // 'pending', 'accepted', 'blocked'
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Read receipts - tracks who has seen which messages
export const readReceipts = pgTable("read_receipts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  messageId: varchar("message_id").notNull().references(() => messages.id),
  conversationId: varchar("conversation_id").notNull().references(() => conversations.id),
  userAddress: text("user_address").notNull(),
  readAt: timestamp("read_at").defaultNow().notNull(),
});

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
});

export const insertConversationSchema = createInsertSchema(conversations).omit({
  createdAt: true,
});

export const insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  timestamp: true,
  delivered: true,
  read: true,
});

export const insertFileSchema = createInsertSchema(files).omit({
  uploadedAt: true,
});

export const insertFriendSchema = createInsertSchema(friends).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertReadReceiptSchema = createInsertSchema(readReceipts).omit({
  id: true,
  readAt: true,
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;

export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;

export type FileMetadata = typeof files.$inferSelect;
export type InsertFile = z.infer<typeof insertFileSchema>;

export type Friend = typeof friends.$inferSelect;
export type InsertFriend = z.infer<typeof insertFriendSchema>;

export type ReadReceipt = typeof readReceipts.$inferSelect;
export type InsertReadReceipt = z.infer<typeof insertReadReceiptSchema>;

// Client-side types for crypto operations
export interface KeyPair {
  publicKey: string;
  privateKey: string;
}

export interface EncryptedKeyStore {
  version: string;
  crypto: {
    cipher: string;
    ciphertext: string;
    iv: string;
    salt: string;
  };
  publicKey: string;
  createdAt: string;
  lastRotated?: string;
}

export interface MessagePayload {
  type: 'text' | 'image' | 'file';
  content: string;
  fileName?: string;
  fileSize?: string;
  fileCid?: string;
}

// WebSocket message types
export interface WSMessage {
  type: 'message' | 'typing' | 'read_receipt' | 'online_status' | 'message_seen';
  data: any;
}

export interface ReadReceiptData {
  messageId: string;
  conversationId: string;
  userAddress: string;
  readAt: Date;
}

export interface MessageSeenData {
  messageIds: string[];
  conversationId: string;
  userAddress: string;
  readAt: Date;
}

export interface TypingIndicator {
  conversationId: string;
  userAddress: string;
  isTyping: boolean;
}

export interface OnlineStatus {
  userAddress: string;
  status: 'online' | 'offline' | 'away';
  lastSeen?: Date;
}

// Group chat specific types
export interface GroupInfo {
  id: string;
  name: string;
  description?: string;
  avatarDataUrl?: string;
  participants: string[];
  admins: string[];
  createdBy: string;
  createdAt: Date;
  memberCount: number;
}

export interface GroupMember {
  address: string;
  displayName: string;
  avatarDataUrl?: string;
  isAdmin: boolean;
  joinedAt: Date;
  lastSeen?: Date;
  isOnline: boolean;
}

export interface CreateGroupRequest {
  name: string;
  description?: string;
  participants: string[]; // Ethereum addresses to invite
  avatarDataUrl?: string;
}

export interface GroupAction {
  type: 'add_member' | 'remove_member' | 'make_admin' | 'remove_admin' | 'update_info' | 'leave_group';
  groupId: string;
  targetAddress?: string; // For member actions
  performedBy: string;
  data?: any; // Additional data (e.g., new group info)
}

// Friend-related types
export interface FriendRequest {
  id: string;
  requesterAddress: string;
  addresseeAddress: string;
  status: 'pending' | 'accepted' | 'blocked';
  createdAt: Date;
  updatedAt: Date;
  requesterProfile?: {
    displayName: string;
    avatarDataUrl?: string;
  };
}

export interface FriendProfile {
  address: string;
  displayName: string;
  avatarDataUrl?: string;
  isOnline: boolean;
  lastSeen?: Date;
  friendshipDate: Date;
}
