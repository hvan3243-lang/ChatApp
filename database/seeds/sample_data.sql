-- Sample data for DecentralChat development and testing

-- Insert sample users
INSERT INTO users (ethereum_address, display_name, public_key) VALUES
('0x1234567890abcdef1234567890abcdef12345678', 'Alice Cooper', 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...'),
('0xabcdef1234567890abcdef1234567890abcdef12', 'Bob Smith', 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...'),
('0x9876543210fedcba9876543210fedcba98765432', 'Charlie Brown', 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...');

-- Insert sample conversations
INSERT INTO conversations (id, type, participants, created_by) VALUES
('conv_alice_bob', 'direct', ARRAY['0x1234567890abcdef1234567890abcdef12345678', '0xabcdef1234567890abcdef1234567890abcdef12'], '0x1234567890abcdef1234567890abcdef12345678'),
('group_crypto_chat', 'group', ARRAY['0x1234567890abcdef1234567890abcdef12345678', '0xabcdef1234567890abcdef1234567890abcdef12', '0x9876543210fedcba9876543210fedcba98765432'], '0x1234567890abcdef1234567890abcdef12345678');

-- Update group conversation with name and admins
UPDATE conversations SET 
    name = 'Crypto Enthusiasts',
    description = 'Discussion about blockchain and crypto',
    admins = ARRAY['0x1234567890abcdef1234567890abcdef12345678']
WHERE id = 'group_crypto_chat';

-- Insert sample messages
INSERT INTO messages (conversation_id, sender_address, ciphertext, payload_type, signature, nonce) VALUES
('conv_alice_bob', '0x1234567890abcdef1234567890abcdef12345678', '{"0x1234567890abcdef1234567890abcdef12345678":"encrypted_hello","0xabcdef1234567890abcdef1234567890abcdef12":"encrypted_hello_for_bob"}', 'text', 'signature_123', 'nonce_123'),
('conv_alice_bob', '0xabcdef1234567890abcdef1234567890abcdef12', '{"0x1234567890abcdef1234567890abcdef12345678":"encrypted_hi_alice","0xabcdef1234567890abcdef1234567890abcdef12":"encrypted_hi"}', 'text', 'signature_456', 'nonce_456');

-- Insert friend relationships
INSERT INTO friends (requester_address, addressee_address, status) VALUES
('0x1234567890abcdef1234567890abcdef12345678', '0xabcdef1234567890abcdef1234567890abcdef12', 'accepted'),
('0x1234567890abcdef1234567890abcdef12345678', '0x9876543210fedcba9876543210fedcba98765432', 'pending');