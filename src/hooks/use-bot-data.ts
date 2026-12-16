import { useState, useEffect, useCallback, useRef } from 'react'
import { Bot, TranscriptEntry } from '@/types/meeting'
import { SessionService } from '@/services/session-service'
import { MeetingService } from '@/services/meeting-service'
import { useBotWebSocket } from '@/hooks/use-bot-websocket'
import { useWebSocket } from '@/contexts/websocket-context'

interface UseBotDataReturn {
  bot: Bot | null
  transcript: TranscriptEntry[]
  loading: boolean
  error: string | null
  sessionId: string | null
  clientId: string | null
  clientName: string | null
  isGroupSession: boolean
  callType: string | null
  refetch: () => Promise<void>
}

const REFRESH_INTERVAL = 30000 // 30 seconds as fallback when WebSocket is disconnected

// The socket only carries the bot's end-of-call statuses, so the steps before
// recording ("joining", "waiting to be admitted") are read from the backend.
// Once the bot is recording, or a transcript line has arrived, there is nothing
// left to learn this way: the end of the call does come over the socket.
const STATUS_POLL_INTERVAL = 15000
const NO_POLL_BOT_STATUSES = [
  'in_call_recording',
  'call_ended',
  'recording_done',
  'done',
  'fatal',
  'error',
  'completed',
  'stopped',
  'media_expired',
]

