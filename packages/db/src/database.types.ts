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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      body_measurements: {
        Row: {
          body_fat_pct: number | null
          bodyweight: number | null
          chest: number | null
          created_at: string
          id: number
          left_arm: number | null
          left_calf: number | null
          left_thigh: number | null
          measured_on: string
          neck: number | null
          notes: string | null
          profile_id: string
          right_arm: number | null
          right_calf: number | null
          right_thigh: number | null
          shoulders: number | null
          updated_at: string
          waist: number | null
        }
        ComputedFields: never
        Insert: {
          body_fat_pct?: number | null
          bodyweight?: number | null
          chest?: number | null
          created_at?: string
          id?: never
          left_arm?: number | null
          left_calf?: number | null
          left_thigh?: number | null
          measured_on: string
          neck?: number | null
          notes?: string | null
          profile_id: string
          right_arm?: number | null
          right_calf?: number | null
          right_thigh?: number | null
          shoulders?: number | null
          updated_at?: string
          waist?: number | null
        }
        Update: {
          body_fat_pct?: number | null
          bodyweight?: number | null
          chest?: number | null
          created_at?: string
          id?: never
          left_arm?: number | null
          left_calf?: number | null
          left_thigh?: number | null
          measured_on?: string
          neck?: number | null
          notes?: string | null
          profile_id?: string
          right_arm?: number | null
          right_calf?: number | null
          right_thigh?: number | null
          shoulders?: number | null
          updated_at?: string
          waist?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "body_measurements_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_supplements: {
        Row: {
          created_at: string
          id: number
          notes: string | null
          profile_id: string
          servings: number
          supplement_id: number
          taken: boolean
          taken_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          notes?: string | null
          profile_id: string
          servings?: number
          supplement_id: number
          taken?: boolean
          taken_on: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: never
          notes?: string | null
          profile_id?: string
          servings?: number
          supplement_id?: number
          taken?: boolean
          taken_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_supplements_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_supplements_supplement_id_fkey"
            columns: ["supplement_id"]
            isOneToOne: false
            referencedRelation: "master_supplements"
            referencedColumns: ["id"]
          },
        ]
      }
      grocery_list_items: {
        Row: {
          aisle: string
          checked: boolean
          created_at: string
          display_quantity: string
          food_id: number | null
          id: number
          list_id: number
          metric_unit: string
          name: string
          pantry_metric: number
          profile_id: string
          quantity_metric: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aisle: string
          checked?: boolean
          created_at?: string
          display_quantity: string
          food_id?: number | null
          id?: never
          list_id: number
          metric_unit: string
          name: string
          pantry_metric?: number
          profile_id: string
          quantity_metric: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          aisle?: string
          checked?: boolean
          created_at?: string
          display_quantity?: string
          food_id?: number | null
          id?: never
          list_id?: number
          metric_unit?: string
          name?: string
          pantry_metric?: number
          profile_id?: string
          quantity_metric?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "grocery_list_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "master_foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grocery_list_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "grocery_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grocery_list_items_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      grocery_lists: {
        Row: {
          created_at: string
          id: number
          profile_id: string
          title: string
          updated_at: string
          week_start: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          profile_id: string
          title?: string
          updated_at?: string
          week_start?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          profile_id?: string
          title?: string
          updated_at?: string
          week_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grocery_lists_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      master_exercises: {
        Row: {
          aliases: string[]
          created_at: string
          default_rep_max: number
          default_rep_min: number
          description: string | null
          equipment: string | null
          gif_url: string | null
          id: number
          instructions: string | null
          is_unilateral: boolean
          mechanic: string | null
          movement_pattern: string | null
          name: string
          primary_muscles: string[]
          secondary_muscles: string[]
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          created_at?: string
          default_rep_max?: number
          default_rep_min?: number
          description?: string | null
          equipment?: string | null
          gif_url?: string | null
          id?: never
          instructions?: string | null
          is_unilateral?: boolean
          mechanic?: string | null
          movement_pattern?: string | null
          name: string
          primary_muscles?: string[]
          secondary_muscles?: string[]
          slug: string
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          default_rep_max?: number
          default_rep_min?: number
          description?: string | null
          equipment?: string | null
          gif_url?: string | null
          id?: never
          instructions?: string | null
          is_unilateral?: boolean
          mechanic?: string | null
          movement_pattern?: string | null
          name?: string
          primary_muscles?: string[]
          secondary_muscles?: string[]
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      master_foods: {
        Row: {
          barcode: string | null
          brand: string | null
          calories_kcal: number
          carbs_g: number
          created_at: string
          fat_g: number
          fiber_g: number
          id: number
          name: string
          protein_g: number
          search_vector: unknown
          serving_size: number
          serving_unit: string
          slug: string
          sodium_mg: number | null
          sugar_g: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          brand?: string | null
          calories_kcal: number
          carbs_g: number
          created_at?: string
          fat_g: number
          fiber_g?: number
          id?: never
          name: string
          protein_g: number
          search_vector?: never
          serving_size: number
          serving_unit: string
          slug: string
          sodium_mg?: number | null
          sugar_g?: number | null
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          brand?: string | null
          calories_kcal?: number
          carbs_g?: number
          created_at?: string
          fat_g?: number
          fiber_g?: number
          id?: never
          name?: string
          protein_g?: number
          search_vector?: never
          serving_size?: number
          serving_unit?: string
          slug?: string
          sodium_mg?: number | null
          sugar_g?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      master_supplement_nutrients: {
        Row: {
          amount: number
          created_at: string
          id: number
          nutrient_code: string
          supplement_id: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: never
          nutrient_code: string
          supplement_id: number
          unit: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: never
          nutrient_code?: string
          supplement_id?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "master_supplement_nutrients_supplement_id_fkey"
            columns: ["supplement_id"]
            isOneToOne: false
            referencedRelation: "master_supplements"
            referencedColumns: ["id"]
          },
        ]
      }
      master_supplements: {
        Row: {
          brand: string | null
          calories_kcal: number
          carbs_g: number
          created_at: string
          fat_g: number
          form: string | null
          id: number
          name: string
          notes: string | null
          protein_g: number
          serving_size: number
          serving_unit: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          calories_kcal?: number
          carbs_g?: number
          created_at?: string
          fat_g?: number
          form?: string | null
          id?: never
          name: string
          notes?: string | null
          protein_g?: number
          serving_size: number
          serving_unit: string
          slug: string
          updated_at?: string
        }
        Update: {
          brand?: string | null
          calories_kcal?: number
          carbs_g?: number
          created_at?: string
          fat_g?: number
          form?: string | null
          id?: never
          name?: string
          notes?: string | null
          protein_g?: number
          serving_size?: number
          serving_unit?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      meal_logs: {
        Row: {
          calories_kcal: number
          carbs_g: number
          created_at: string
          eaten_at: string | null
          eaten_on: string
          fat_g: number
          fiber_g: number
          food_id: number
          id: number
          meal_slot: string
          notes: string | null
          profile_id: string
          protein_g: number
          recipe_id: number | null
          servings: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calories_kcal: number
          carbs_g: number
          created_at?: string
          eaten_at?: string | null
          eaten_on: string
          fat_g: number
          fiber_g: number
          food_id: number
          id?: never
          meal_slot?: string
          notes?: string | null
          profile_id: string
          protein_g: number
          recipe_id?: number | null
          servings: number
          updated_at?: string
        }
        Update: {
          calories_kcal?: number
          carbs_g?: number
          created_at?: string
          eaten_at?: string | null
          eaten_on?: string
          fat_g?: number
          fiber_g?: number
          food_id?: number
          id?: never
          meal_slot?: string
          notes?: string | null
          profile_id?: string
          protein_g?: number
          recipe_id?: number | null
          servings?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_logs_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "master_foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_logs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_logs_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "user_recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          birth_date: string | null
          body_weight_kg: number | null
          completed_tours: string[]
          created_at: string
          dashboard_layout: NonNullable<Json>
          display_name: string | null
          height_cm: number | null
          id: string
          preferences: NonNullable<Json>
          sex: string | null
          target_rep_max: number
          target_rep_min: number
          timezone: string
          training_focus: string
          unit_system: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          body_weight_kg?: number | null
          completed_tours?: string[]
          created_at?: string
          dashboard_layout?: NonNullable<Json>
          display_name?: string | null
          height_cm?: number | null
          id: string
          preferences?: NonNullable<Json>
          sex?: string | null
          target_rep_max?: number
          target_rep_min?: number
          timezone?: string
          training_focus?: string
          unit_system?: string
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          body_weight_kg?: number | null
          completed_tours?: string[]
          created_at?: string
          dashboard_layout?: NonNullable<Json>
          display_name?: string | null
          height_cm?: number | null
          id?: string
          preferences?: NonNullable<Json>
          sex?: string | null
          target_rep_max?: number
          target_rep_min?: number
          timezone?: string
          training_focus?: string
          unit_system?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_default_supplements: {
        Row: {
          created_at: string
          profile_id: string
          supplement_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          profile_id: string
          supplement_id: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          supplement_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_default_supplements_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_default_supplements_supplement_id_fkey"
            columns: ["supplement_id"]
            isOneToOne: false
            referencedRelation: "master_supplements"
            referencedColumns: ["id"]
          },
        ]
      }
      user_recipes: {
        Row: {
          calories_kcal: number
          carbs_g: number
          created_at: string
          fat_g: number
          fiber_g: number
          id: number
          ingredients: NonNullable<Json>
          is_starter_template: boolean
          name: string
          portions: number
          profile_id: string
          protein_g: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calories_kcal: number
          carbs_g: number
          created_at?: string
          fat_g: number
          fiber_g: number
          id?: never
          ingredients: NonNullable<Json>
          is_starter_template?: boolean
          name: string
          portions?: number
          profile_id: string
          protein_g: number
          updated_at?: string
        }
        Update: {
          calories_kcal?: number
          carbs_g?: number
          created_at?: string
          fat_g?: number
          fiber_g?: number
          id?: never
          ingredients?: NonNullable<Json>
          is_starter_template?: boolean
          name?: string
          portions?: number
          profile_id?: string
          protein_g?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_recipes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_stack_settings: {
        Row: {
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          profile_id: string
          updated_at?: string
        }
        Update: {
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_stack_settings_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_logs: {
        Row: {
          created_at: string
          ended_at: string | null
          id: number
          notes: string | null
          performed_on: string
          profile_id: string
          started_at: string | null
          template_id: number | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          id?: never
          notes?: string | null
          performed_on: string
          profile_id: string
          started_at?: string | null
          template_id?: number | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          id?: never
          notes?: string | null
          performed_on?: string
          profile_id?: string
          started_at?: string | null
          template_id?: number | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_logs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_logs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sets: {
        Row: {
          created_at: string
          id: number
          is_pr: boolean
          master_exercise_id: number
          notes: string | null
          pr_type: string | null
          profile_id: string
          reps: number
          reps_in_reserve: number | null
          rest_seconds: number | null
          rpe: number | null
          set_kind: string
          set_number: number
          tonnage_kg: number | null
          updated_at: string
          weight_kg: number
          workout_log_id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          is_pr?: boolean
          master_exercise_id: number
          notes?: string | null
          pr_type?: string | null
          profile_id: string
          reps: number
          reps_in_reserve?: number | null
          rest_seconds?: number | null
          rpe?: number | null
          set_kind?: string
          set_number: number
          tonnage_kg?: never
          updated_at?: string
          weight_kg?: number
          workout_log_id: number
        }
        Update: {
          created_at?: string
          id?: never
          is_pr?: boolean
          master_exercise_id?: number
          notes?: string | null
          pr_type?: string | null
          profile_id?: string
          reps?: number
          reps_in_reserve?: number | null
          rest_seconds?: number | null
          rpe?: number | null
          set_kind?: string
          set_number?: number
          tonnage_kg?: never
          updated_at?: string
          weight_kg?: number
          workout_log_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_log_profile_fkey"
            columns: ["workout_log_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "workout_logs"
            referencedColumns: ["id", "profile_id"]
          },
          {
            foreignKeyName: "workout_sets_master_exercise_id_fkey"
            columns: ["master_exercise_id"]
            isOneToOne: false
            referencedRelation: "master_exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sets_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_templates: {
        Row: {
          created_at: string
          days: Json
          focus: string
          id: number
          is_starter_template: boolean
          name: string
          profile_id: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days: Json
          focus?: string
          id?: never
          is_starter_template?: boolean
          name: string
          profile_id: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          days?: Json
          focus?: string
          id?: never
          is_starter_template?: boolean
          name?: string
          profile_id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_templates_profile_id_fkey"
            columns: ["profile_id"]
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
      [_ in never]: never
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
