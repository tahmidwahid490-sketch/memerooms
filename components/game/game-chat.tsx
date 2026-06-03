'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import useSWR from 'swr'
import { GameMode, GameModeConfig, GAME_MODE_CONFIGS, PlayerIdentity } from '@/lib/game/types'
import { loadPlayer, savePlayer } from '@/lib/game/storage'

interface ChatMessage {
  id: string
  username: string
  discriminator: string
  message: string
  created_at: string
}

interface ChatResponse {
  connected: boolean
  messages: ChatMessage[]
  error?: string
}

const fetcher = (url: string) => fetch(url).then(res => res.json())

// Generate random discriminator
function generateDiscriminator(): string {
  return String(Math.floor(Math.random() * 10000)).padStart(4, '0')
}

// Format relative time
function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffSeconds = Math.floor(diffMs / 1000)
  
  if (diffSeconds < 60) return 'just now'
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`
  return `${Math.floor(diffSeconds / 86400)}d ago`
}

interface GameChatProps {
  mode: GameMode
  config?: GameModeConfig
  isOpen: boolean
  onToggle: () => void
}

export function GameChat({ mode, config: propConfig, isOpen, onToggle }: GameChatProps) {
  const config = propConfig || GAME_MODE_CONFIGS[mode]
  const [message, setMessage] = useState('')
  const [player, setPlayer] = useState<PlayerIdentity | null>(null)
  const [isSending, setIsSending] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Fetch chat messages with SWR (5 second polling)
  const { data, error, mutate } = useSWR<ChatResponse>(
    isOpen ? '/api/chat' : null,
    fetcher,
    { refreshInterval: 5000 }
  )

  // Load player identity
  useEffect(() => {
    const savedPlayer = loadPlayer()
    if (savedPlayer) {
      setPlayer(savedPlayer)
    } else {
      // Generate a default player identity
      const defaultPlayer: PlayerIdentity = {
        username: `Player${Math.floor(Math.random() * 1000)}`,
        discriminator: generateDiscriminator()
      }
      setPlayer(defaultPlayer)
      savePlayer(defaultPlayer)
    }
  }, [])

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (messagesEndRef.current && isOpen) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [data?.messages, isOpen])

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isOpen])

  // Handle keyboard shortcut (C key)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't toggle if typing in input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return
      }
      if (e.key === 'c' || e.key === 'C') {
        onToggle()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onToggle])

  const handleSend = useCallback(async () => {
    if (!message.trim() || !player || isSending) return

    setIsSending(true)
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: player.username,
          discriminator: player.discriminator,
          message: message.trim()
        })
      })

      if (response.ok) {
        setMessage('')
        // Refresh messages
        mutate()
      }
    } catch (err) {
      console.error('[v0] Error sending message:', err)
    } finally {
      setIsSending(false)
    }
  }, [message, player, isSending, mutate])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // Chat toggle button (always visible)
  const ChatToggleButton = () => (
    <button
      onClick={onToggle}
      className="fixed bottom-24 right-4 p-3 rounded-xl backdrop-blur-md border pointer-events-auto transition-all hover:scale-105 z-50"
      style={{ 
        backgroundColor: `${config.uiPrimaryColor}cc`,
        borderColor: config.uiAccentColor + '40'
      }}
      title="Toggle Chat (C)"
    >
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke={config.uiAccentColor} strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
      {data?.messages && data.messages.length > 0 && (
        <span 
          className="absolute -top-1 -right-1 w-5 h-5 rounded-full text-xs flex items-center justify-center text-white"
          style={{ backgroundColor: config.uiAccentColor }}
        >
          {data.messages.length > 9 ? '9+' : data.messages.length}
        </span>
      )}
    </button>
  )

  if (!isOpen) {
    return <ChatToggleButton />
  }

  const isConnected = data?.connected ?? false
  const messages = data?.messages ?? []

  return (
    <>
      <ChatToggleButton />
      
      {/* Chat Panel */}
      <div 
        className="fixed bottom-24 right-16 w-80 max-h-96 rounded-xl backdrop-blur-md border overflow-hidden pointer-events-auto z-50 flex flex-col"
        style={{ 
          backgroundColor: `${config.uiPrimaryColor}ee`,
          borderColor: config.uiAccentColor + '40',
          fontFamily: config.fontFamily
        }}
      >
        {/* Header */}
        <div 
          className="px-4 py-2 border-b flex items-center justify-between"
          style={{ borderColor: config.uiAccentColor + '20' }}
        >
          <span className="text-sm font-bold" style={{ color: config.uiAccentColor }}>
            Global Chat
          </span>
          <button
            onClick={onToggle}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-64">
          {!isConnected ? (
            <div className="text-center py-8">
              <div className="text-gray-500 text-sm mb-2">
                Connect Neon to enable global chat
              </div>
              <div className="text-xs text-gray-600">
                Add a database integration to chat with other players
              </div>
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-sm">
              No messages yet. Be the first to chat!
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="text-sm">
                <div className="flex items-baseline gap-1">
                  <span 
                    className="font-semibold"
                    style={{ color: config.uiAccentColor }}
                  >
                    {msg.username}
                  </span>
                  <span className="text-gray-500 text-xs">#{msg.discriminator}</span>
                  <span className="text-gray-600 text-xs ml-auto">
                    {formatRelativeTime(msg.created_at)}
                  </span>
                </div>
                <div className="text-gray-300 break-words">
                  {msg.message}
                </div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        {isConnected && (
          <div 
            className="px-3 py-2 border-t flex gap-2"
            style={{ borderColor: config.uiAccentColor + '20' }}
          >
            <input
              ref={inputRef}
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              maxLength={500}
              className="flex-1 px-3 py-1.5 rounded-lg text-sm text-white placeholder-gray-500 outline-none"
              style={{ 
                backgroundColor: `${config.uiSecondaryColor}`,
                borderColor: config.uiAccentColor + '30'
              }}
            />
            <button
              onClick={handleSend}
              disabled={!message.trim() || isSending}
              className="px-3 py-1.5 rounded-lg text-sm font-medium transition-all disabled:opacity-50"
              style={{ 
                backgroundColor: config.uiAccentColor,
                color: 'white'
              }}
            >
              Send
            </button>
          </div>
        )}
      </div>
    </>
  )
}
