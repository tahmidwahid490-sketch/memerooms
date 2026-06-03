import { NextResponse } from 'next/server'
import { getRecentMessages, insertMessage, initializeChatTable, isDbConnected } from '@/lib/db/chat'

// GET - Fetch recent messages
export async function GET() {
  // Check if database is connected
  if (!isDbConnected()) {
    return NextResponse.json(
      { 
        connected: false, 
        error: 'Database not connected. Connect Neon to enable global chat.',
        messages: [] 
      },
      { status: 200 }
    )
  }

  try {
    // Initialize table if needed (will be no-op if already exists)
    await initializeChatTable()
    
    const messages = await getRecentMessages(50)
    return NextResponse.json({ 
      connected: true, 
      messages 
    })
  } catch (error) {
    console.error('[v0] Error fetching chat messages:', error)
    return NextResponse.json(
      { 
        connected: false, 
        error: 'Failed to fetch messages',
        messages: [] 
      },
      { status: 500 }
    )
  }
}

// POST - Send a new message
export async function POST(request: Request) {
  // Check if database is connected
  if (!isDbConnected()) {
    return NextResponse.json(
      { error: 'Database not connected. Connect Neon to enable global chat.' },
      { status: 503 }
    )
  }

  try {
    const body = await request.json()
    const { username, discriminator, message } = body

    // Validate input
    if (!username || !discriminator || !message) {
      return NextResponse.json(
        { error: 'Missing required fields: username, discriminator, message' },
        { status: 400 }
      )
    }

    // Validate message length
    if (message.length > 500) {
      return NextResponse.json(
        { error: 'Message too long (max 500 characters)' },
        { status: 400 }
      )
    }

    // Sanitize input
    const sanitizedMessage = message.trim().slice(0, 500)
    const sanitizedUsername = username.trim().slice(0, 32)
    const sanitizedDiscriminator = discriminator.slice(0, 4)

    // Initialize table if needed
    await initializeChatTable()

    const newMessage = await insertMessage(
      sanitizedUsername,
      sanitizedDiscriminator,
      sanitizedMessage
    )

    return NextResponse.json({ success: true, message: newMessage })
  } catch (error) {
    console.error('[v0] Error sending chat message:', error)
    return NextResponse.json(
      { error: 'Failed to send message' },
      { status: 500 }
    )
  }
}
