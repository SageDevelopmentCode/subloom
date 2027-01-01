export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      alerts: {
        Row: {
          body: string
          created_at: string
          expires_at: string
          href: string
          id: string
          kind: string
          sent_at: string | null
          taken_at: string | null
          title: string
          tries: number
          urgent: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          expires_at: string
          href: string
          id?: string
          kind: string
          sent_at?: string | null
          taken_at?: string | null
          title: string
          tries?: number
          urgent?: boolean
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          expires_at?: string
          href?: string
          id?: string
          kind?: string
          sent_at?: string | null
          taken_at?: string | null
          title?: string
          tries?: number
          urgent?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ask_days: {
        Row: {
          ask_id: string
          backed_out_at: string | null
          shift_id: string
        }
        ComputedFields: never
        Insert: {
          ask_id: string
          backed_out_at?: string | null
          shift_id: string
        }
        Update: {
          ask_id?: string
          backed_out_at?: string | null
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ask_days_ask_id_fkey"
            columns: ["ask_id"]
            isOneToOne: false
            referencedRelation: "asks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ask_days_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      asks: {
        Row: {
          answer_by: string
          answered_at: string | null
          asked_at: string
          cover_id: string
          hourly_rate: number
          id: string
          match_id: string
          pace: string
          round: number
          status: string
          sub_id: string
        }
        ComputedFields: never
        Insert: {
          answer_by: string
          answered_at?: string | null
          asked_at: string
          cover_id: string
          hourly_rate: number
          id?: string
          match_id: string
          pace: string
          round: number
          status?: string
          sub_id: string
        }
        Update: {
          answer_by?: string
          answered_at?: string | null
          asked_at?: string
          cover_id?: string
          hourly_rate?: number
          id?: string
          match_id?: string
          pace?: string
          round?: number
          status?: string
          sub_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asks_cover_id_fkey"
            columns: ["cover_id"]
            isOneToOne: false
            referencedRelation: "covers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asks_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asks_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      bench_orders: {
        Row: {
          day: string
          match_ids: string[]
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          day: string
          match_ids: string[]
          school_id: string
          updated_at?: string
        }
        Update: {
          day?: string
          match_ids?: string[]
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bench_orders_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      bench_requests: {
        Row: {
          answer_emailed_at: string | null
          answered_at: string | null
          created_at: string
          days: string[]
          emailed_at: string | null
          expires_at: string
          hourly_rate: number
          id: string
          match_id: string | null
          school_id: string
          status: string
          sub_id: string
        }
        ComputedFields: never
        Insert: {
          answer_emailed_at?: string | null
          answered_at?: string | null
          created_at?: string
          days: string[]
          emailed_at?: string | null
          expires_at?: string
          hourly_rate: number
          id?: string
          match_id?: string | null
          school_id: string
          status?: string
          sub_id: string
        }
        Update: {
          answer_emailed_at?: string | null
          answered_at?: string | null
          created_at?: string
          days?: string[]
          emailed_at?: string | null
          expires_at?: string
          hourly_rate?: number
          id?: string
          match_id?: string | null
          school_id?: string
          status?: string
          sub_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bench_requests_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bench_requests_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bench_requests_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      covers: {
        Row: {
          created_at: string
          id: string
          offer: number | null
          part: string
          request: string
          round: number
          school_id: string
          split: boolean
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          offer?: number | null
          part: string
          request: string
          round?: number
          school_id: string
          split?: boolean
          teacher_id: string
        }
        Update: {
          created_at?: string
          id?: string
          offer?: number | null
          part?: string
          request?: string
          round?: number
          school_id?: string
          split?: boolean
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "covers_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "covers_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      day_pay: {
        Row: {
          came_in: string
          cents: number
          checking_since: string | null
          day: string
          hourly_rate: number
          id: string
          owed_at: string
          reminded_at: string | null
          reminders: number
          school_id: string | null
          school_name: string
          shift_id: string | null
          sub_id: string | null
          sub_name: string
          told_sub_at: string | null
          went_out: string
          why: string
          zone: string
        }
        ComputedFields: never
        Insert: {
          came_in: string
          cents: number
          checking_since?: string | null
          day: string
          hourly_rate: number
          id?: string
          owed_at: string
          reminded_at?: string | null
          reminders?: number
          school_id?: string | null
          school_name: string
          shift_id?: string | null
          sub_id?: string | null
          sub_name: string
          told_sub_at?: string | null
          went_out: string
          why?: string
          zone: string
        }
        Update: {
          came_in?: string
          cents?: number
          checking_since?: string | null
          day?: string
          hourly_rate?: number
          id?: string
          owed_at?: string
          reminded_at?: string | null
          reminders?: number
          school_id?: string | null
          school_name?: string
          shift_id?: string | null
          sub_id?: string | null
          sub_name?: string
          told_sub_at?: string | null
          went_out?: string
          why?: string
          zone?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_pay_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_pay_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_pay_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      day_payments: {
        Row: {
          answered_at: string | null
          ask_at: string | null
          batch: string
          cents: number
          close_at: string
          how: string | null
          id: string
          marked_at: string
          paid_on: string
          pay_id: string
          said_cents: number
          status: string
          told_at: string | null
        }
        Insert: {
          answered_at?: string | null
          ask_at?: string | null
          batch: string
          cents: number
          close_at: string
          how?: string | null
          id?: string
          marked_at: string
          paid_on: string
          pay_id: string
          said_cents: number
          status?: string
          told_at?: string | null
        }
        Update: {
          answered_at?: string | null
          ask_at?: string | null
          batch?: string
          cents?: number
          close_at?: string
          how?: string | null
          id?: string
          marked_at?: string
          paid_on?: string
          pay_id?: string
          said_cents?: number
          status?: string
          told_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "day_payments_pay_id_fkey"
            columns: ["pay_id"]
            isOneToOne: false
            referencedRelation: "day_pay"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_changes: {
        Row: {
          back_at: string | null
          change_at: string
          changed_at: string | null
          id: string
          keep_session: string | null
          key_hash: string | null
          lost_id: string | null
          made_at: string
          new_email: string
          not_me_at: string | null
          old_email: string
          person: string
          settled_as: string | null
          settled_at: string | null
          settled_by: string | null
          taken_at: string | null
          tries: number
        }
        ComputedFields: never
        Insert: {
          back_at?: string | null
          change_at: string
          changed_at?: string | null
          id?: string
          keep_session?: string | null
          key_hash?: string | null
          lost_id?: string | null
          made_at: string
          new_email: string
          not_me_at?: string | null
          old_email: string
          person: string
          settled_as?: string | null
          settled_at?: string | null
          settled_by?: string | null
          taken_at?: string | null
          tries?: number
        }
        Update: {
          back_at?: string | null
          change_at?: string
          changed_at?: string | null
          id?: string
          keep_session?: string | null
          key_hash?: string | null
          lost_id?: string | null
          made_at?: string
          new_email?: string
          not_me_at?: string | null
          old_email?: string
          person?: string
          settled_as?: string | null
          settled_at?: string | null
          settled_by?: string | null
          taken_at?: string | null
          tries?: number
        }
        Relationships: [
          {
            foreignKeyName: "email_changes_lost_id_fkey"
            columns: ["lost_id"]
            isOneToOne: false
            referencedRelation: "lost_emails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_changes_person_fkey"
            columns: ["person"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_changes_settled_by_fkey"
            columns: ["settled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      known_invites: {
        Row: {
          check_company: string | null
          check_finished_on: string | null
          claimed_at: string | null
          created_at: string
          email: string
          emailed_at: string | null
          ended_at: string | null
          expires_at: string
          id: string
          knows: string
          match_id: string | null
          name: string
          reminded_at: string | null
          school_id: string
        }
        ComputedFields: never
        Insert: {
          check_company?: string | null
          check_finished_on?: string | null
          claimed_at?: string | null
          created_at?: string
          email: string
          emailed_at?: string | null
          ended_at?: string | null
          expires_at?: string
          id?: string
          knows: string
          match_id?: string | null
          name: string
          reminded_at?: string | null
          school_id: string
        }
        Update: {
          check_company?: string | null
          check_finished_on?: string | null
          claimed_at?: string | null
          created_at?: string
          email?: string
          emailed_at?: string | null
          ended_at?: string | null
          expires_at?: string
          id?: string
          knows?: string
          match_id?: string | null
          name?: string
          reminded_at?: string | null
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "known_invites_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "known_invites_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      lost_email_photos: {
        Row: {
          delete_after: string | null
          file_name: string | null
          id: string
          kind: string
          lost_id: string
          path: string | null
          size_bytes: number | null
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          delete_after?: string | null
          file_name?: string | null
          id?: string
          kind: string
          lost_id: string
          path?: string | null
          size_bytes?: number | null
          uploaded_at: string
        }
        Update: {
          delete_after?: string | null
          file_name?: string | null
          id?: string
          kind?: string
          lost_id?: string
          path?: string | null
          size_bytes?: number | null
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lost_email_photos_lost_id_fkey"
            columns: ["lost_id"]
            isOneToOne: false
            referencedRelation: "lost_emails"
            referencedColumns: ["id"]
          },
        ]
      }
      lost_emails: {
        Row: {
          announced_at: string | null
          answer: string | null
          asked_by: string | null
          checks: string[]
          decide_by: string | null
          decided_at: string | null
          decided_by: string | null
          how: string | null
          id: string
          made_at: string
          new_email: string
          old_email: string | null
          old_phone: string | null
          person: string | null
          proven_at: string | null
          secret_hash: string
          sent_at: string | null
          unreached_at: string | null
          warned_at: string | null
        }
        ComputedFields: never
        Insert: {
          announced_at?: string | null
          answer?: string | null
          asked_by?: string | null
          checks?: string[]
          decide_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          how?: string | null
          id: string
          made_at: string
          new_email: string
          old_email?: string | null
          old_phone?: string | null
          person?: string | null
          proven_at?: string | null
          secret_hash: string
          sent_at?: string | null
          unreached_at?: string | null
          warned_at?: string | null
        }
        Update: {
          announced_at?: string | null
          answer?: string | null
          asked_by?: string | null
          checks?: string[]
          decide_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          how?: string | null
          id?: string
          made_at?: string
          new_email?: string
          old_email?: string | null
          old_phone?: string | null
          person?: string | null
          proven_at?: string | null
          secret_hash?: string
          sent_at?: string | null
          unreached_at?: string | null
          warned_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lost_emails_asked_by_fkey"
            columns: ["asked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lost_emails_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lost_emails_person_fkey"
            columns: ["person"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      match_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          match_id: string
          place: number
          side: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id: string
          match_id: string
          place?: never
          side: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          match_id?: string
          place?: never
          side?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_messages_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_report_notes: {
        Row: {
          body: string
          created_at: string
          id: string
          report_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at: string
          id: string
          report_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          report_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_report_notes_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "match_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      match_reports: {
        Row: {
          answer: string | null
          checks: string[]
          created_at: string
          danger: boolean
          decide_warned_at: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          match_id: string
          note: string | null
          read_at: string | null
          read_warned_at: string | null
          reason: string
          shift_id: string | null
          side: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          checks?: string[]
          created_at?: string
          danger?: boolean
          decide_warned_at?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          match_id: string
          note?: string | null
          read_at?: string | null
          read_warned_at?: string | null
          reason: string
          shift_id?: string | null
          side: string
        }
        Update: {
          answer?: string | null
          checks?: string[]
          created_at?: string
          danger?: boolean
          decide_warned_at?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          match_id?: string
          note?: string | null
          read_at?: string | null
          read_warned_at?: string | null
          reason?: string
          shift_id?: string | null
          side?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_reports_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_reports_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_reports_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      match_times: {
        Row: {
          done_at: string | null
          kind: string
          link: string | null
          match_id: string
          offered: string[]
          picked: string | null
          refused_at: string | null
          skipped_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          done_at?: string | null
          kind: string
          link?: string | null
          match_id: string
          offered?: string[]
          picked?: string | null
          refused_at?: string | null
          skipped_at?: string | null
          updated_at?: string
        }
        Update: {
          done_at?: string | null
          kind?: string
          link?: string | null
          match_id?: string
          offered?: string[]
          picked?: string | null
          refused_at?: string | null
          skipped_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_times_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          answer_emailed_at: string | null
          answered_at: string | null
          asked: boolean
          benched_at: string | null
          check_company: string | null
          check_finished_on: string | null
          check_ordered_at: string | null
          check_saved_at: string | null
          days: string[]
          ended_at: string | null
          ended_by: string | null
          expires_at: string
          hire_list_at: string | null
          hire_papers_at: string | null
          hire_pay_at: string | null
          hourly_rate: number
          id: string
          invite_emailed_at: string | null
          invited_at: string
          known: boolean
          message: string
          paused_at: string | null
          places_open: boolean
          reasons: string[]
          school_id: string
          school_news: string | null
          school_news_at: string | null
          school_news_emailed_at: string | null
          school_note: string | null
          school_seen_at: string | null
          status: string
          sub_id: string
          sub_news: string | null
          sub_news_at: string | null
          sub_news_emailed_at: string | null
          sub_seen_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_emailed_at?: string | null
          answered_at?: string | null
          asked?: boolean
          benched_at?: string | null
          check_company?: string | null
          check_finished_on?: string | null
          check_ordered_at?: string | null
          check_saved_at?: string | null
          days: string[]
          ended_at?: string | null
          ended_by?: string | null
          expires_at?: string
          hire_list_at?: string | null
          hire_papers_at?: string | null
          hire_pay_at?: string | null
          hourly_rate: number
          id?: string
          invite_emailed_at?: string | null
          invited_at?: string
          known?: boolean
          message: string
          paused_at?: string | null
          places_open?: boolean
          reasons: string[]
          school_id: string
          school_news?: string | null
          school_news_at?: string | null
          school_news_emailed_at?: string | null
          school_note?: string | null
          school_seen_at?: string | null
          status?: string
          sub_id: string
          sub_news?: string | null
          sub_news_at?: string | null
          sub_news_emailed_at?: string | null
          sub_seen_at?: string | null
          updated_at?: string
        }
        Update: {
          answer_emailed_at?: string | null
          answered_at?: string | null
          asked?: boolean
          benched_at?: string | null
          check_company?: string | null
          check_finished_on?: string | null
          check_ordered_at?: string | null
          check_saved_at?: string | null
          days?: string[]
          ended_at?: string | null
          ended_by?: string | null
          expires_at?: string
          hire_list_at?: string | null
          hire_papers_at?: string | null
          hire_pay_at?: string | null
          hourly_rate?: number
          id?: string
          invite_emailed_at?: string | null
          invited_at?: string
          known?: boolean
          message?: string
          paused_at?: string | null
          places_open?: boolean
          reasons?: string[]
          school_id?: string
          school_news?: string | null
          school_news_at?: string | null
          school_news_emailed_at?: string | null
          school_note?: string | null
          school_seen_at?: string | null
          status?: string
          sub_id?: string
          sub_news?: string | null
          sub_news_at?: string | null
          sub_news_emailed_at?: string | null
          sub_seen_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "matches_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      pause_days: {
        Row: {
          at: string
          how: string
          pause_id: string
          shift_id: string
        }
        ComputedFields: never
        Insert: {
          at: string
          how: string
          pause_id: string
          shift_id: string
        }
        Update: {
          at?: string
          how?: string
          pause_id?: string
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pause_days_pause_id_fkey"
            columns: ["pause_id"]
            isOneToOne: false
            referencedRelation: "team_pauses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pause_days_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      pay_problems: {
        Row: {
          ended_at: string | null
          ended_by: string | null
          got_cents: number | null
          id: string
          kind: string
          made_at: string
          pay_id: string
          payment_id: string | null
          real_in: string | null
          real_out: string | null
          school_answer: string | null
          school_at: string | null
          school_words: string | null
          settled: string | null
          settled_by: string | null
          words: string | null
        }
        Insert: {
          ended_at?: string | null
          ended_by?: string | null
          got_cents?: number | null
          id?: string
          kind: string
          made_at: string
          pay_id: string
          payment_id?: string | null
          real_in?: string | null
          real_out?: string | null
          school_answer?: string | null
          school_at?: string | null
          school_words?: string | null
          settled?: string | null
          settled_by?: string | null
          words?: string | null
        }
        Update: {
          ended_at?: string | null
          ended_by?: string | null
          got_cents?: number | null
          id?: string
          kind?: string
          made_at?: string
          pay_id?: string
          payment_id?: string | null
          real_in?: string | null
          real_out?: string | null
          school_answer?: string | null
          school_at?: string | null
          school_words?: string | null
          settled?: string | null
          settled_by?: string | null
          words?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pay_problems_pay_id_fkey"
            columns: ["pay_id"]
            isOneToOne: false
            referencedRelation: "day_pay"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pay_problems_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "day_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          role: string | null
          terms_accepted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          role?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          role?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      saved_subs: {
        Row: {
          created_at: string
          school_id: string
          sub_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          school_id: string
          sub_id: string
        }
        Update: {
          created_at?: string
          school_id?: string
          sub_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_subs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_subs_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      school_closures: {
        Row: {
          day: string
          id: string
          made_at: string
          made_by: string | null
          school_id: string
          undone_at: string | null
          undone_by: string | null
        }
        ComputedFields: never
        Insert: {
          day: string
          id?: string
          made_at: string
          made_by?: string | null
          school_id: string
          undone_at?: string | null
          undone_by?: string | null
        }
        Update: {
          day?: string
          id?: string
          made_at?: string
          made_by?: string | null
          school_id?: string
          undone_at?: string | null
          undone_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_closures_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_cancels: {
        Row: {
          day: string
          id: string
          made_at: string
          made_by: string | null
          pay: string | null
          reason: string | null
          school_id: string
          shift_id: string
          short: boolean
          sub_id: string | null
        }
        ComputedFields: never
        Insert: {
          day: string
          id?: string
          made_at: string
          made_by?: string | null
          pay?: string | null
          reason?: string | null
          school_id: string
          shift_id: string
          short: boolean
          sub_id?: string | null
        }
        Update: {
          day?: string
          id?: string
          made_at?: string
          made_by?: string | null
          pay?: string | null
          reason?: string | null
          school_id?: string
          shift_id?: string
          short?: boolean
          sub_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_cancels_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_cancels_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_cancels_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      school_documents: {
        Row: {
          content_type: string | null
          delete_after: string | null
          file_name: string | null
          id: string
          kind: string
          path: string | null
          school_id: string
          size_bytes: number | null
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          delete_after?: string | null
          file_name?: string | null
          id?: string
          kind: string
          path?: string | null
          school_id: string
          size_bytes?: number | null
          uploaded_at?: string
        }
        Update: {
          content_type?: string | null
          delete_after?: string | null
          file_name?: string | null
          id?: string
          kind?: string
          path?: string | null
          school_id?: string
          size_bytes?: number | null
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_documents_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_helpers: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          name: string
          school_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_helpers_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_openings: {
        Row: {
          days: string[]
          on_at: string | null
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          days: string[]
          on_at?: string | null
          school_id: string
          updated_at?: string
        }
        Update: {
          days?: string[]
          on_at?: string | null
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_openings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_reviews: {
        Row: {
          checks: string[]
          created_at: string
          decision: string
          emailed_at: string | null
          id: string
          message: string | null
          private_note: string | null
          reasons: string[]
          reviewer_id: string | null
          school_id: string
        }
        ComputedFields: never
        Insert: {
          checks?: string[]
          created_at?: string
          decision: string
          emailed_at?: string | null
          id?: string
          message?: string | null
          private_note?: string | null
          reasons?: string[]
          reviewer_id?: string | null
          school_id: string
        }
        Update: {
          checks?: string[]
          created_at?: string
          decision?: string
          emailed_at?: string | null
          id?: string
          message?: string | null
          private_note?: string | null
          reasons?: string[]
          reviewer_id?: string | null
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_reviews_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          accreditation: string | null
          age_max: number | null
          age_min: number | null
          city: string | null
          created_at: string
          hiring_terms_accepted_at: string | null
          id: string
          id_by_video: boolean
          id_has_back: boolean
          id_photo_consent_at: string | null
          kid_count: string | null
          name: string | null
          owner_id: string
          owner_role: string | null
          proof_by_video: boolean
          proof_type: string | null
          reviewed_at: string | null
          state: string | null
          status: string
          status_note: string | null
          street: string | null
          street2: string | null
          submitted_at: string | null
          teaching_styles: string[]
          updated_at: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          accreditation?: string | null
          age_max?: number | null
          age_min?: number | null
          city?: string | null
          created_at?: string
          hiring_terms_accepted_at?: string | null
          id?: string
          id_by_video?: boolean
          id_has_back?: boolean
          id_photo_consent_at?: string | null
          kid_count?: string | null
          name?: string | null
          owner_id?: string
          owner_role?: string | null
          proof_by_video?: boolean
          proof_type?: string | null
          reviewed_at?: string | null
          state?: string | null
          status?: string
          status_note?: string | null
          street?: string | null
          street2?: string | null
          submitted_at?: string | null
          teaching_styles?: string[]
          updated_at?: string
          zip?: string | null
        }
        Update: {
          accreditation?: string | null
          age_max?: number | null
          age_min?: number | null
          city?: string | null
          created_at?: string
          hiring_terms_accepted_at?: string | null
          id?: string
          id_by_video?: boolean
          id_has_back?: boolean
          id_photo_consent_at?: string | null
          kid_count?: string | null
          name?: string | null
          owner_id?: string
          owner_role?: string | null
          proof_by_video?: boolean
          proof_type?: string | null
          reviewed_at?: string | null
          state?: string | null
          status?: string
          status_note?: string | null
          street?: string | null
          street2?: string | null
          submitted_at?: string | null
          teaching_styles?: string[]
          updated_at?: string
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schools_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_leaves: {
        Row: {
          back_at: string | null
          how: string
          leave_by: string | null
          said_at: string
          school_id: string
          shift_id: string
          sub_id: string
          taken_at: string | null
          taken_by: string | null
          told_again_at: string | null
        }
        ComputedFields: never
        Insert: {
          back_at?: string | null
          how: string
          leave_by?: string | null
          said_at: string
          school_id: string
          shift_id: string
          sub_id: string
          taken_at?: string | null
          taken_by?: string | null
          told_again_at?: string | null
        }
        Update: {
          back_at?: string | null
          how?: string
          leave_by?: string | null
          said_at?: string
          school_id?: string
          shift_id?: string
          sub_id?: string
          taken_at?: string | null
          taken_by?: string | null
          told_again_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_leaves_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_leaves_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: true
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_leaves_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_marks: {
        Row: {
          answer: string | null
          answered_at: string | null
          counted: boolean | null
          counted_at: string | null
          day: string
          ends_at: string
          id: string
          kind: string
          made_at: string
          reason: string | null
          school_id: string
          settled: string | null
          settled_at: string | null
          settled_by: string | null
          shift_id: string
          short: boolean
          starts_at: string
          sub_id: string
          words: string | null
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          counted?: boolean | null
          counted_at?: string | null
          day: string
          ends_at: string
          id?: string
          kind: string
          made_at: string
          reason?: string | null
          school_id: string
          settled?: string | null
          settled_at?: string | null
          settled_by?: string | null
          shift_id: string
          short: boolean
          starts_at: string
          sub_id: string
          words?: string | null
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          counted?: boolean | null
          counted_at?: string | null
          day?: string
          ends_at?: string
          id?: string
          kind?: string
          made_at?: string
          reason?: string | null
          school_id?: string
          settled?: string | null
          settled_at?: string | null
          settled_by?: string | null
          shift_id?: string
          short?: boolean
          starts_at?: string
          sub_id?: string
          words?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_marks_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_marks_settled_by_fkey"
            columns: ["settled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_marks_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_marks_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_reviews: {
        Row: {
          again: boolean
          answers: Json | null
          created_at: string
          school_id: string
          shift_id: string
          side: string
          stars: number | null
          sub_id: string
          tags: string[]
        }
        ComputedFields: never
        Insert: {
          again: boolean
          answers?: Json | null
          created_at?: string
          school_id: string
          shift_id: string
          side: string
          stars?: number | null
          sub_id: string
          tags?: string[]
        }
        Update: {
          again?: boolean
          answers?: Json | null
          created_at?: string
          school_id?: string
          shift_id?: string
          side?: string
          stars?: number | null
          sub_id?: string
          tags?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "shift_reviews_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_reviews_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_reviews_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_times: {
        Row: {
          agreed_at: string | null
          agreed_by: string | null
          final_in: string | null
          final_out: string | null
          fixed: boolean
          in_at: string | null
          in_by: string | null
          note: string | null
          on_way: string | null
          on_way_at: string | null
          out_at: string | null
          said_at: string | null
          said_in: string | null
          said_out: string | null
          said_words: string | null
          school_id: string
          shift_id: string
          state: string
          sub_id: string
          sub_said_at: string | null
          sub_words: string | null
          sure_at: string | null
          told_eve_at: string | null
          told_late_at: string | null
          told_out_at: string | null
          told_review_at: string | null
          told_school_at: string | null
          told_way_at: string | null
          went: string | null
        }
        ComputedFields: never
        Insert: {
          agreed_at?: string | null
          agreed_by?: string | null
          final_in?: string | null
          final_out?: string | null
          fixed?: boolean
          in_at?: string | null
          in_by?: string | null
          note?: string | null
          on_way?: string | null
          on_way_at?: string | null
          out_at?: string | null
          said_at?: string | null
          said_in?: string | null
          said_out?: string | null
          said_words?: string | null
          school_id: string
          shift_id: string
          state?: string
          sub_id: string
          sub_said_at?: string | null
          sub_words?: string | null
          sure_at?: string | null
          told_eve_at?: string | null
          told_late_at?: string | null
          told_out_at?: string | null
          told_review_at?: string | null
          told_school_at?: string | null
          told_way_at?: string | null
          went?: string | null
        }
        Update: {
          agreed_at?: string | null
          agreed_by?: string | null
          final_in?: string | null
          final_out?: string | null
          fixed?: boolean
          in_at?: string | null
          in_by?: string | null
          note?: string | null
          on_way?: string | null
          on_way_at?: string | null
          out_at?: string | null
          said_at?: string | null
          said_in?: string | null
          said_out?: string | null
          said_words?: string | null
          school_id?: string
          shift_id?: string
          state?: string
          sub_id?: string
          sub_said_at?: string | null
          sub_words?: string | null
          sure_at?: string | null
          told_eve_at?: string | null
          told_late_at?: string | null
          told_out_at?: string | null
          told_review_at?: string | null
          told_school_at?: string | null
          told_way_at?: string | null
          went?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_times_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_times_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: true
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_times_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      shifts: {
        Row: {
          booked_at: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          check_lost_at: string | null
          check_sub: string | null
          check_told_at: string | null
          cover_id: string
          created_at: string
          day: string
          ends_at: string
          hourly_rate: number | null
          id: string
          left_at: string | null
          match_id: string | null
          nobody_again_at: string | null
          nobody_at: string | null
          nobody_seen_at: string | null
          plan_b: string | null
          rest_of: string | null
          school_id: string
          starts_at: string
          status: string
          sub_id: string | null
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          booked_at?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          check_lost_at?: string | null
          check_sub?: string | null
          check_told_at?: string | null
          cover_id: string
          created_at?: string
          day: string
          ends_at: string
          hourly_rate?: number | null
          id?: string
          left_at?: string | null
          match_id?: string | null
          nobody_again_at?: string | null
          nobody_at?: string | null
          nobody_seen_at?: string | null
          plan_b?: string | null
          rest_of?: string | null
          school_id: string
          starts_at: string
          status?: string
          sub_id?: string | null
          teacher_id: string
        }
        Update: {
          booked_at?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          check_lost_at?: string | null
          check_sub?: string | null
          check_told_at?: string | null
          cover_id?: string
          created_at?: string
          day?: string
          ends_at?: string
          hourly_rate?: number | null
          id?: string
          left_at?: string | null
          match_id?: string | null
          nobody_again_at?: string | null
          nobody_at?: string | null
          nobody_seen_at?: string | null
          plan_b?: string | null
          rest_of?: string | null
          school_id?: string
          starts_at?: string
          status?: string
          sub_id?: string | null
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shifts_check_sub_fkey"
            columns: ["check_sub"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_cover_id_fkey"
            columns: ["cover_id"]
            isOneToOne: false
            referencedRelation: "covers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_rest_of_fkey"
            columns: ["rest_of"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_credentials: {
        Row: {
          content_type: string | null
          created_at: string
          delete_after: string | null
          file_name: string | null
          good_until: string | null
          id: string
          kind: string
          number: string | null
          path: string | null
          reviewed_at: string | null
          size_bytes: number | null
          status: string
          status_note: string | null
          sub_id: string
          title: string | null
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string
          delete_after?: string | null
          file_name?: string | null
          good_until?: string | null
          id?: string
          kind: string
          number?: string | null
          path?: string | null
          reviewed_at?: string | null
          size_bytes?: number | null
          status?: string
          status_note?: string | null
          sub_id: string
          title?: string | null
          uploaded_at?: string
        }
        Update: {
          content_type?: string | null
          created_at?: string
          delete_after?: string | null
          file_name?: string | null
          good_until?: string | null
          id?: string
          kind?: string
          number?: string | null
          path?: string | null
          reviewed_at?: string | null
          size_bytes?: number | null
          status?: string
          status_note?: string | null
          sub_id?: string
          title?: string | null
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_credentials_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_days: {
        Row: {
          day: string
          free: boolean
          sub_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          free: boolean
          sub_id: string
        }
        Update: {
          day?: string
          free?: boolean
          sub_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_days_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_documents: {
        Row: {
          content_type: string | null
          delete_after: string | null
          file_name: string | null
          id: string
          kind: string
          path: string | null
          size_bytes: number | null
          sub_id: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          delete_after?: string | null
          file_name?: string | null
          id?: string
          kind: string
          path?: string | null
          size_bytes?: number | null
          sub_id: string
          uploaded_at?: string
        }
        Update: {
          content_type?: string | null
          delete_after?: string | null
          file_name?: string | null
          id?: string
          kind?: string
          path?: string | null
          size_bytes?: number | null
          sub_id?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_documents_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_places: {
        Row: {
          age_groups: string[]
          created_at: string
          id: string
          kind: string
          place_name: string
          sub_id: string
          title: string
          updated_at: string
          years: string
        }
        ComputedFields: never
        Insert: {
          age_groups: string[]
          created_at?: string
          id?: string
          kind: string
          place_name: string
          sub_id: string
          title: string
          updated_at?: string
          years: string
        }
        Update: {
          age_groups?: string[]
          created_at?: string
          id?: string
          kind?: string
          place_name?: string
          sub_id?: string
          title?: string
          updated_at?: string
          years?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_places_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_reference_notes: {
        Row: {
          note: string | null
          outcome: string
          recorded_at: string
          recorded_by: string | null
          reference_id: string
        }
        ComputedFields: never
        Insert: {
          note?: string | null
          outcome: string
          recorded_at?: string
          recorded_by?: string | null
          reference_id: string
        }
        Update: {
          note?: string | null
          outcome?: string
          recorded_at?: string
          recorded_by?: string | null
          reference_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_reference_notes_reference_id_fkey"
            columns: ["reference_id"]
            isOneToOne: true
            referencedRelation: "sub_references"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_references: {
        Row: {
          created_at: string
          email: string
          heard_at: string | null
          id: string
          name: string
          position: number
          relationship: string
          sub_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          heard_at?: string | null
          id?: string
          name: string
          position: number
          relationship: string
          sub_id: string
        }
        Update: {
          created_at?: string
          email?: string
          heard_at?: string | null
          id?: string
          name?: string
          position?: number
          relationship?: string
          sub_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_references_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_reviews: {
        Row: {
          checks: string[]
          created_at: string
          decision: string
          emailed_at: string | null
          id: string
          message: string | null
          private_note: string | null
          reasons: string[]
          reviewer_id: string | null
          sub_id: string
        }
        ComputedFields: never
        Insert: {
          checks?: string[]
          created_at?: string
          decision: string
          emailed_at?: string | null
          id?: string
          message?: string | null
          private_note?: string | null
          reasons?: string[]
          reviewer_id?: string | null
          sub_id: string
        }
        Update: {
          checks?: string[]
          created_at?: string
          decision?: string
          emailed_at?: string | null
          id?: string
          message?: string | null
          private_note?: string | null
          reasons?: string[]
          reviewer_id?: string | null
          sub_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_reviews_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_vouch_answers: {
        Row: {
          calm: string | null
          created_at: string
          good_with_kids: string | null
          handled_at: string | null
          id: string
          note: string | null
          on_time: string | null
          outcome: string
          person_email: string | null
          person_name: string
          phone: string | null
          place_name: string
          prepared: string | null
          sub_id: string
          title: string
          trusted: string | null
          vouch_id: string | null
        }
        ComputedFields: never
        Insert: {
          calm?: string | null
          created_at?: string
          good_with_kids?: string | null
          handled_at?: string | null
          id?: string
          note?: string | null
          on_time?: string | null
          outcome: string
          person_email?: string | null
          person_name: string
          phone?: string | null
          place_name: string
          prepared?: string | null
          sub_id: string
          title: string
          trusted?: string | null
          vouch_id?: string | null
        }
        Update: {
          calm?: string | null
          created_at?: string
          good_with_kids?: string | null
          handled_at?: string | null
          id?: string
          note?: string | null
          on_time?: string | null
          outcome?: string
          person_email?: string | null
          person_name?: string
          phone?: string | null
          place_name?: string
          prepared?: string | null
          sub_id?: string
          title?: string
          trusted?: string | null
          vouch_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sub_vouch_answers_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sub_vouch_answers_vouch_id_fkey"
            columns: ["vouch_id"]
            isOneToOne: false
            referencedRelation: "sub_vouches"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_vouches: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          place_id: string
          reminded_at: string | null
          sent_at: string | null
          vouched_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          place_id: string
          reminded_at?: string | null
          sent_at?: string | null
          vouched_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          place_id?: string
          reminded_at?: string | null
          sent_at?: string | null
          vouched_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sub_vouches_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: true
            referencedRelation: "sub_places"
            referencedColumns: ["id"]
          },
        ]
      }
      subs: {
        Row: {
          adult_confirmed_at: string | null
          age_groups: string[]
          created_at: string
          early_alerts: boolean | null
          experience: string[]
          free_afternoons: string[]
          free_mornings: string[]
          great_at: string[]
          hello: string | null
          hourly_rate: number | null
          id: string
          id_by_video: boolean
          id_has_back: boolean
          id_photo_consent_at: string | null
          miles: number | null
          paused_at: string | null
          reviewed_at: string | null
          state: string | null
          status: string
          status_note: string | null
          submitted_at: string | null
          terms_accepted_at: string | null
          training: string[]
          updated_at: string
          user_id: string
          week_confirmed_at: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          adult_confirmed_at?: string | null
          age_groups?: string[]
          created_at?: string
          early_alerts?: boolean | null
          experience?: string[]
          free_afternoons?: string[]
          free_mornings?: string[]
          great_at?: string[]
          hello?: string | null
          hourly_rate?: number | null
          id?: string
          id_by_video?: boolean
          id_has_back?: boolean
          id_photo_consent_at?: string | null
          miles?: number | null
          paused_at?: string | null
          reviewed_at?: string | null
          state?: string | null
          status?: string
          status_note?: string | null
          submitted_at?: string | null
          terms_accepted_at?: string | null
          training?: string[]
          updated_at?: string
          user_id?: string
          week_confirmed_at?: string
          zip?: string | null
        }
        Update: {
          adult_confirmed_at?: string | null
          age_groups?: string[]
          created_at?: string
          early_alerts?: boolean | null
          experience?: string[]
          free_afternoons?: string[]
          free_mornings?: string[]
          great_at?: string[]
          hello?: string | null
          hourly_rate?: number | null
          id?: string
          id_by_video?: boolean
          id_has_back?: boolean
          id_photo_consent_at?: string | null
          miles?: number | null
          paused_at?: string | null
          reviewed_at?: string | null
          state?: string | null
          status?: string
          status_note?: string | null
          submitted_at?: string | null
          terms_accepted_at?: string | null
          training?: string[]
          updated_at?: string
          user_id?: string
          week_confirmed_at?: string
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_kids: {
        Row: {
          allergies: string | null
          pickup: string | null
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergies?: string | null
          pickup?: string | null
          teacher_id: string
          updated_at?: string
        }
        Update: {
          allergies?: string | null
          pickup?: string | null
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_kids_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: true
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_plans: {
        Row: {
          arrive: string | null
          emergency: string | null
          places: string | null
          steps: NonNullable<Json>
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arrive?: string | null
          emergency?: string | null
          places?: string | null
          steps?: NonNullable<Json>
          teacher_id: string
          updated_at?: string
        }
        Update: {
          arrive?: string | null
          emergency?: string | null
          places?: string | null
          steps?: NonNullable<Json>
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_plans_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: true
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          created_at: string
          ends: string
          hidden_at: string | null
          id: string
          name: string
          room: string | null
          school_id: string
          starts: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends: string
          hidden_at?: string | null
          id?: string
          name: string
          room?: string | null
          school_id: string
          starts: string
        }
        Update: {
          created_at?: string
          ends?: string
          hidden_at?: string | null
          id?: string
          name?: string
          room?: string | null
          school_id?: string
          starts?: string
        }
        Relationships: [
          {
            foreignKeyName: "teachers_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      team_pauses: {
        Row: {
          answer: string | null
          asked_at: string | null
          call_at: string | null
          decide_by: string
          ended_as: string | null
          ended_at: string | null
          ended_by: string | null
          id: string
          made_at: string
          made_by: string | null
          person: string
          question: string | null
          report_id: string | null
          said_at: string | null
          school_id: string | null
          sub_id: string | null
          warned_at: string | null
          words: string | null
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          asked_at?: string | null
          call_at?: string | null
          decide_by: string
          ended_as?: string | null
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          made_at: string
          made_by?: string | null
          person: string
          question?: string | null
          report_id?: string | null
          said_at?: string | null
          school_id?: string | null
          sub_id?: string | null
          warned_at?: string | null
          words?: string | null
        }
        Update: {
          answer?: string | null
          asked_at?: string | null
          call_at?: string | null
          decide_by?: string
          ended_as?: string | null
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          made_at?: string
          made_by?: string | null
          person?: string
          question?: string | null
          report_id?: string | null
          said_at?: string | null
          school_id?: string | null
          sub_id?: string | null
          warned_at?: string | null
          words?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_pauses_ended_by_fkey"
            columns: ["ended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pauses_made_by_fkey"
            columns: ["made_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pauses_person_fkey"
            columns: ["person"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pauses_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "match_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pauses_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_pauses_sub_id_fkey"
            columns: ["sub_id"]
            isOneToOne: false
            referencedRelation: "subs"
            referencedColumns: ["id"]
          },
        ]
      }
      team_asks: {
        Row: {
          handled_at: string | null
          handled_by: string | null
          id: string
          kind: string
          made_at: string
          person: string
          words: string | null
        }
        ComputedFields: never
        Insert: {
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind: string
          made_at: string
          person: string
          words?: string | null
        }
        Update: {
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind?: string
          made_at?: string
          person?: string
          words?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_asks_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_asks_person_fkey"
            columns: ["person"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_short_pay: {
        Args: {
          pay: string
          shift: string
        }
        Returns: undefined
      }
      add_to_report: {
        Args: {
          id: string
          report: string
          words: string
        }
        Returns: undefined
      }
      alerts_sent: {
        Args: { ids: string[]; tickets?: Json }
        Returns: undefined
      }
      answer_ask: { Args: { ask: string; yes: boolean }; Returns: string }
      answer_hours: {
        Args: { agree: boolean; shift: string; words?: string }
        Returns: undefined
      }
      answer_invite: {
        Args: { match: string; yes: boolean }
        Returns: undefined
      }
      answer_mark: {
        Args: { answer: string; mark: string; words?: string }
        Returns: undefined
      }
      answer_paid: { Args: { batch: string; got: boolean }; Returns: undefined }
      answer_pay_problem: {
        Args: { answer: string; problem: string; words?: string }
        Returns: undefined
      }
      answer_request: {
        Args: { request: string; yes: boolean }
        Returns: string
      }
      answer_vouch: {
        Args: {
          answers?: Json
          concern?: boolean
          knows?: boolean
          note?: string
          phone?: string
          token: string
        }
        Returns: string
      }
      ask_again: { Args: { offer?: number; shift: string }; Returns: undefined }
      ask_about_review: {
        Args: { shift: string; words?: string; wrong: string[] }
        Returns: undefined
      }
      ask_bench: {
        Args: {
          days: string[]
          part: string
          request: string
          teachers: string[]
        }
        Returns: undefined
      }
      ask_for_call: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ask_rest: {
        Args: {
          shift: string
        }
        Returns: string
      }
      ask_school: {
        Args: { school: string; seen_rate: number }
        Returns: string
      }
      ask_team: {
        Args: {
          kind: string
          words?: string
        }
        Returns: undefined
      }
      back_out: { Args: { reason?: string; shift: string }; Returns: undefined }
      can_get_back: { Args: Record<PropertyKey, never>; Returns: boolean }
      cancel_day: {
        Args: {
          pay?: string
          reason?: string
          shift: string
        }
        Returns: undefined
      }
      clock_in: { Args: { at: string; shift: string }; Returns: undefined }
      clock_out: {
        Args: {
          came_in?: string
          note?: string
          shift: string
          went?: string
          went_out: string
        }
        Returns: undefined
      }
      close_days: {
        Args: {
          days: string[]
          pay?: string
        }
        Returns: Json
      }
      confirm_week: { Args: Record<PropertyKey, never>; Returns: undefined }
      count_mark: {
        Args: { counts: boolean; mark: string }
        Returns: undefined
      }
      day_plan: { Args: { shift: string }; Returns: Json }
      decide_lost_email: {
        Args: {
          answer: string
          checks?: string[]
          how?: string
          request: string
          seen: string
        }
        Returns: string
      }
      decide_review_ask: {
        Args: { answer: string; ask: string; facts?: string[]; why?: string }
        Returns: undefined
      }
      decide_report: {
        Args: {
          checks?: string[]
          decision: string
          report: string
          to_other?: string
          to_sender?: string
        }
        Returns: string
      }
      documents_to_purge: {
        Args: Record<PropertyKey, never>
        Returns: { "bucket": string,"document_id": string,"forget": boolean,"path": string }[]
      }
      drop_devices: { Args: { gone: string[] }; Returns: undefined }
      email_note_sent: { Args: { note: string }; Returns: undefined }
      email_was_changed: { Args: { change: string }; Returns: undefined }
      end_match: { Args: { match: string }; Returns: undefined }
      end_pause: {
        Args: {
          pause: string
          words?: string
        }
        Returns: undefined
      }
      find_accounts: { Args: { words: string }; Returns: Json }
      find_schools: { Args: Record<PropertyKey, never>; Returns: Json }
      finish_swap: {
        Args: { code: string; keep: string; person: string }
        Returns: Json
      }
      finish_time: {
        Args: { kind: string; match: string; skipped?: boolean }
        Returns: undefined
      }
      forget_device: { Args: { token: string }; Returns: undefined }
      got_paid_anyway: { Args: { pay: string }; Returns: undefined }
      join_bench: { Args: { match: string }; Returns: undefined }
      leave_early: {
        Args: {
          at?: string
          how: string
          shift: string
        }
        Returns: undefined
      }
      list_activity: {
        Args: {
          about?: string
          page?: number
          search?: string
          show?: string
          side?: string
        }
        Returns: Json
      }
      known_invite_sent: { Args: { invite: string }; Returns: undefined }
      look_lost_email: {
        Args: { request: string; secret: string }
        Returns: Json
      }
      lost_email_photo: {
        Args: { kind: string; request: string; secret: string }
        Returns: string
      }
      mark_paid: {
        Args: {
          batch: string
          days: string[]
          how: string
          paid_on: string
          total: number
        }
        Returns: undefined
      }
      match_emailed: {
        Args: { kind: string; match: string }
        Returns: undefined
      }
      my_asks: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_days: { Args: Record<PropertyKey, never>; Returns: Json }
      my_inviters: { Args: Record<PropertyKey, never>; Returns: Json }
      my_known_invites: { Args: Record<PropertyKey, never>; Returns: Json }
      my_matches: { Args: Record<PropertyKey, never>; Returns: Json }
      my_opening: { Args: Record<PropertyKey, never>; Returns: Json }
      my_pause: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_pay: { Args: { year?: number }; Returns: Json }
      my_reports: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_requests: { Args: Record<PropertyKey, never>; Returns: Json }
      my_saved_subs: { Args: Record<PropertyKey, never>; Returns: Json }
      my_teachers: { Args: Record<PropertyKey, never>; Returns: Json }
      not_me: { Args: { key: string }; Returns: string }
      not_me_page: { Args: { key: string }; Returns: Json }
      offer_times: {
        Args: { kind: string; link?: string; match: string; times: string[] }
        Returns: undefined
      }
      open_days: {
        Args: {
          days: string[]
        }
        Returns: undefined
      }
      open_dispute: { Args: { dispute: string }; Returns: Json }
      open_lost_email: { Args: { request: string }; Returns: Json }
      open_not_me: { Args: { change: string }; Returns: Json }
      open_pay_problem: { Args: { problem: string }; Returns: Json }
      open_report: { Args: { report: string }; Returns: Json }
      open_requests: { Args: { sub: string }; Returns: number }
      open_review_ask: { Args: { ask: string }; Returns: Json }
      order_check: { Args: { match: string }; Returns: undefined }
      pause_me: { Args: { paused: boolean }; Returns: undefined }
      pause_sub: {
        Args: { match: string; paused: boolean }
        Returns: undefined
      }
      pay_is_fixed: { Args: { problem: string }; Returns: undefined }
      pick_account: {
        Args: { person: string; request: string }
        Returns: undefined
      }
      pick_time: {
        Args: { kind: string; match: string; picked: string }
        Returns: undefined
      }
      prepare_account_deletion: {
        Args: {
          person: string
        }
        Returns: { "bucket": string,"path": string }[]
      }
      prepare_known_invite: {
        Args: {
          address?: string
          company?: string
          finished_on?: string
          invite?: string
          knows?: string
          person: string
          who?: string
        }
        Returns: { "city": string,"invite_id": string,"person_name": string,"remind": boolean,"school_name": string,"to_email": string,"to_name": string }[]
      }
      prepare_match_email: {
        Args: {
          kind: string
          match: string
          person: string
        }
        Returns: { "city": string,"days": string[],"hourly_rate": number,"news": string,"said_yes": boolean,"school_name": string,"sub_name": string,"to_email": string,"to_name": string,"to_school": boolean }[]
      }
      prepare_request_email: {
        Args: {
          kind: string
          person: string
          request: string
        }
        Returns: { "city": string,"days": string[],"hourly_rate": number,"school_name": string,"sub_name": string,"to_email": string,"to_name": string }[]
      }
      prepare_vouch: {
        Args: {
          person: string
          place: string
          remind?: boolean
          token_hash: string
          vouch_email?: string
          vouch_name?: string
        }
        Returns: { "place_name": string,"sub_name": string,"title": string,"to_email": string,"to_name": string,"vouch_id": string }[]
      }
      prove_lost_email: {
        Args: { code: string; request: string; secret: string }
        Returns: Json
      }
      prove_swap: { Args: { code: string; person: string }; Returns: string }
      rate_school: {
        Args: { again: boolean; answers: Json; shift: string }
        Returns: undefined
      }
      rate_sub: {
        Args: { again: boolean; shift: string; stars: number; tags?: string[] }
        Returns: undefined
      }
      read_messages: { Args: { before?: number; match: string }; Returns: Json }
      read_report: {
        Args: {
          report: string
        }
        Returns: undefined
      }
      record_reference: {
        Args: {
          note?: string
          outcome?: string
          reference: string
          seen_email: string
        }
        Returns: undefined
      }
      refuse_inviter: { Args: { invite: string }; Returns: undefined }
      refuse_times: {
        Args: { kind: string; match: string }
        Returns: undefined
      }
      remove_teacher: { Args: { teacher: string }; Returns: undefined }
      report_error: {
        Args: {
          app_version?: string
          code?: string
          message: string
          place: string
          platform?: string
          source: string
          test_build?: boolean
          typed_email?: string
        }
        Returns: undefined
      }
      report_match: {
        Args: {
          and_end?: boolean
          match: string
          note?: string
          reason: string
        }
        Returns: undefined
      }
      request_emailed: {
        Args: { kind: string; request: string }
        Returns: undefined
      }
      review_credential: {
        Args: { credential: string; decision: string; note?: string }
        Returns: undefined
      }
      review_school: {
        Args: {
          checks?: string[]
          decision: string
          message?: string
          private_note?: string
          reasons?: string[]
          school: string
          seen_submitted_at: string
        }
        Returns: string
      }
      review_sub: {
        Args: {
          checks?: string[]
          decision: string
          message?: string
          private_note?: string
          reasons?: string[]
          seen_submitted_at: string
          sub: string
        }
        Returns: string
      }
      safety_of: {
        Args: {
          about: string
        }
        Returns: Json
      }
      save_check: {
        Args: { company: string; finished_on: string; match: string }
        Returns: undefined
      }
      save_device: {
        Args: { platform: string; token: string }
        Returns: undefined
      }
      save_note: { Args: { match: string; note: string }; Returns: undefined }
      save_plan: {
        Args: {
          allergies: string
          arrive: string
          emergency: string
          pickup: string
          places: string
          steps: Json
          teacher: string
        }
        Returns: undefined
      }
      save_school_details: {
        Args: {
          age_max: number
          age_min: number
          kid_count: string
          teaching_styles: string[]
        }
        Returns: undefined
      }
      save_sub: { Args: { saved: boolean; sub: string }; Returns: undefined }
      save_teacher: {
        Args: {
          ends: string
          id: string
          name: string
          room: string
          starts: string
        }
        Returns: undefined
      }
      save_warning_key: {
        Args: { change: string; key: string }
        Returns: undefined
      }
      say_on_way: { Args: { how: string; shift: string }; Returns: undefined }
      say_sure: { Args: { shift: string }; Returns: undefined }
      school_bench: { Args: { school: string }; Returns: Json }
      school_owner_email: { Args: { school: string }; Returns: string }
      school_record: { Args: { school: string }; Returns: Json }
      search_subs: {
        Args: {
          age_from?: number
          age_to?: number
          days?: string[]
          must?: string[]
          skip?: number
          take?: number
          top_rate?: number
          within?: number
        }
        Returns: Json
      }
      see_day: { Args: { shift: string }; Returns: undefined }
      see_match: { Args: { match: string }; Returns: undefined }
      see_review: { Args: { shift: string }; Returns: undefined }
      see_sub: { Args: { sub: string }; Returns: Json }
      send_invite: {
        Args: {
          days: string[]
          message: string
          reasons: string[]
          seen_rate: number
          sub: string
        }
        Returns: string
      }
      send_lost_email: {
        Args: {
          old_email: string
          old_phone: string
          request: string
          secret: string
        }
        Returns: undefined
      }
      send_message: {
        Args: { body: string; id: string; match: string }
        Returns: undefined
      }
      send_report: {
        Args: {
          and_end?: boolean
          danger?: boolean
          id: string
          match: string
          note?: string
          reason: string
          shift?: string
        }
        Returns: boolean
      }
      set_call_order: { Args: { orders: Json }; Returns: undefined }
      set_day: { Args: { day: string; free: boolean }; Returns: undefined }
      set_hire_step: {
        Args: { done: boolean; match: string; step: string }
        Returns: undefined
      }
      set_hours: {
        Args: {
          came: boolean
          came_in?: string
          shift: string
          went_out?: string
          words?: string
        }
        Returns: undefined
      }
      set_opening: {
        Args: { days: string[]; is_on: boolean }
        Returns: undefined
      }
      settle_ask: {
        Args: {
          ask: string
        }
        Returns: undefined
      }
      settle_dispute: {
        Args: { dispute: string; side: string }
        Returns: undefined
      }
      settle_hours: {
        Args: { agree: boolean; shift: string }
        Returns: undefined
      }
      settle_not_me: {
        Args: { answer: string; change: string }
        Returns: undefined
      }
      settle_pay_problem: {
        Args: {
          answer: string
          came_in?: string
          problem: string
          went_out?: string
        }
        Returns: undefined
      }
      settle_report: { Args: { report: string }; Returns: undefined }
      settle_vouch: { Args: { answer: string }; Returns: undefined }
      start_lost_email: {
        Args: {
          asked_by: string
          network: string
          new_email: string
          request: string
          secret: string
        }
        Returns: string
      }
      start_pause: {
        Args: {
          about: string
          words?: string
        }
        Returns: string
      }
      start_swap: { Args: { network: string; person: string }; Returns: Json }
      stay_after_all: {
        Args: {
          shift: string
        }
        Returns: undefined
      }
      sub_email: { Args: { sub: string }; Returns: string }
      sub_inviters: { Args: { sub: string }; Returns: Json }
      sub_is_here: { Args: { shift: string }; Returns: undefined }
      sub_not_here: { Args: { shift: string }; Returns: undefined }
      sub_record: { Args: { sub: string }; Returns: Json }
      swap_is_done: { Args: { change: string }; Returns: boolean }
      swap_to: {
        Args: { network: string; new_email: string; person: string }
        Returns: string
      }
      take_alerts: {
        Args: Record<PropertyKey, never>
        Returns: { "body": string,"expires_at": string,"href": string,"id": string,"kind": string,"title": string,"to_email": string,"to_name": string,"tokens": string[],"tries": number,"urgent": boolean }[]
      }
      take_back_known_invite: { Args: { invite: string }; Returns: undefined }
      take_back_request: { Args: { request: string }; Returns: undefined }
      take_email_changes: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string
          back: boolean
          drop_person: string
          id: string
          person: string
          tries: number
        }[]
      }
      take_email_notes: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string
          at_words: string
          by_team: boolean
          change_id: string
          changed: boolean
          id: string
          kind: string
          name: string
          tries: number
        }[]
      }
      take_over: {
        Args: {
          shift: string
        }
        Returns: undefined
      }
      take_tickets: {
        Args: Record<PropertyKey, never>
        Returns: { "id": string,"token": string }[]
      }
      tell_paused: {
        Args: {
          pause: string
          words: string
        }
        Returns: undefined
      }
      tell_pay_problem: {
        Args: {
          got_cents?: number
          kind: string
          pay: string
          real_in?: string
          real_out?: string
          words?: string
        }
        Returns: undefined
      }
      tell_side: {
        Args: {
          words: string
        }
        Returns: undefined
      }
      undo_paid: { Args: { batch: string }; Returns: undefined }
      use_plan_b: { Args: { plan: string; shift: string }; Returns: undefined }
      vouch_page: { Args: { token: string }; Returns: Json }
      vouch_sent: { Args: { vouch: string }; Returns: undefined }
      waiting_disputes: { Args: Record<PropertyKey, never>; Returns: Json }
      waiting_lost_emails: { Args: Record<PropertyKey, never>; Returns: Json }
      waiting_pay_problems: { Args: Record<PropertyKey, never>; Returns: Json }
      waiting_people: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      waiting_reports: { Args: Record<PropertyKey, never>; Returns: Json }
      waiting_review_asks: { Args: Record<PropertyKey, never>; Returns: Json }
      who_can: {
        Args: { days: string[]; part: string; teacher: string }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