export function useBotData(botId: string): UseBotDataReturn {
  const [bot, setBot] = useState<Bot | null>(null)
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([])
  const transcriptMapRef = useRef<Map<string, TranscriptEntry>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [clientId, setClientId] = useState<string | null>(null)
  const [clientName, setClientName] = useState<string | null>(null)
  const [isGroupSession, setIsGroupSession] = useState(false)
  const [callType, setCallType] = useState<string | null>(null)
  const { isConnected } = useWebSocket()

  const ensureSession = useCallback(async (botData: Bot) => {
    try {
      // First check if a session already exists for this bot
      try {
        const existingSession = await SessionService.getSessionByBotId(
          botData.id,
        )
        if (existingSession) {
          setSessionId(existingSession.id)
          setClientId(existingSession.client_id || null)
          setClientName(existingSession.client?.name || null)
          setIsGroupSession(existingSession.is_group_session || false)
          setCallType(existingSession.call_type || null)
          return existingSession.id
        }
      } catch {
        // Session doesn't exist, continue to create one
      }

      // Only create a new session if one doesn't exist
      const newSession = await SessionService.createSession({
        bot_id: botData.id,
        meeting_url: botData.meeting_url,
        session_metadata: {
          status: botData.status,
          platform: botData.platform,
          meeting_id: botData.meeting_id,
        },
      })
      setSessionId(newSession.id)
      setClientId(newSession.client_id || null)
      setClientName(newSession.client?.name || null)
      setIsGroupSession(newSession.is_group_session || false)
      setCallType(newSession.call_type || null)
      return newSession.id
    } catch (error) {
      console.warn('Failed to ensure session exists:', error)
      // Don't fail the whole process if session creation fails
      return null
    }
  }, [])

  const fetchBotData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch bot info and transcript from backend
      const [botInfo, transcriptData] = await Promise.all([
        MeetingService.getBotInfo(botId),
        MeetingService.getRealTimeTranscript(botId),
      ])

      if (botInfo) {
        const normalizedBot: Bot = {
          id: botInfo.id,
          status: botInfo.status,
          meeting_url: botInfo.meeting_url || '#',
          platform: botInfo.platform || 'unknown',
          meeting_id: botInfo.meeting_id,
          status_since: botInfo.updated_at,
        }
        setBot(normalizedBot)

        // Always try to get/create session for any bot
        // This ensures notes and commitments work for both live and completed sessions
        await ensureSession(normalizedBot)
      }

      if (transcriptData && transcriptData.transcripts) {
        // Initialize transcript map
        transcriptMapRef.current.clear()
        const normalizedTranscripts = transcriptData.transcripts.map(
          (entry: any) => ({
            ...entry,
            confidence: entry.confidence ?? 1.0, // Add default confidence if missing
          }),
        )
        normalizedTranscripts.forEach((entry: any) => {
          if (entry.id) {
            transcriptMapRef.current.set(entry.id, entry)
          }
        })
        setTranscript(normalizedTranscripts)
      }

      setLoading(false)
    } catch (err) {
      console.error('Error fetching bot data:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch bot data')
      setLoading(false)
    }
  }, [botId, ensureSession])

  // WebSocket event handlers
  const handleTranscriptNew = useCallback((entry: TranscriptEntry) => {
    // Add to transcript map
    if ((entry as any).id) {
      transcriptMapRef.current.set((entry as any).id, entry)
    }

    // Update transcript array
    setTranscript(prev => [...prev, entry])
  }, [])

  const handleTranscriptUpdate = useCallback(
    (data: { entryId: string; updates: Partial<TranscriptEntry> }) => {
      // Update in map
      const existing = transcriptMapRef.current.get(data.entryId)
      if (existing) {
        const updated = { ...existing, ...data.updates }
        transcriptMapRef.current.set(data.entryId, updated)

        // Update transcript array
        setTranscript(prev =>
          prev.map(entry =>
            (entry as any).id === data.entryId ? updated : entry,
          ),
        )
      }
    },
    [],
  )

  const handleBotStatus = useCallback(
    (data: { status: string; timestamp: string }) => {
      setBot(prev => {
        if (!prev) return null
        return {
          ...prev,
          status: data.status,
          status_since:
            data.status === prev.status ? prev.status_since : data.timestamp,
        }
      })
    },
    [],
  )

  const handleError = useCallback(
    (error: { code: string; message: string }) => {
      console.error('[WebSocket] Bot error:', error)
      setError(error.message)
    },
    [],
  )

  // Use WebSocket events - only join room after bot data is loaded
  // Pass bot to ensure room is only joined when bot exists
  useBotWebSocket(
    botId,
    {
      onTranscriptNew: handleTranscriptNew,
      onTranscriptUpdate: handleTranscriptUpdate,
      onBotStatus: handleBotStatus,
      onError: handleError,
    },
    bot,
  ) // Pass bot to control when room joining happens

  const startPolling = useCallback(() => {
    const interval = setInterval(async () => {
      try {
        // Poll backend for updates
        const [botInfo, transcriptData] = await Promise.all([
          MeetingService.getBotInfo(botId),
          MeetingService.getRealTimeTranscript(botId),
        ])

        if (botInfo) {
          setBot(prevBot => {
            if (!prevBot) return null
            return {
              ...prevBot,
              status: botInfo.status || prevBot.status,
            }
          })
        }

        if (transcriptData && transcriptData.transcripts) {
          const normalizedTranscripts = transcriptData.transcripts.map(
            (entry: any) => ({
              ...entry,
              confidence: entry.confidence ?? 1.0, // Add default confidence if missing
            }),
          )
          setTranscript(normalizedTranscripts)
        }
      } catch {
        // Polling error, continue silently
      }
    }, REFRESH_INTERVAL)

    return () => clearInterval(interval)
  }, [botId])

  useEffect(() => {
    fetchBotData()
  }, [fetchBotData])

  const botStatus = bot?.status
  const hasTranscript = transcript.length > 0
  useEffect(() => {
    if (!botStatus || hasTranscript) return
    if (NO_POLL_BOT_STATUSES.includes(botStatus.toLowerCase())) return
    const interval = setInterval(async () => {
      const botInfo = await MeetingService.getBotInfo(botId, { quiet: true })
      // 'unknown' is what the service returns when the request failed.
      if (!botInfo?.status || botInfo.status === 'unknown') return
      setBot(prev =>
        prev
          ? {
              ...prev,
              status: botInfo.status,
              status_since: botInfo.updated_at ?? prev.status_since,
            }
          : prev,
      )
    }, STATUS_POLL_INTERVAL)
    return () => clearInterval(interval)
  }, [botId, botStatus, hasTranscript])

  useEffect(() => {
    // Only use polling when WebSocket is disconnected
    if (bot && !loading && !error && !isConnected) {
      const cleanup = startPolling()
      return cleanup
    }
  }, [bot, loading, error, isConnected, startPolling])

  return {
    bot,
    transcript,
    loading,
    error,
    sessionId,
    clientId,
    clientName,
    isGroupSession,
    callType,
    refetch: fetchBotData,
  }
}
