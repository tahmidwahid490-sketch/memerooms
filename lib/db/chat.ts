import { getPool, isDatabaseAvailable } from './index'

export interface ChatMessage {
  id: string
  username: string
  discriminator: string
  message: string
  created_at: Date
}

// Check if database is connected
export function isDbConnected(): boolean {
  return isDatabaseAvailable()
}

// Fetch recent chat messages (last 50)
export async function getRecentMessages(limit = 50): Promise<ChatMessage[]> {
  const pool = getPool()
  if (!pool) {
    throw new Error('Database not connected')
  }
  
  const result = await pool.query<ChatMessage>(
    `SELECT id, username, discriminator, message, created_at
     FROM chat_messages
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  )
  
  // Return in chronological order (oldest first)
  return result.rows.reverse()
}

// Insert a new chat message
export async function insertMessage(
  username: string,
  discriminator: string,
  message: string
): Promise<ChatMessage> {
  const pool = getPool()
  if (!pool) {
    throw new Error('Database not connected')
  }
  
  const result = await pool.query<ChatMessage>(
    `INSERT INTO chat_messages (username, discriminator, message)
     VALUES ($1, $2, $3)
     RETURNING id, username, discriminator, message, created_at`,
    [username, discriminator, message]
  )
  
  return result.rows[0]
}

// Create the chat_messages table if it doesn't exist
export async function initializeChatTable(): Promise<void> {
  const pool = getPool()
  if (!pool) {
    throw new Error('Database not connected')
  }
  
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      username TEXT NOT NULL,
      discriminator TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
    )
  `)
  
  // Create index for faster queries
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at 
    ON chat_messages (created_at DESC)
  `)
}
