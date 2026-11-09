/**
 * Placeholder Supabase schema for IronMacro.
 *
 * Replace this file after applying supabase/migrations/*_fitness_platform.sql:
 *   pnpm --filter @ironmacro/db gen:types
 *
 * That command overwrites this module with the output of
 * `supabase gen types typescript`. Keep the `Database` export name so
 * `createSupabaseClient` stays typed.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database["public"];
type PublicTablesAndViews = PublicSchema["Tables"] & PublicSchema["Views"];

export type Tables<TableName extends keyof PublicTablesAndViews> =
  PublicTablesAndViews[TableName] extends { Row: infer Row } ? Row : never;

export type TablesInsert<TableName extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][TableName] extends { Insert: infer Insert }
    ? Insert
    : never;

export type TablesUpdate<TableName extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][TableName] extends { Update: infer Update }
    ? Update
    : never;

export type Enums<EnumName extends keyof PublicSchema["Enums"]> =
  PublicSchema["Enums"][EnumName];
