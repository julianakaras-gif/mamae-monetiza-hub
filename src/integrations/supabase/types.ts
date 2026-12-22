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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      agent_outputs: {
        Row: {
          agent_id: string
          covers_until: string | null
          created_at: string
          id: string
          is_partial: boolean
          project_id: string | null
          summary: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          covers_until?: string | null
          created_at?: string
          id?: string
          is_partial?: boolean
          project_id?: string | null
          summary: string
          user_id: string
        }
        Update: {
          agent_id?: string
          covers_until?: string | null
          created_at?: string
          id?: string
          is_partial?: boolean
          project_id?: string | null
          summary?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_outputs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_outputs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_sessions: {
        Row: {
          agent_id: string
          completed_at: string | null
          id: string
          project_id: string | null
          started_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          completed_at?: string | null
          id?: string
          project_id?: string | null
          started_at?: string
          status?: string
          user_id: string
        }
        Update: {
          agent_id?: string
          completed_at?: string | null
          id?: string
          project_id?: string | null
          started_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_sends: {
        Row: {
          announcement_id: string
          attempted_at: string
          email: string
          error: string | null
          id: string
          sent_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          attempted_at?: string
          email: string
          error?: string | null
          id?: string
          sent_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          attempted_at?: string
          email?: string
          error?: string | null
          id?: string
          sent_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_sends_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          body: string
          created_at: string
          created_by: string
          id: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by: string
          id?: string
          subject: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string
          id?: string
          subject?: string
        }
        Relationships: []
      }
      bridge_prompts: {
        Row: {
          agent_id: string
          content: string
          copied_at: string | null
          created_at: string
          delivery_type: string
          id: string
          project_id: string | null
          session_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          content: string
          copied_at?: string | null
          created_at?: string
          delivery_type: string
          id?: string
          project_id?: string | null
          session_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_id?: string
          content?: string
          copied_at?: string | null
          created_at?: string
          delivery_type?: string
          id?: string
          project_id?: string | null
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bridge_prompts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bridge_prompts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "agent_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bridge_prompts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ebook_builds: {
        Row: {
          content: Json | null
          created_at: string
          id: string
          input_tokens: number | null
          output_tokens: number | null
          project_id: string | null
          session_id: string
          source_hash: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: Json | null
          created_at?: string
          id?: string
          input_tokens?: number | null
          output_tokens?: number | null
          project_id?: string | null
          session_id: string
          source_hash: string
          status?: string
          user_id: string
        }
        Update: {
          content?: Json | null
          created_at?: string
          id?: string
          input_tokens?: number | null
          output_tokens?: number | null
          project_id?: string | null
          session_id?: string
          source_hash?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebook_builds_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ebook_builds_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "agent_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ebook_builds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      kiwify_events: {
        Row: {
          created_at: string
          email: string | null
          event_type: string
          id: string
          order_id: string | null
          payload: Json | null
          product_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          event_type: string
          id?: string
          order_id?: string | null
          payload?: Json | null
          product_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          event_type?: string
          id?: string
          order_id?: string | null
          payload?: Json | null
          product_id?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          session_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "agent_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          access_source: string | null
          access_until: string | null
          company_name: string | null
          created_at: string
          email: string | null
          hotmart_purchase_id: string | null
          id: string
          instagram_handle: string | null
          is_admin: boolean
          kiwify_subscription_id: string | null
          migration_email_sent_at: string | null
          name: string | null
          niche: string | null
          onboarding_completed: boolean
          password_set_at: string | null
          phone: string | null
          subscription_plan: string | null
          subscription_status: string
          target_audience: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          access_source?: string | null
          access_until?: string | null
          company_name?: string | null
          created_at?: string
          email?: string | null
          hotmart_purchase_id?: string | null
          id: string
          instagram_handle?: string | null
          is_admin?: boolean
          kiwify_subscription_id?: string | null
          migration_email_sent_at?: string | null
          name?: string | null
          niche?: string | null
          onboarding_completed?: boolean
          password_set_at?: string | null
          phone?: string | null
          subscription_plan?: string | null
          subscription_status?: string
          target_audience?: string | null
          updated_at?: string | null
        }
        Update: {
          access_source?: string | null
          access_until?: string | null
          company_name?: string | null
          created_at?: string
          email?: string | null
          hotmart_purchase_id?: string | null
          id?: string
          instagram_handle?: string | null
          is_admin?: boolean
          kiwify_subscription_id?: string | null
          migration_email_sent_at?: string | null
          name?: string | null
          niche?: string | null
          onboarding_completed?: boolean
          password_set_at?: string | null
          phone?: string | null
          subscription_plan?: string | null
          subscription_status?: string
          target_audience?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      projects: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          niche: string | null
          target_audience: string | null
          trilha: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          niche?: string | null
          target_audience?: string | null
          trilha?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          niche?: string | null
          target_audience?: string | null
          trilha?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      sofia_diagnostics: {
        Row: {
          confirmed_at: string | null
          created_at: string
          lease_token: string | null
          lease_until: string | null
          project_id: string | null
          segunda: string | null
          session_id: string
          state: NonNullable<Json>
          summary: string | null
          trilha: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          created_at?: string
          lease_token?: string | null
          lease_until?: string | null
          project_id?: string | null
          segunda?: string | null
          session_id: string
          state?: NonNullable<Json>
          summary?: string | null
          trilha?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          confirmed_at?: string | null
          created_at?: string
          lease_token?: string | null
          lease_until?: string | null
          project_id?: string | null
          segunda?: string | null
          session_id?: string
          state?: NonNullable<Json>
          summary?: string | null
          trilha?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sofia_diagnostics_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sofia_diagnostics_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "agent_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sofia_diagnostics_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_favorites: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_progress: {
        Row: {
          agent_id: string
          completed: boolean
          completed_at: string | null
          id: string
          project_id: string | null
          skipped: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          completed?: boolean
          completed_at?: string | null
          id?: string
          project_id?: string | null
          skipped?: boolean
          user_id: string
        }
        Update: {
          agent_id?: string
          completed?: boolean
          completed_at?: string | null
          id?: string
          project_id?: string | null
          skipped?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_progress_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      web_search_usage: {
        Row: {
          agent_id: string
          created_at: string
          errors: number
          id: string
          searches: number
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          created_at?: string
          errors?: number
          id?: string
          searches?: number
          session_id?: string | null
          user_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          errors?: number
          id?: string
          searches?: number
          session_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      welcome_run: {
        Row: {
          id: boolean
          last_tick_at: string | null
          note: string | null
          started_at: string | null
          started_by: string | null
          status: string
          updated_at: string
          wait_until: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          last_tick_at?: string | null
          note?: string | null
          started_at?: string | null
          started_by?: string | null
          status?: string
          updated_at?: string
          wait_until?: string | null
        }
        Update: {
          id?: boolean
          last_tick_at?: string | null
          note?: string | null
          started_at?: string | null
          started_by?: string | null
          status?: string
          updated_at?: string
          wait_until?: string | null
        }
        Relationships: []
      }
      welcome_sends: {
        Row: {
          attempted_at: string
          attempts: number
          email: string
          error: string | null
          sent_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          attempts?: number
          email: string
          error?: string | null
          sent_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          attempted_at?: string
          attempts?: number
          email?: string
          error?: string | null
          sent_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "welcome_sends_user_id_fkey"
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
      admin_student_access: {
        Args: Record<PropertyKey, never>
        Returns: {
          last_access_at: string
          password_login: boolean
          user_id: string
        }[]
      }
      has_active_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      mark_password_set: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      sofia_begin: {
        Args: { p_project: string; p_session: string; p_user: string }
        Returns: Json
      }
      sofia_commit: {
        Args: {
          p_message: string
          p_project: string
          p_reply: string
          p_session: string
          p_state: Json
          p_summary?: string
          p_token: string
          p_trilha?: string
          p_user: string
        }
        Returns: undefined
      }
      sofia_open: {
        Args: { p_opening: string; p_project: string; p_user: string }
        Returns: string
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
  public: {
    Enums: {},
  },
} as const
