
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string | null,"id": string,"phone": string | null,"role": string | null,"terms_accepted_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string | null,"id": string,"phone"?: string | null,"role"?: string | null,"terms_accepted_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string | null,"id"?: string,"phone"?: string | null,"role"?: string | null,"terms_accepted_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"school_documents": {
                  Row: {
                    "content_type": string | null,"delete_after": string | null,"file_name": string | null,"id": string,"kind": string,"path": string | null,"school_id": string,"size_bytes": number | null,"uploaded_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_type"?: string | null,"delete_after"?: string | null,"file_name"?: string | null,"id"?: string,"kind": string,"path"?: string | null,"school_id": string,"size_bytes"?: number | null,"uploaded_at"?: string
                  }
                  Update: {
                    "content_type"?: string | null,"delete_after"?: string | null,"file_name"?: string | null,"id"?: string,"kind"?: string,"path"?: string | null,"school_id"?: string,"size_bytes"?: number | null,"uploaded_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "school_documents_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"school_helpers": {
                  Row: {
                    "created_at": string,"email": string,"id": string,"name": string,"school_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id"?: string,"name": string,"school_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: string,"name"?: string,"school_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "school_helpers_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"school_reviews": {
                  Row: {
                    "checks": (string)[],"created_at": string,"decision": string,"emailed_at": string | null,"id": string,"message": string | null,"private_note": string | null,"reasons": (string)[],"reviewer_id": string | null,"school_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checks"?: (string)[],"created_at"?: string,"decision": string,"emailed_at"?: string | null,"id"?: string,"message"?: string | null,"private_note"?: string | null,"reasons"?: (string)[],"reviewer_id"?: string | null,"school_id": string
                  }
                  Update: {
                    "checks"?: (string)[],"created_at"?: string,"decision"?: string,"emailed_at"?: string | null,"id"?: string,"message"?: string | null,"private_note"?: string | null,"reasons"?: (string)[],"reviewer_id"?: string | null,"school_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "school_reviews_school_id_fkey"
      columns: ["school_id"]
isOneToOne: false
      referencedRelation: "schools"
      referencedColumns: ["id"]
    }
                  ]
                },"schools": {
                  Row: {
                    "accreditation": string | null,"age_max": number | null,"age_min": number | null,"city": string | null,"created_at": string,"hiring_terms_accepted_at": string | null,"id": string,"id_by_video": boolean,"id_has_back": boolean,"id_photo_consent_at": string | null,"kid_count": string | null,"name": string | null,"owner_id": string,"owner_role": string | null,"proof_by_video": boolean,"proof_type": string | null,"reviewed_at": string | null,"state": string | null,"status": string,"status_note": string | null,"street": string | null,"street2": string | null,"submitted_at": string | null,"teaching_styles": (string)[],"updated_at": string,"zip": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accreditation"?: string | null,"age_max"?: number | null,"age_min"?: number | null,"city"?: string | null,"created_at"?: string,"hiring_terms_accepted_at"?: string | null,"id"?: string,"id_by_video"?: boolean,"id_has_back"?: boolean,"id_photo_consent_at"?: string | null,"kid_count"?: string | null,"name"?: string | null,"owner_id"?: string,"owner_role"?: string | null,"proof_by_video"?: boolean,"proof_type"?: string | null,"reviewed_at"?: string | null,"state"?: string | null,"status"?: string,"status_note"?: string | null,"street"?: string | null,"street2"?: string | null,"submitted_at"?: string | null,"teaching_styles"?: (string)[],"updated_at"?: string,"zip"?: string | null
                  }
                  Update: {
                    "accreditation"?: string | null,"age_max"?: number | null,"age_min"?: number | null,"city"?: string | null,"created_at"?: string,"hiring_terms_accepted_at"?: string | null,"id"?: string,"id_by_video"?: boolean,"id_has_back"?: boolean,"id_photo_consent_at"?: string | null,"kid_count"?: string | null,"name"?: string | null,"owner_id"?: string,"owner_role"?: string | null,"proof_by_video"?: boolean,"proof_type"?: string | null,"reviewed_at"?: string | null,"state"?: string | null,"status"?: string,"status_note"?: string | null,"street"?: string | null,"street2"?: string | null,"submitted_at"?: string | null,"teaching_styles"?: (string)[],"updated_at"?: string,"zip"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "schools_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "documents_to_purge":
{ Args: Record<PropertyKey, never>; Returns: {
              "document_id": string,"forget": boolean,"path": string
            }[]
                           },
"review_school":
{ Args: { "checks"?: (string)[],"decision": string,"message"?: string,"private_note"?: string,"reasons"?: (string)[],"school": string,"seen_submitted_at": string }; Returns: string
                           },
"school_owner_email":
{ Args: { "school": string }; Returns: string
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
