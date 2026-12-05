// Veritabanı tipleri: Supabase'in tip üreticisinin çıktısı. Şema değişince yeniden üretilir; elle düzenlenmez.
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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          account_kind: string
          archived_at: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          is_active: boolean
          kind: string
          name: string
          notes: string | null
          target_balance: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          is_active?: boolean
          kind: string
          name: string
          notes?: string | null
          target_balance?: number | null
          updated_at?: string
        }
        Update: {
          account_kind?: string
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          is_active?: boolean
          kind?: string
          name?: string
          notes?: string | null
          target_balance?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          record_id: string
          required_permission: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id: string
          required_permission?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string
          required_permission?: string | null
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          id: string
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_contacts: {
        Row: {
          archived_at: string | null
          client_id: string
          created_at: string
          created_by: string | null
          email: string | null
          full_name: string
          id: string
          is_primary: boolean
          notes: string | null
          phone: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name: string
          id?: string
          is_primary?: boolean
          notes?: string | null
          phone?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name?: string
          id?: string
          is_primary?: boolean
          notes?: string | null
          phone?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_contacts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_contacts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_credentials: {
        Row: {
          archived_at: string | null
          client_id: string
          client_service_id: string | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          notes: string | null
          secret_cipher: string
          title: string
          updated_at: string
          url: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id: string
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          notes?: string | null
          secret_cipher: string
          title: string
          updated_at?: string
          url?: string | null
          username?: string | null
        }
        Update: {
          archived_at?: string | null
          client_id?: string
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          notes?: string | null
          secret_cipher?: string
          title?: string
          updated_at?: string
          url?: string | null
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_credentials_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_credentials_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "client_credentials_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_credentials_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_interactions: {
        Row: {
          archived_at: string | null
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          next_step: string | null
          occurred_on: string
          profile_id: string | null
          summary: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          next_step?: string | null
          occurred_on: string
          profile_id?: string | null
          summary: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          next_step?: string | null
          occurred_on?: string
          profile_id?: string | null
          summary?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_interactions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_interactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_interactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_service_members: {
        Row: {
          client_service_id: string
          created_at: string
          created_by: string | null
          id: string
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_service_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          client_service_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_service_members_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "client_service_members_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_service_members_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_service_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_service_pauses: {
        Row: {
          archived_at: string | null
          client_service_id: string
          created_at: string
          created_by: string | null
          id: string
          paused_from: string
          reason: string | null
          resumed_on: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_service_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          paused_from: string
          reason?: string | null
          resumed_on?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_service_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          paused_from?: string
          reason?: string | null
          resumed_on?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_service_pauses_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "client_service_pauses_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_service_pauses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_service_prices: {
        Row: {
          account_kind: string
          amount: number
          amount_includes_vat: boolean
          archived_at: string | null
          client_service_id: string
          created_at: string
          created_by: string | null
          currency: string
          id: string
          updated_at: string
          valid_from: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          amount: number
          amount_includes_vat: boolean
          archived_at?: string | null
          client_service_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          updated_at?: string
          valid_from: string
          vat_rate: number
        }
        Update: {
          account_kind?: string
          amount?: number
          amount_includes_vat?: boolean
          archived_at?: string | null
          client_service_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          updated_at?: string
          valid_from?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_service_prices_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "client_service_prices_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_service_prices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_services: {
        Row: {
          archived_at: string | null
          billing_period: string
          bills_at: string
          client_id: string
          created_at: string
          created_by: string | null
          end_date: string | null
          id: string
          is_white_label: boolean
          name: string | null
          notes: string | null
          owner_id: string | null
          payment_due_days: number
          period_months: number | null
          report_day: number | null
          report_required: boolean
          service_id: string
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          billing_period: string
          bills_at?: string
          client_id: string
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          id?: string
          is_white_label?: boolean
          name?: string | null
          notes?: string | null
          owner_id?: string | null
          payment_due_days?: number
          period_months?: number | null
          report_day?: number | null
          report_required?: boolean
          service_id: string
          start_date: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          billing_period?: string
          bills_at?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          id?: string
          is_white_label?: boolean
          name?: string | null
          notes?: string | null
          owner_id?: string | null
          payment_due_days?: number
          period_months?: number | null
          report_day?: number | null
          report_required?: boolean
          service_id?: string
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_services_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_services_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_services_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      client_sources: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_sources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_types: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_types_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          archived_at: string | null
          client_source_id: string | null
          client_type_id: string | null
          created_at: string
          created_by: string | null
          default_vat_rate: number | null
          email: string | null
          id: string
          legal_name: string | null
          level: string | null
          name: string
          notes: string | null
          owner_id: string | null
          phone: string | null
          sector: string | null
          tax_number: string | null
          tax_office: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          archived_at?: string | null
          client_source_id?: string | null
          client_type_id?: string | null
          created_at?: string
          created_by?: string | null
          default_vat_rate?: number | null
          email?: string | null
          id?: string
          legal_name?: string | null
          level?: string | null
          name: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          sector?: string | null
          tax_number?: string | null
          tax_office?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          archived_at?: string | null
          client_source_id?: string | null
          client_type_id?: string | null
          created_at?: string
          created_by?: string | null
          default_vat_rate?: number | null
          email?: string | null
          id?: string
          legal_name?: string | null
          level?: string | null
          name?: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          sector?: string | null
          tax_number?: string | null
          tax_office?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_client_source_id_fkey"
            columns: ["client_source_id"]
            isOneToOne: false
            referencedRelation: "client_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_client_type_id_fkey"
            columns: ["client_type_id"]
            isOneToOne: false
            referencedRelation: "client_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_activities: {
        Row: {
          account_kind: string
          archived_at: string | null
          body: string
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          occurred_at: string
          promised_date: string | null
          receivable_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_kind?: string
          archived_at?: string | null
          body: string
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          occurred_at?: string
          promised_date?: string | null
          receivable_id?: string | null
          updated_at?: string
        }
        Update: {
          account_kind?: string
          archived_at?: string | null
          body?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          occurred_at?: string
          promised_date?: string | null
          receivable_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_activities_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_activities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_activities_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: false
            referencedRelation: "receivable_balances"
            referencedColumns: ["receivable_id"]
          },
          {
            foreignKeyName: "collection_activities_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: false
            referencedRelation: "receivables"
            referencedColumns: ["id"]
          },
        ]
      }
      content_drafts: {
        Row: {
          archived_at: string | null
          body: string
          client_id: string
          client_service_id: string | null
          created_at: string
          created_by: string | null
          id: string
          input_tokens: number | null
          instructions: string | null
          keyword: string | null
          kind: string
          model: string | null
          output_tokens: number | null
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          body?: string
          client_id: string
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          input_tokens?: number | null
          instructions?: string | null
          keyword?: string | null
          kind?: string
          model?: string | null
          output_tokens?: number | null
          topic: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          body?: string
          client_id?: string
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          input_tokens?: number | null
          instructions?: string | null
          keyword?: string | null
          kind?: string
          model?: string | null
          output_tokens?: number | null
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_drafts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_drafts_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "content_drafts_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_drafts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      credential_access_logs: {
        Row: {
          created_at: string
          credential_id: string
          id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_id: string
          id?: string
          profile_id: string
        }
        Update: {
          created_at?: string
          credential_id?: string
          id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credential_access_logs_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: false
            referencedRelation: "client_credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credential_access_logs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cron_runs: {
        Row: {
          created_at: string
          details: Json | null
          error: string | null
          finished_at: string | null
          id: string
          job_key: string
          started_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: Json | null
          error?: string | null
          finished_at?: string | null
          id?: string
          job_key: string
          started_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          details?: Json | null
          error?: string | null
          finished_at?: string | null
          id?: string
          job_key?: string
          started_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      document_counters: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          key: string
          last_number: number
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          key: string
          last_number?: number
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          key?: string
          last_number?: number
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_counters_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_categories: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_categories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          account_id: string
          account_kind: string
          amount: number
          category_id: string | null
          created_at: string
          created_by: string | null
          description: string
          expense_date: string
          id: string
          recurring_template_id: string | null
          updated_at: string
          vat_amount: number
          void_reason: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          amount: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          expense_date: string
          id?: string
          recurring_template_id?: string | null
          updated_at?: string
          vat_amount?: number
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          account_id?: string
          account_kind?: string
          amount?: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          expense_date?: string
          id?: string
          recurring_template_id?: string | null
          updated_at?: string
          vat_amount?: number
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "expenses_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_recurring_template_id_fkey"
            columns: ["recurring_template_id"]
            isOneToOne: false
            referencedRelation: "recurring_expense_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      file_categories: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "file_categories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      files: {
        Row: {
          archived_at: string | null
          bucket: string
          category_id: string | null
          created_at: string
          created_by: string | null
          entity_id: string
          entity_table: string
          id: string
          mime_type: string | null
          name: string
          path: string
          required_permission: string | null
          size_bytes: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          bucket?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          entity_id: string
          entity_table: string
          id?: string
          mime_type?: string | null
          name: string
          path: string
          required_permission?: string | null
          size_bytes?: number | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          bucket?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          entity_id?: string
          entity_table?: string
          id?: string
          mime_type?: string | null
          name?: string
          path?: string
          required_permission?: string | null
          size_bytes?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "files_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "file_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "files_required_permission_fkey"
            columns: ["required_permission"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["key"]
          },
        ]
      }
      hosting_details: {
        Row: {
          archived_at: string | null
          client_service_id: string
          created_at: string
          created_by: string | null
          domain: string
          id: string
          notes: string | null
          provider: string | null
          renewal_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_service_id: string
          created_at?: string
          created_by?: string | null
          domain: string
          id?: string
          notes?: string | null
          provider?: string | null
          renewal_date?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_service_id?: string
          created_at?: string
          created_by?: string | null
          domain?: string
          id?: string
          notes?: string | null
          provider?: string | null
          renewal_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hosting_details_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: true
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "hosting_details_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: true
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hosting_details_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_secrets: {
        Row: {
          created_at: string
          created_by: string | null
          hint: string | null
          id: string
          key: string
          secret_cipher: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          hint?: string | null
          id?: string
          key: string
          secret_cipher?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          hint?: string | null
          id?: string
          key?: string
          secret_cipher?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integration_secrets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_secrets_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_receivables: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          invoice_id: string
          receivable_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          invoice_id: string
          receivable_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          invoice_id?: string
          receivable_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_receivables_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_receivables_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoice_totals"
            referencedColumns: ["invoice_id"]
          },
          {
            foreignKeyName: "invoice_receivables_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_receivables_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: true
            referencedRelation: "receivable_balances"
            referencedColumns: ["receivable_id"]
          },
          {
            foreignKeyName: "invoice_receivables_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: true
            referencedRelation: "receivables"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          cancelled_at: string | null
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          issue_date: string
          notes: string | null
          number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          issue_date: string
          notes?: string | null
          number: string
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          issue_date?: string
          notes?: string | null
          number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      labels: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "labels_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_activities: {
        Row: {
          archived_at: string | null
          body: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          lead_id: string
          occurred_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          lead_id: string
          occurred_at?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          lead_id?: string
          occurred_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_services: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          lead_id: string
          service_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id: string
          service_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id?: string
          service_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_services_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_services_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_stages: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          outcome: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          outcome?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          outcome?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_stages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          archived_at: string | null
          client_id: string | null
          contact_name: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          owner_id: string | null
          phone: string | null
          source_id: string | null
          stage_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          source_id?: string | null
          stage_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          source_id?: string | null
          stage_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "client_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "lead_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          account_id: string
          account_kind: string
          amount: number
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          entry_date: string
          entry_type: string
          id: string
          reverses_id: string | null
          source_id: string
          source_table: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          amount: number
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          entry_date: string
          entry_type: string
          id?: string
          reverses_id?: string | null
          source_id: string
          source_table: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          account_kind?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          entry_date?: string
          entry_type?: string
          id?: string
          reverses_id?: string | null
          source_id?: string
          source_table?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "ledger_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: true
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          created_by: string | null
          entity_id: string | null
          entity_table: string | null
          id: string
          link: string | null
          profile_id: string
          read_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          entity_table?: string | null
          id?: string
          link?: string | null
          profile_id: string
          read_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          entity_table?: string | null
          id?: string
          link?: string | null
          profile_id?: string
          read_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_revision_items: {
        Row: {
          billing_period: string
          created_at: string
          created_by: string | null
          currency: string
          description: string
          id: string
          period_months: number | null
          quantity: number
          revision_id: string
          service_id: string | null
          sort_order: number
          unit_amount: number
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          billing_period: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description: string
          id?: string
          period_months?: number | null
          quantity?: number
          revision_id: string
          service_id?: string | null
          sort_order?: number
          unit_amount: number
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          billing_period?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          id?: string
          period_months?: number | null
          quantity?: number
          revision_id?: string
          service_id?: string | null
          sort_order?: number
          unit_amount?: number
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "offer_revision_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_revision_items_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "offer_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_revision_items_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_revisions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          offer_id: string
          revision_no: number
          sent_at: string | null
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          offer_id: string
          revision_no: number
          sent_at?: string | null
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          offer_id?: string
          revision_no?: number
          sent_at?: string | null
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "offer_revisions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_revisions_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offer_statuses"
            referencedColumns: ["offer_id"]
          },
          {
            foreignKeyName: "offer_revisions_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          archived_at: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          id: string
          lead_id: string | null
          lost_at: string | null
          lost_reason: string | null
          notes: string | null
          number: string
          owner_id: string | null
          title: string
          updated_at: string
          won_at: string | null
          won_revision_id: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          notes?: string | null
          number: string
          owner_id?: string | null
          title: string
          updated_at?: string
          won_at?: string | null
          won_revision_id?: string | null
        }
        Update: {
          archived_at?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          notes?: string | null
          number?: string
          owner_id?: string | null
          title?: string
          updated_at?: string
          won_at?: string | null
          won_revision_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "offers_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_won_revision_id_fkey"
            columns: ["won_revision_id"]
            isOneToOne: false
            referencedRelation: "offer_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      other_incomes: {
        Row: {
          account_id: string
          account_kind: string
          amount: number
          created_at: string
          created_by: string | null
          description: string
          id: string
          income_date: string
          updated_at: string
          void_reason: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          amount: number
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          income_date: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          account_id?: string
          account_kind?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          income_date?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "other_incomes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "other_incomes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "other_incomes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_shares: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          profile_id: string
          share_percent: number
          updated_at: string
          valid_from: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id: string
          share_percent: number
          updated_at?: string
          valid_from: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id?: string
          share_percent?: number
          updated_at?: string
          valid_from?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_shares_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_shares_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          profile_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partners_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_allocations: {
        Row: {
          account_kind: string
          amount: number
          created_at: string
          created_by: string | null
          id: string
          payment_id: string
          receivable_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          payment_id: string
          receivable_id: string
          updated_at?: string
        }
        Update: {
          account_kind?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          payment_id?: string
          receivable_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_allocations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_allocations_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payment_balances"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "payment_allocations_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_allocations_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: false
            referencedRelation: "receivable_balances"
            referencedColumns: ["receivable_id"]
          },
          {
            foreignKeyName: "payment_allocations_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: false
            referencedRelation: "receivables"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          account_id: string
          account_kind: string
          amount: number
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          payment_date: string
          updated_at: string
          void_reason: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          amount: number
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payment_date: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          account_id?: string
          account_kind?: string
          amount?: number
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payment_date?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_entries: {
        Row: {
          account_kind: string
          amount: number
          cancel_reason: string | null
          cancelled_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          period_month: string
          profile_id: string
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          amount: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          period_month: string
          profile_id: string
          source?: string
          updated_at?: string
        }
        Update: {
          account_kind?: string
          amount?: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          period_month?: string
          profile_id?: string
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_entries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_payments: {
        Row: {
          account_id: string
          account_kind: string
          amount: number
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          payment_date: string
          payroll_entry_id: string
          updated_at: string
          void_reason: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payment_date: string
          payroll_entry_id: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          account_id?: string
          account_kind?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payment_date?: string
          payroll_entry_id?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "payroll_payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_payments_payroll_entry_id_fkey"
            columns: ["payroll_entry_id"]
            isOneToOne: false
            referencedRelation: "payroll_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_payments_payroll_entry_id_fkey"
            columns: ["payroll_entry_id"]
            isOneToOne: false
            referencedRelation: "payroll_entry_balances"
            referencedColumns: ["payroll_entry_id"]
          },
        ]
      }
      period_closes: {
        Row: {
          closed_at: string
          closed_by: string | null
          created_at: string
          created_by: string | null
          id: string
          invalidate_reason: string | null
          invalidated_at: string | null
          invalidated_by: string | null
          is_valid: boolean
          period_month: string
          totals: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          invalidate_reason?: string | null
          invalidated_at?: string | null
          invalidated_by?: string | null
          is_valid?: boolean
          period_month: string
          totals: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          closed_at?: string
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          invalidate_reason?: string | null
          invalidated_at?: string | null
          invalidated_by?: string | null
          is_valid?: boolean
          period_month?: string
          totals?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "period_closes_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_closes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "period_closes_invalidated_by_fkey"
            columns: ["invalidated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      periods: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          month: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          month: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          month?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "periods_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          id: string
          key: string
          section: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          key: string
          section: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          key?: string
          section?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "permissions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_accounts: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          failed_attempts: number
          full_name: string | null
          id: string
          is_active: boolean
          last_login_at: string | null
          locked_until: string | null
          password_changed_at: string
          password_hash: string
          show_finance: boolean
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          failed_attempts?: number
          full_name?: string | null
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          locked_until?: string | null
          password_changed_at?: string
          password_hash: string
          show_finance?: boolean
          updated_at?: string
          username: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          failed_attempts?: number
          full_name?: string | null
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          locked_until?: string | null
          password_changed_at?: string
          password_hash?: string
          show_finance?: boolean
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_accounts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_accounts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_links: {
        Row: {
          account_id: string | null
          client_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          label: string | null
          revoked_at: string | null
          show_finance: boolean
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          label?: string | null
          revoked_at?: string | null
          show_finance?: boolean
          token_hash: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          label?: string | null
          revoked_at?: string | null
          show_finance?: boolean
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "portal_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_links_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_visits: {
        Row: {
          created_at: string
          id: string
          portal_link_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          portal_link_id: string
        }
        Update: {
          created_at?: string
          id?: string
          portal_link_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_visits_portal_link_id_fkey"
            columns: ["portal_link_id"]
            isOneToOne: false
            referencedRelation: "portal_links"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_roles: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          profile_id: string
          role_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id: string
          role_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id?: string
          role_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_roles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_roles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          email: string
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          full_name?: string
          id: string
          is_active?: boolean
          phone?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profit_distributions: {
        Row: {
          account_kind: string
          amount: number
          created_at: string
          created_by: string | null
          id: string
          period_close_id: string
          period_month: string
          profile_id: string
          share_percent: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          period_close_id: string
          period_month: string
          profile_id: string
          share_percent: number
          updated_at?: string
        }
        Update: {
          account_kind?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          period_close_id?: string
          period_month?: string
          profile_id?: string
          share_percent?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profit_distributions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profit_distributions_period_close_id_fkey"
            columns: ["period_close_id"]
            isOneToOne: false
            referencedRelation: "period_closes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profit_distributions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profit_payouts: {
        Row: {
          account_id: string
          account_kind: string
          amount: number
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          payment_date: string
          profit_distribution_id: string
          updated_at: string
          void_reason: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payment_date: string
          profit_distribution_id: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          account_id?: string
          account_kind?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payment_date?: string
          profit_distribution_id?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profit_payouts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "profit_payouts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profit_payouts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profit_payouts_profit_distribution_id_fkey"
            columns: ["profit_distribution_id"]
            isOneToOne: false
            referencedRelation: "profit_distribution_balances"
            referencedColumns: ["profit_distribution_id"]
          },
          {
            foreignKeyName: "profit_payouts_profit_distribution_id_fkey"
            columns: ["profit_distribution_id"]
            isOneToOne: false
            referencedRelation: "profit_distributions"
            referencedColumns: ["id"]
          },
        ]
      }
      proforma_items: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          id: string
          proforma_id: string
          quantity: number
          sort_order: number
          unit_amount: number
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          proforma_id: string
          quantity?: number
          sort_order?: number
          unit_amount: number
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          proforma_id?: string
          quantity?: number
          sort_order?: number
          unit_amount?: number
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "proforma_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proforma_items_proforma_id_fkey"
            columns: ["proforma_id"]
            isOneToOne: false
            referencedRelation: "proformas"
            referencedColumns: ["id"]
          },
        ]
      }
      proformas: {
        Row: {
          archived_at: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          issue_date: string
          issued_at: string | null
          notes: string | null
          number: string
          offer_id: string | null
          recipient_address: string | null
          recipient_name: string
          recipient_tax_number: string | null
          recipient_tax_office: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          issue_date?: string
          issued_at?: string | null
          notes?: string | null
          number: string
          offer_id?: string | null
          recipient_address?: string | null
          recipient_name: string
          recipient_tax_number?: string | null
          recipient_tax_office?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          issue_date?: string
          issued_at?: string | null
          notes?: string | null
          number?: string
          offer_id?: string | null
          recipient_address?: string | null
          recipient_name?: string
          recipient_tax_number?: string | null
          recipient_tax_office?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proformas_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proformas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proformas_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offer_statuses"
            referencedColumns: ["offer_id"]
          },
          {
            foreignKeyName: "proformas_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      receivables: {
        Row: {
          account_kind: string
          cancel_reason: string | null
          cancelled_at: string | null
          client_id: string
          client_service_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          due_date: string
          gross_amount: number
          id: string
          net_amount: number
          period_end: string | null
          period_month: string
          period_start: string | null
          source: string
          updated_at: string
          vat_amount: number
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          client_id: string
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          due_date: string
          gross_amount?: number
          id?: string
          net_amount: number
          period_end?: string | null
          period_month: string
          period_start?: string | null
          source?: string
          updated_at?: string
          vat_amount?: number
          vat_rate?: number
        }
        Update: {
          account_kind?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          client_id?: string
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          due_date?: string
          gross_amount?: number
          id?: string
          net_amount?: number
          period_end?: string | null
          period_month?: string
          period_start?: string | null
          source?: string
          updated_at?: string
          vat_amount?: number
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "receivables_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receivables_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "receivables_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receivables_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_expense_templates: {
        Row: {
          account_id: string
          account_kind: string
          amount: number
          archived_at: string | null
          category_id: string | null
          created_at: string
          created_by: string | null
          day_of_month: number
          description: string
          frequency: string
          id: string
          is_active: boolean
          updated_at: string
          vat_amount: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          amount: number
          archived_at?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          day_of_month?: number
          description: string
          frequency?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          vat_amount?: number
        }
        Update: {
          account_id?: string
          account_kind?: string
          amount?: number
          archived_at?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          day_of_month?: number
          description?: string
          frequency?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          vat_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "recurring_expense_templates_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "recurring_expense_templates_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_expense_templates_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_expense_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_task_template_assignees: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          profile_id: string
          template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id: string
          template_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id?: string
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_task_template_assignees_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_task_template_assignees_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_task_template_assignees_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "recurring_task_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_task_templates: {
        Row: {
          archived_at: string | null
          client_id: string | null
          client_service_id: string | null
          created_at: string
          created_by: string | null
          day_of_month: number
          description: string | null
          id: string
          priority: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id?: string | null
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          day_of_month?: number
          description?: string | null
          id?: string
          priority?: string
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string | null
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          day_of_month?: number
          description?: string | null
          id?: string
          priority?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_task_templates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_task_templates_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "recurring_task_templates_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_task_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          archived_at: string | null
          client_id: string | null
          client_service_id: string | null
          created_at: string
          created_by: string | null
          done_at: string | null
          id: string
          note: string
          profile_id: string
          remind_on: string
          task_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id?: string | null
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          id?: string
          note: string
          profile_id: string
          remind_on: string
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string | null
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          id?: string
          note?: string
          profile_id?: string
          remind_on?: string
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "reminders_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          archived_at: string | null
          client_service_id: string
          created_at: string
          created_by: string | null
          id: string
          link: string | null
          notes: string | null
          period_month: string
          sent_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_service_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          notes?: string | null
          period_month: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_service_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          notes?: string | null
          period_month?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "reports_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          permission_id: string
          role_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          permission_id: string
          role_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          permission_id?: string
          role_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          is_system: boolean
          key: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_system?: boolean
          key: string
          name: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_system?: boolean
          key?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_configs: {
        Row: {
          account_kind: string
          amount: number
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          profile_id: string
          updated_at: string
          valid_from: string
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          amount: number
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          profile_id: string
          updated_at?: string
          valid_from: string
        }
        Update: {
          account_kind?: string
          amount?: number
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          profile_id?: string
          updated_at?: string
          valid_from?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_configs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_configs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_backlinks: {
        Row: {
          anchor: string | null
          archived_at: string | null
          client_service_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          placed_on: string | null
          source_url: string
          status: string
          target_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anchor?: string | null
          archived_at?: string | null
          client_service_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          placed_on?: string | null
          source_url: string
          status?: string
          target_url?: string | null
          updated_at?: string
        }
        Update: {
          anchor?: string | null
          archived_at?: string | null
          client_service_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          placed_on?: string | null
          source_url?: string
          status?: string
          target_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_backlinks_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "seo_backlinks_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_backlinks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_keywords: {
        Row: {
          archived_at: string | null
          client_service_id: string
          created_at: string
          created_by: string | null
          id: string
          keyword: string
          search_volume: number | null
          target_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_service_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          keyword: string
          search_volume?: number | null
          target_url?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_service_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          keyword?: string
          search_volume?: number | null
          target_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_keywords_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "seo_keywords_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_keywords_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_rankings: {
        Row: {
          checked_on: string
          created_at: string
          created_by: string | null
          id: string
          keyword_id: string
          position: number | null
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          checked_on: string
          created_at?: string
          created_by?: string | null
          id?: string
          keyword_id: string
          position?: number | null
          updated_at?: string
          url?: string | null
        }
        Update: {
          checked_on?: string
          created_at?: string
          created_by?: string | null
          id?: string
          keyword_id?: string
          position?: number | null
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "seo_rankings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_rankings_keyword_id_fkey"
            columns: ["keyword_id"]
            isOneToOne: false
            referencedRelation: "seo_keywords"
            referencedColumns: ["id"]
          },
        ]
      }
      service_categories: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_categories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          archived_at: string | null
          category_id: string | null
          created_at: string
          created_by: string | null
          default_billing_period: string
          default_vat_rate: number
          description: string | null
          id: string
          is_hosting: boolean
          is_seo: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          default_billing_period?: string
          default_vat_rate?: number
          description?: string | null
          id?: string
          is_hosting?: boolean
          is_seo?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          default_billing_period?: string
          default_vat_rate?: number
          description?: string | null
          id?: string
          is_hosting?: boolean
          is_seo?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "services_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_audits: {
        Row: {
          archived_at: string | null
          client_id: string
          client_service_id: string | null
          created_at: string
          created_by: string | null
          id: string
          issues: NonNullable<Json>
          pages: NonNullable<Json>
          pages_checked: number
          score: number | null
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id: string
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          issues?: NonNullable<Json>
          pages?: NonNullable<Json>
          pages_checked?: number
          score?: number | null
          updated_at?: string
          url: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          issues?: NonNullable<Json>
          pages?: NonNullable<Json>
          pages_checked?: number
          score?: number | null
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_audits_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_audits_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "site_audits_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_audits_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      task_assignees: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          profile_id: string
          task_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id: string
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_assignees_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_assignees_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_assignees_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_checklist_items: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_done: boolean
          position: number
          task_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_done?: boolean
          position?: number
          task_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_done?: boolean
          position?: number
          task_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_checklist_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_checklist_items_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_comments: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          task_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          task_id: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_comments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_labels: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          label_id: string
          task_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          label_id: string
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          label_id?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_labels_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_labels_label_id_fkey"
            columns: ["label_id"]
            isOneToOne: false
            referencedRelation: "labels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_labels_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_timers: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          profile_id: string
          started_at: string
          stopped_at: string | null
          task_id: string
          time_entry_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id: string
          started_at?: string
          stopped_at?: string | null
          task_id: string
          time_entry_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          profile_id?: string
          started_at?: string
          stopped_at?: string | null
          task_id?: string
          time_entry_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_timers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_timers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_timers_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_timers_time_entry_id_fkey"
            columns: ["time_entry_id"]
            isOneToOne: false
            referencedRelation: "time_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          archived_at: string | null
          client_id: string | null
          client_service_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          period_month: string | null
          priority: string
          recurring_template_id: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id?: string | null
          client_service_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          period_month?: string | null
          priority?: string
          recurring_template_id?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_id?: string | null
          client_service_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          period_month?: string | null
          priority?: string
          recurring_template_id?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "tasks_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_recurring_template_id_fkey"
            columns: ["recurring_template_id"]
            isOneToOne: false
            referencedRelation: "recurring_task_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      time_entries: {
        Row: {
          archived_at: string | null
          client_service_id: string | null
          created_at: string
          created_by: string | null
          entry_date: string
          id: string
          minutes: number
          notes: string | null
          profile_id: string
          task_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_date: string
          id?: string
          minutes: number
          notes?: string | null
          profile_id: string
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          minutes?: number
          notes?: string | null
          profile_id?: string
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "time_entries_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      transfers: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          description: string | null
          from_account_id: string
          id: string
          involves_uninvoiced: boolean
          to_account_id: string
          transfer_date: string
          updated_at: string
          void_reason: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_account_id: string
          id?: string
          involves_uninvoiced?: boolean
          to_account_id: string
          transfer_date: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_account_id?: string
          id?: string
          involves_uninvoiced?: boolean
          to_account_id?: string
          transfer_date?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transfers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfers_from_account_id_fkey"
            columns: ["from_account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "transfers_from_account_id_fkey"
            columns: ["from_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfers_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "transfers_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_accruals: {
        Row: {
          account_kind: string
          amount: number
          assignment_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          period_month: string
          updated_at: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          amount: number
          assignment_id?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          period_month: string
          updated_at?: string
          vendor_id: string
        }
        Update: {
          account_kind?: string
          amount?: number
          assignment_id?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          period_month?: string
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_accruals_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "vendor_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_accruals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_accruals_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_assignments: {
        Row: {
          account_kind: string
          amount: number
          archived_at: string | null
          client_service_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string | null
          id: string
          start_date: string
          updated_at: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          amount: number
          archived_at?: string | null
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          start_date: string
          updated_at?: string
          vendor_id: string
        }
        Update: {
          account_kind?: string
          amount?: number
          archived_at?: string | null
          client_service_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          start_date?: string
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_assignments_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "vendor_assignments_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_assignments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_assignments_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_payment_allocations: {
        Row: {
          account_kind: string
          amount: number
          created_at: string
          created_by: string | null
          id: string
          updated_at: string
          vendor_accrual_id: string
          vendor_payment_id: string
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          updated_at?: string
          vendor_accrual_id: string
          vendor_payment_id: string
        }
        Update: {
          account_kind?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          updated_at?: string
          vendor_accrual_id?: string
          vendor_payment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_payment_allocations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_payment_allocations_vendor_accrual_id_fkey"
            columns: ["vendor_accrual_id"]
            isOneToOne: false
            referencedRelation: "vendor_accrual_balances"
            referencedColumns: ["vendor_accrual_id"]
          },
          {
            foreignKeyName: "vendor_payment_allocations_vendor_accrual_id_fkey"
            columns: ["vendor_accrual_id"]
            isOneToOne: false
            referencedRelation: "vendor_accruals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_payment_allocations_vendor_payment_id_fkey"
            columns: ["vendor_payment_id"]
            isOneToOne: false
            referencedRelation: "vendor_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_payments: {
        Row: {
          account_id: string
          account_kind: string
          amount: number
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          payment_date: string
          updated_at: string
          vendor_id: string
          void_reason: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_kind: string
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payment_date: string
          updated_at?: string
          vendor_id: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          account_id?: string
          account_kind?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payment_date?: string
          updated_at?: string
          vendor_id?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "vendor_payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_payments_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          email: string | null
          iban: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          tax_number: string | null
          tax_office: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          iban?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          tax_number?: string | null
          tax_office?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          iban?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          tax_number?: string | null
          tax_office?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendors_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      account_balances: {
        Row: {
          account_id: string | null
          balance: number | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          balance?: never
        }
        Update: {
          account_id?: string | null
          balance?: never
        }
        Relationships: []
      }
      client_service_current_prices: {
        Row: {
          account_kind: string | null
          amount: number | null
          amount_includes_vat: boolean | null
          client_service_id: string | null
          currency: string | null
          price_id: string | null
          valid_from: string | null
          vat_rate: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "client_service_prices_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_service_statuses"
            referencedColumns: ["client_service_id"]
          },
          {
            foreignKeyName: "client_service_prices_client_service_id_fkey"
            columns: ["client_service_id"]
            isOneToOne: false
            referencedRelation: "client_services"
            referencedColumns: ["id"]
          },
        ]
      }
      client_service_statuses: {
        Row: {
          client_service_id: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          client_service_id?: string | null
          status?: never
        }
        Update: {
          client_service_id?: string | null
          status?: never
        }
        Relationships: []
      }
      expense_monthly_totals: {
        Row: {
          account_kind: string | null
          category_id: string | null
          entry_count: number | null
          month: string | null
          recurring_template_id: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_recurring_template_id_fkey"
            columns: ["recurring_template_id"]
            isOneToOne: false
            referencedRelation: "recurring_expense_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_totals: {
        Row: {
          gross_amount: number | null
          invoice_id: string | null
          net_amount: number | null
          vat_amount: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      ledger_monthly_totals: {
        Row: {
          account_kind: string | null
          entry_type: string | null
          month: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      offer_statuses: {
        Row: {
          offer_id: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          offer_id?: string | null
          status?: never
        }
        Update: {
          offer_id?: string | null
          status?: never
        }
        Relationships: []
      }
      payment_balances: {
        Row: {
          allocated_amount: number | null
          payment_id: string | null
          unallocated_amount: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      payroll_entry_balances: {
        Row: {
          paid_amount: number | null
          payroll_entry_id: string | null
          remaining_amount: number | null
          status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      profit_distribution_balances: {
        Row: {
          paid_amount: number | null
          profit_distribution_id: string | null
          remaining_amount: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      receivable_balances: {
        Row: {
          allocated_amount: number | null
          gross_amount: number | null
          receivable_id: string | null
          remaining_amount: number | null
          status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      vendor_accrual_balances: {
        Row: {
          paid_amount: number | null
          remaining_amount: number | null
          status: string | null
          vendor_accrual_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      close_period: { Args: { p_month: string }; Returns: Json }
      convert_offer: {
        Args: {
          p_offer_id: string
          p_revision_id: string
          p_start_date: string
        }
        Returns: Json
      }
      convert_receivable_kind: {
        Args: { p_receivable_id: string }
        Returns: Json
      }
      generate_payroll: { Args: { p_month: string }; Returns: Json }
      generate_receivables: { Args: { p_month: string }; Returns: Json }
      generate_recurring_tasks: { Args: { p_month: string }; Returns: Json }
      generate_vendor_accruals: { Args: { p_month: string }; Returns: Json }
      integration_secret_cipher: { Args: { p_key: string }; Returns: string }
      notify_mentions: {
        Args: { p_comment_id: string; p_profile_ids: string[] }
        Returns: number
      }
      portal_login_finish: {
        Args: { p_account_id: string; p_ok: boolean; p_token_hash: string }
        Returns: boolean
      }
      portal_login_lookup: {
        Args: { p_username: string }
        Returns: {
          account_id: string
          locked: boolean
          password_hash: string
        }[]
      }
      portal_logout: { Args: { p_token: string }; Returns: undefined }
      portal_view: { Args: { p_token: string }; Returns: Json }
      preview_period_close: { Args: { p_month: string }; Returns: Json }
      reopen_period: {
        Args: { p_month: string; p_reason: string }
        Returns: undefined
      }
      reveal_credential: { Args: { p_id: string }; Returns: string }
      set_partner_shares: {
        Args: { p_shares: Json; p_valid_from: string }
        Returns: undefined
      }
      stop_task_timer: { Args: { p_timer_id: string }; Returns: number }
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
