import type { CallType } from '@/config/call-types'

export interface Bot {
  id: string
  status: string
  meeting_url: string
  platform?: string
  meeting_id?: string
  /** When the bot entered `status`, per Recall. */
  status_since?: string
}

export interface TranscriptEntry {
  speaker: string
  text: string
  timestamp: string
  confidence: number
  is_final: boolean
  start_time?: number
  end_time?: number
}

export interface Client {
  id: string
  coach_id: string
  name: string
  notes?: string
  meta_performance_vision?: string
  email?: string
  auto_send_questionnaire?: boolean
  questionnaire_lead_time_hours?: number
  auto_send_thrill_form?: boolean
  session_reminders_enabled?: boolean
  weekly_commitment_email_enabled?: boolean
  created_at: string
  updated_at: string
  user_id?: string
  invitation_status?: 'not_invited' | 'invited' | 'accepted'
  invitation_sent_at?: string
  archived_at?: string | null // set = hidden from the coach's client lists
  is_my_client?: boolean
  coach_name?: string
  client_session_stats?: ClientSessionStats[]
}

export interface ClientSessionStats {
  client_id: string
  total_sessions: number
  total_duration_minutes: number
  last_session_date?: string
  average_engagement_score?: number
  average_overall_score?: number
  improvement_trends: Record<string, any>
  coaching_focus_areas: string[]
  updated_at: string
}

export interface CoachingSession {
  id: string
  user_id: string
  bot_id: string
  meeting_url: string
  title?: string | null
  status: string
  /** What kind of call; only 'coaching' is evaluated. Not session_type (capture mode). */
  call_type?: CallType
  client_id?: string
  client?: Client
  created_at: string
  updated_at: string
  // Group session fields
  is_group_session?: boolean
  master_session_id?: string | null
  participant_count?: number | null
}
