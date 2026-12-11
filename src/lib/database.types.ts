// Supabase şemasının TypeScript karşılığı.
// Şema değişince yeniden üretin: npx supabase gen types typescript --project-id <id> > src/lib/database.types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = 'PERSONEL' | 'YONETICI';
export type MovementType = 'IN' | 'OUT';
export type TobaccoType = 'CHOPPED' | 'LEAF';
export type AmountUnit = 'L' | 'KG';
export type AromaActionType = 'CREATED' | 'USED' | 'RESTOCKED';

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          role: UserRole;
          is_active: boolean;
          must_change_password: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      tobacco_transactions: {
        Row: {
          id: string;
          movement_type: MovementType;
          tobacco_type: TobaccoType;
          amount_kg: number;
          transaction_date: string;
          receiver_name: string;
          signature_path: string;
          note: string | null;
          created_by: string;
          created_at: string;
          client_id: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      aromas: {
        Row: {
          id: string;
          name: string;
          initial_amount: number;
          remaining_amount: number;
          unit: AmountUnit;
          is_archived: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      aroma_logs: {
        Row: {
          id: string;
          aroma_id: string;
          action_type: AromaActionType;
          amount: number;
          remaining_after: number;
          action_date: string;
          user_name: string;
          signature_path: string;
          created_by: string;
          created_at: string;
          client_id: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      tobacco_stock: {
        Row: {
          tobacco_type: TobaccoType;
          total_in_kg: number;
          total_out_kg: number;
          net_kg: number;
          movement_count: number;
          last_movement_at: string | null;
        };
        Relationships: [];
      };
      activity_feed: {
        Row: {
          id: string;
          kind: 'TOBACCO' | 'AROMA';
          action: MovementType | AromaActionType;
          subject_code: string;
          subject: string;
          amount: number;
          unit: AmountUnit;
          remaining_after: number | null;
          occurred_at: string;
          actor_name: string;
          signature_path: string;
          created_by: string;
          created_at: string;
        };
        Relationships: [];
      };
    };
    Functions: {
      record_tobacco_transaction: {
        Args: {
          p_movement_type: MovementType;
          p_tobacco_type: TobaccoType;
          p_amount_kg: number;
          p_transaction_date: string;
          p_receiver_name: string;
          p_signature_path: string;
          p_note?: string | null;
          p_client_id?: string | null;
        };
        Returns: Database['public']['Tables']['tobacco_transactions']['Row'];
      };
      create_aroma: {
        Args: {
          p_name: string;
          p_initial_amount: number;
          p_unit: AmountUnit;
          p_action_date: string;
          p_user_name: string;
          p_signature_path: string;
          p_client_id?: string | null;
        };
        Returns: Database['public']['Tables']['aromas']['Row'];
      };
      record_aroma_usage: {
        Args: {
          p_aroma_id: string;
          p_used_amount: number;
          p_action_date: string;
          p_user_name: string;
          p_signature_path: string;
          p_client_id?: string | null;
        };
        Returns: Database['public']['Tables']['aroma_logs']['Row'];
      };
      restock_aroma: {
        Args: {
          p_aroma_id: string;
          p_added_amount: number;
          p_action_date: string;
          p_user_name: string;
          p_signature_path: string;
          p_client_id?: string | null;
        };
        Returns: Database['public']['Tables']['aroma_logs']['Row'];
      };
      set_aroma_archived: {
        Args: { p_aroma_id: string; p_archived: boolean };
        Returns: Database['public']['Tables']['aromas']['Row'];
      };
      mark_password_changed: { Args: Record<PropertyKey, never>; Returns: undefined };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_active_user: { Args: Record<PropertyKey, never>; Returns: boolean };
    };
    Enums: {
      user_role: UserRole;
      movement_type: MovementType;
      tobacco_type: TobaccoType;
      amount_unit: AmountUnit;
      aroma_action_type: AromaActionType;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type T = Database['public']['Tables'];
type V = Database['public']['Views'];
export type AppUser = T['users']['Row'];
export type TobaccoTransaction = T['tobacco_transactions']['Row'];
export type Aroma = T['aromas']['Row'];
export type AromaLog = T['aroma_logs']['Row'];
export type TobaccoStock = V['tobacco_stock']['Row'];
export type ActivityItem = V['activity_feed']['Row'];
