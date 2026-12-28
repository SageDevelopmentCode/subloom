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
      match_reports: {
        Row: {
          created_at: string
          handled_at: string | null
          handled_by: string | null
          id: string
          match_id: string
          note: string | null
          reason: string
          side: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          match_id: string
          note?: string | null
          reason: string
          side: string
        }
        Update: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          match_id?: string
          note?: string | null
          reason?: string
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
          reviewed_at: string | null
          state: string | null
          status: string
          status_note: string | null
          submitted_at: string | null
          terms_accepted_at: string | null
          training: string[]
          updated_at: string
          user_id: string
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
          reviewed_at?: string | null
          state?: string | null
          status?: string
          status_note?: string | null
          submitted_at?: string | null
          terms_accepted_at?: string | null
          training?: string[]
          updated_at?: string
          user_id?: string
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
          reviewed_at?: string | null
          state?: string | null
          status?: string
          status_note?: string | null
          submitted_at?: string | null
          terms_accepted_at?: string | null
          training?: string[]
          updated_at?: string
          user_id?: string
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      answer_invite: {
        Args: { match: string; yes: boolean }
        Returns: undefined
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
      documents_to_purge: {
        Args: Record<PropertyKey, never>
        Returns: {
          bucket: string
          document_id: string
          forget: boolean
          path: string
        }[]
      }
      end_match: { Args: { match: string }; Returns: undefined }
      finish_time: {
        Args: { kind: string; match: string; skipped?: boolean }
        Returns: undefined
      }
      join_bench: { Args: { match: string }; Returns: undefined }
      known_invite_sent: {
        Args: {
          invite: string
        }
        Returns: undefined
      }
      match_emailed: {
        Args: { kind: string; match: string }
        Returns: undefined
      }
      my_known_invites: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_matches: { Args: Record<PropertyKey, never>; Returns: Json }
      my_saved_subs: { Args: Record<PropertyKey, never>; Returns: Json }
      offer_times: {
        Args: { kind: string; link?: string; match: string; times: string[] }
        Returns: undefined
      }
      open_report: { Args: { report: string }; Returns: Json }
      order_check: { Args: { match: string }; Returns: undefined }
      pause_sub: {
        Args: {
          match: string
          paused: boolean
        }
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
        Returns: {
          bucket: string
          path: string
        }[]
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
        Returns: {
          city: string
          invite_id: string
          person_name: string
          remind: boolean
          school_name: string
          to_email: string
          to_name: string
        }[]
      }
      prepare_match_email: {
        Args: { kind: string; match: string; person: string }
        Returns: {
          city: string
          days: string[]
          hourly_rate: number
          news: string
          said_yes: boolean
          school_name: string
          sub_name: string
          to_email: string
          to_name: string
          to_school: boolean
        }[]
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
        Returns: {
          place_name: string
          sub_name: string
          title: string
          to_email: string
          to_name: string
          vouch_id: string
        }[]
      }
      read_messages: { Args: { before?: number; match: string }; Returns: Json }
      record_reference: {
        Args: {
          note?: string
          outcome?: string
          reference: string
          seen_email: string
        }
        Returns: undefined
      }
      refuse_times: {
        Args: { kind: string; match: string }
        Returns: undefined
      }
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
      save_check: {
        Args: { company: string; finished_on: string; match: string }
        Returns: undefined
      }
      save_note: {
        Args: {
          match: string
          note: string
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
      school_bench: {
        Args: {
          school: string
        }
        Returns: Json
      }
      school_owner_email: { Args: { school: string }; Returns: string }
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
      see_match: { Args: { match: string }; Returns: undefined }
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
      send_message: {
        Args: { body: string; id: string; match: string }
        Returns: undefined
      }
      set_call_order: {
        Args: {
          orders: Json
        }
        Returns: undefined
      }
      set_hire_step: {
        Args: { done: boolean; match: string; step: string }
        Returns: undefined
      }
      settle_report: { Args: { report: string }; Returns: undefined }
      settle_vouch: { Args: { answer: string }; Returns: undefined }
      sub_email: { Args: { sub: string }; Returns: string }
      sub_inviters: {
        Args: {
          sub: string
        }
        Returns: Json
      }
      take_back_known_invite: {
        Args: {
          invite: string
        }
        Returns: undefined
      }
      vouch_page: { Args: { token: string }; Returns: Json }
      vouch_sent: { Args: { vouch: string }; Returns: undefined }
      waiting_reports: { Args: Record<PropertyKey, never>; Returns: Json }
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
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
