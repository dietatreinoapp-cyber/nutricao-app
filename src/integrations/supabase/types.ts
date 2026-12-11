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
      assessment_reports: {
        Row: {
          assessment_a: string
          assessment_b: string
          created_at: string
          created_by: string | null
          id: string
          opinion: string
          patient_id: string
        }
        Insert: {
          assessment_a: string
          assessment_b: string
          created_at?: string
          created_by?: string | null
          id?: string
          opinion?: string
          patient_id: string
        }
        Update: {
          assessment_a?: string
          assessment_b?: string
          created_at?: string
          created_by?: string | null
          id?: string
          opinion?: string
          patient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_reports_assessment_a_fkey"
            columns: ["assessment_a"]
            isOneToOne: false
            referencedRelation: "physical_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_reports_assessment_b_fkey"
            columns: ["assessment_b"]
            isOneToOne: false
            referencedRelation: "physical_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_reports_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_professionals: {
        Row: {
          active: boolean
          created_at: string
          email: string
          full_name: string | null
          invited_by: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          full_name?: string | null
          invited_by?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          full_name?: string | null
          invited_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      consultancy_finance_settings: {
        Row: {
          created_at: string
          monthly_goal: number
          professional_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          monthly_goal?: number
          professional_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          monthly_goal?: number
          professional_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      consultancy_weeks: {
        Row: {
          block_name: string | null
          cardio_goal_min: number | null
          created_at: string
          created_by: string | null
          general_notes: string | null
          id: string
          nutrition_notes: string | null
          patient_id: string
          target_weight_kg: number | null
          training_phase: string | null
          training_split: string | null
          updated_at: string
          week_number: number
        }
        Insert: {
          block_name?: string | null
          cardio_goal_min?: number | null
          created_at?: string
          created_by?: string | null
          general_notes?: string | null
          id?: string
          nutrition_notes?: string | null
          patient_id: string
          target_weight_kg?: number | null
          training_phase?: string | null
          training_split?: string | null
          updated_at?: string
          week_number: number
        }
        Update: {
          block_name?: string | null
          cardio_goal_min?: number | null
          created_at?: string
          created_by?: string | null
          general_notes?: string | null
          id?: string
          nutrition_notes?: string | null
          patient_id?: string
          target_weight_kg?: number | null
          training_phase?: string | null
          training_split?: string | null
          updated_at?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "consultancy_weeks_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_journal: {
        Row: {
          created_at: string
          id: string
          log_date: string
          notes: string | null
          patient_id: string
          updated_at: string
          water_goal_ml: number
          water_ml: number
        }
        Insert: {
          created_at?: string
          id?: string
          log_date: string
          notes?: string | null
          patient_id: string
          updated_at?: string
          water_goal_ml?: number
          water_ml?: number
        }
        Update: {
          created_at?: string
          id?: string
          log_date?: string
          notes?: string | null
          patient_id?: string
          updated_at?: string
          water_goal_ml?: number
          water_ml?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_journal_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_meal_logs: {
        Row: {
          carbs: number
          created_at: string
          fat: number
          fiber: number
          id: string
          items: Json
          kcal: number
          log_date: string
          meal_id: string | null
          meal_name: string
          patient_id: string
          protein: number
          source: string
          updated_at: string
        }
        Insert: {
          carbs?: number
          created_at?: string
          fat?: number
          fiber?: number
          id?: string
          items?: Json
          kcal?: number
          log_date: string
          meal_id?: string | null
          meal_name: string
          patient_id: string
          protein?: number
          source?: string
          updated_at?: string
        }
        Update: {
          carbs?: number
          created_at?: string
          fat?: number
          fiber?: number
          id?: string
          items?: Json
          kcal?: number
          log_date?: string
          meal_id?: string | null
          meal_name?: string
          patient_id?: string
          protein?: number
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_meal_logs_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_notes: {
        Row: {
          content: string
          created_at: string
          id: string
          log_date: string
          patient_id: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          log_date: string
          patient_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          log_date?: string
          patient_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_notes_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      diets: {
        Row: {
          calorie_adjustment_kcal: number | null
          created_at: string
          days_of_week: number[]
          end_date: string | null
          free_meal: string | null
          geb_kcal: number | null
          general_guidelines: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          patient_id: string
          patient_weight_kg: number | null
          professional_id: string
          published_at: string | null
          start_date: string | null
          strategy: string | null
          supplements: string | null
          target_carbs: number | null
          target_fat: number | null
          target_fiber: number | null
          target_kcal: number | null
          target_protein: number | null
          updated_at: string
          water_intake: string | null
          weight_corrected: boolean
        }
        Insert: {
          calorie_adjustment_kcal?: number | null
          created_at?: string
          days_of_week?: number[]
          end_date?: string | null
          free_meal?: string | null
          geb_kcal?: number | null
          general_guidelines?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          patient_id: string
          patient_weight_kg?: number | null
          professional_id: string
          published_at?: string | null
          start_date?: string | null
          strategy?: string | null
          supplements?: string | null
          target_carbs?: number | null
          target_fat?: number | null
          target_fiber?: number | null
          target_kcal?: number | null
          target_protein?: number | null
          updated_at?: string
          water_intake?: string | null
          weight_corrected?: boolean
        }
        Update: {
          calorie_adjustment_kcal?: number | null
          created_at?: string
          days_of_week?: number[]
          end_date?: string | null
          free_meal?: string | null
          geb_kcal?: number | null
          general_guidelines?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          patient_id?: string
          patient_weight_kg?: number | null
          professional_id?: string
          published_at?: string | null
          start_date?: string | null
          strategy?: string | null
          supplements?: string | null
          target_carbs?: number | null
          target_fat?: number | null
          target_fiber?: number | null
          target_kcal?: number | null
          target_protein?: number | null
          updated_at?: string
          water_intake?: string | null
          weight_corrected?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "diets_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      foods: {
        Row: {
          carbs: number
          created_at: string
          created_by: string | null
          fat: number
          fiber: number
          id: string
          kcal: number
          name: string
          protein: number
          updated_at: string
        }
        Insert: {
          carbs?: number
          created_at?: string
          created_by?: string | null
          fat?: number
          fiber?: number
          id?: string
          kcal?: number
          name: string
          protein?: number
          updated_at?: string
        }
        Update: {
          carbs?: number
          created_at?: string
          created_by?: string | null
          fat?: number
          fiber?: number
          id?: string
          kcal?: number
          name?: string
          protein?: number
          updated_at?: string
        }
        Relationships: []
      }
      leads: {
        Row: {
          converted_patient_id: string | null
          created_at: string
          created_by: string | null
          full_name: string
          id: string
          interest: string | null
          next_contact_date: string | null
          notes: string | null
          referred_by: string | null
          source: string
          status: string
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          converted_patient_id?: string | null
          created_at?: string
          created_by?: string | null
          full_name: string
          id?: string
          interest?: string | null
          next_contact_date?: string | null
          notes?: string | null
          referred_by?: string | null
          source?: string
          status?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          converted_patient_id?: string | null
          created_at?: string
          created_by?: string | null
          full_name?: string
          id?: string
          interest?: string | null
          next_contact_date?: string | null
          notes?: string | null
          referred_by?: string | null
          source?: string
          status?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_converted_patient_id_fkey"
            columns: ["converted_patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_items: {
        Row: {
          created_at: string
          food_id: string
          grams: number
          group_key: string | null
          id: string
          meal_id: string
          notes: string | null
          position: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          food_id: string
          grams?: number
          group_key?: string | null
          id?: string
          meal_id: string
          notes?: string | null
          position?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          food_id?: string
          grams?: number
          group_key?: string | null
          id?: string
          meal_id?: string
          notes?: string | null
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_items_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_snack_options: {
        Row: {
          created_at: string
          custom_items: Json | null
          id: string
          meal_id: string
          snack_id: string
          variation_index: number | null
        }
        Insert: {
          created_at?: string
          custom_items?: Json | null
          id?: string
          meal_id: string
          snack_id: string
          variation_index?: number | null
        }
        Update: {
          created_at?: string
          custom_items?: Json | null
          id?: string
          meal_id?: string
          snack_id?: string
          variation_index?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "meal_snack_options_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_snack_options_snack_id_fkey"
            columns: ["snack_id"]
            isOneToOne: false
            referencedRelation: "snack_options"
            referencedColumns: ["id"]
          },
        ]
      }
      meals: {
        Row: {
          created_at: string
          diet_id: string
          id: string
          name: string
          notes: string | null
          parent_meal_id: string | null
          position: number
          time_of_day: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          diet_id: string
          id?: string
          name: string
          notes?: string | null
          parent_meal_id?: string | null
          position?: number
          time_of_day?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          diet_id?: string
          id?: string
          name?: string
          notes?: string | null
          parent_meal_id?: string | null
          position?: number
          time_of_day?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meals_diet_id_fkey"
            columns: ["diet_id"]
            isOneToOne: false
            referencedRelation: "diets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meals_parent_meal_id_fkey"
            columns: ["parent_meal_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_charges: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          installment_number: number
          installments_total: number
          is_manual: boolean
          method: string
          notes: string | null
          paid_on: string | null
          patient_id: string
          plan_id: string | null
          snoozed_until: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          installment_number?: number
          installments_total?: number
          is_manual?: boolean
          method?: string
          notes?: string | null
          paid_on?: string | null
          patient_id: string
          plan_id?: string | null
          snoozed_until?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          installment_number?: number
          installments_total?: number
          is_manual?: boolean
          method?: string
          notes?: string | null
          paid_on?: string | null
          patient_id?: string
          plan_id?: string | null
          snoozed_until?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_charges_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_charges_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "patient_financial_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_diary_guidelines: {
        Row: {
          body: string
          category: string
          created_at: string
          id: string
          patient_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          body: string
          category: string
          created_at?: string
          id?: string
          patient_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          id?: string
          patient_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_diary_guidelines_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_diary_metas: {
        Row: {
          body: string
          category: string
          created_at: string
          id: string
          patient_id: string
          period: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          body: string
          category: string
          created_at?: string
          id?: string
          patient_id: string
          period: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          id?: string
          patient_id?: string
          period?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_diary_metas_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_financial_plans: {
        Row: {
          created_at: string
          end_date: string
          id: string
          installments: number
          name: string
          notes: string | null
          patient_id: string
          payment_method: string
          service_type: string
          start_date: string
          total_amount: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          installments?: number
          name?: string
          notes?: string | null
          patient_id: string
          payment_method?: string
          service_type?: string
          start_date: string
          total_amount: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          installments?: number
          name?: string
          notes?: string | null
          patient_id?: string
          payment_method?: string
          service_type?: string
          start_date?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_financial_plans_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_meal_options: {
        Row: {
          created_at: string
          id: string
          items: Json
          meal_id: string
          name: string
          patient_id: string
          position: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          items?: Json
          meal_id: string
          name: string
          patient_id: string
          position?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          items?: Json
          meal_id?: string
          name?: string
          patient_id?: string
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_meal_options_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_meal_options_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_monitoring: {
        Row: {
          patient_id: string
          pinned: boolean
          private_notes: string | null
          sort_order: number
          tags: string[]
          tasks: Json
          training_cycle_start: string | null
          training_cycle_weeks: number | null
          training_weekly_target: number
          updated_at: string
        }
        Insert: {
          patient_id: string
          pinned?: boolean
          private_notes?: string | null
          sort_order?: number
          tags?: string[]
          tasks?: Json
          training_cycle_start?: string | null
          training_cycle_weeks?: number | null
          training_weekly_target?: number
          updated_at?: string
        }
        Update: {
          patient_id?: string
          pinned?: boolean
          private_notes?: string | null
          sort_order?: number
          tags?: string[]
          tasks?: Json
          training_cycle_start?: string | null
          training_cycle_weeks?: number | null
          training_weekly_target?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_monitoring_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: true
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_notifications: {
        Row: {
          available_at: string
          created_at: string
          diet_id: string | null
          event_key: string
          id: string
          kind: string
          message: string
          patient_id: string
          pushed_at: string | null
          read_at: string | null
          resolved_at: string | null
          title: string
          updated_at: string
          week_date: string | null
        }
        Insert: {
          available_at?: string
          created_at?: string
          diet_id?: string | null
          event_key: string
          id?: string
          kind: string
          message: string
          patient_id: string
          pushed_at?: string | null
          read_at?: string | null
          resolved_at?: string | null
          title: string
          updated_at?: string
          week_date?: string | null
        }
        Update: {
          available_at?: string
          created_at?: string
          diet_id?: string | null
          event_key?: string
          id?: string
          kind?: string
          message?: string
          patient_id?: string
          pushed_at?: string | null
          read_at?: string | null
          resolved_at?: string | null
          title?: string
          updated_at?: string
          week_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_notifications_diet_id_fkey"
            columns: ["diet_id"]
            isOneToOne: false
            referencedRelation: "diets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_notifications_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_reminders: {
        Row: {
          created_at: string
          created_by: string | null
          dismissed_on: string | null
          id: string
          message: string
          patient_id: string
          repeat_days: number | null
          show_on: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          dismissed_on?: string | null
          id?: string
          message: string
          patient_id: string
          repeat_days?: number | null
          show_on?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dismissed_on?: string | null
          id?: string
          message?: string
          patient_id?: string
          repeat_days?: number | null
          show_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_reminders_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          access_blocked: boolean
          activity_level: string
          age: number | null
          billing_cycle: string
          birth_date: string | null
          body_fat_pct: number | null
          can_register_recipes: boolean
          churn_note: string | null
          churn_reasons: string[]
          comorbidities: string | null
          created_at: string
          daily_water_goal_ml: number | null
          email: string | null
          feedback_15d_date: string | null
          feedback_30d_date: string | null
          full_name: string
          goal: string | null
          height_cm: number | null
          id: string
          installments: number
          notes: string | null
          payment_due_date: string | null
          payment_method: string
          plan_end_date: string | null
          plan_price: number | null
          plan_start_date: string | null
          professional_id: string
          service_type: string
          sex: string | null
          updated_at: string
          user_id: string | null
          water_guidelines: string | null
          weight_goal_end_date: string | null
          weight_goal_start_date: string | null
          weight_goal_start_kg: number | null
          weight_goal_target_kg: number | null
          weight_goal_weekly_kg: number | null
          weight_kg: number | null
          whatsapp: string | null
        }
        Insert: {
          access_blocked?: boolean
          activity_level?: string
          age?: number | null
          billing_cycle?: string
          birth_date?: string | null
          body_fat_pct?: number | null
          can_register_recipes?: boolean
          churn_note?: string | null
          churn_reasons?: string[]
          comorbidities?: string | null
          created_at?: string
          daily_water_goal_ml?: number | null
          email?: string | null
          feedback_15d_date?: string | null
          feedback_30d_date?: string | null
          full_name: string
          goal?: string | null
          height_cm?: number | null
          id?: string
          installments?: number
          notes?: string | null
          payment_due_date?: string | null
          payment_method?: string
          plan_end_date?: string | null
          plan_price?: number | null
          plan_start_date?: string | null
          professional_id: string
          service_type?: string
          sex?: string | null
          updated_at?: string
          user_id?: string | null
          water_guidelines?: string | null
          weight_goal_end_date?: string | null
          weight_goal_start_date?: string | null
          weight_goal_start_kg?: number | null
          weight_goal_target_kg?: number | null
          weight_goal_weekly_kg?: number | null
          weight_kg?: number | null
          whatsapp?: string | null
        }
        Update: {
          access_blocked?: boolean
          activity_level?: string
          age?: number | null
          billing_cycle?: string
          birth_date?: string | null
          body_fat_pct?: number | null
          can_register_recipes?: boolean
          churn_note?: string | null
          churn_reasons?: string[]
          comorbidities?: string | null
          created_at?: string
          daily_water_goal_ml?: number | null
          email?: string | null
          feedback_15d_date?: string | null
          feedback_30d_date?: string | null
          full_name?: string
          goal?: string | null
          height_cm?: number | null
          id?: string
          installments?: number
          notes?: string | null
          payment_due_date?: string | null
          payment_method?: string
          plan_end_date?: string | null
          plan_price?: number | null
          plan_start_date?: string | null
          professional_id?: string
          service_type?: string
          sex?: string | null
          updated_at?: string
          user_id?: string | null
          water_guidelines?: string | null
          weight_goal_end_date?: string | null
          weight_goal_start_date?: string | null
          weight_goal_start_kg?: number | null
          weight_goal_target_kg?: number | null
          weight_goal_weekly_kg?: number | null
          weight_kg?: number | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      physical_assessments: {
        Row: {
          assessed_on: string
          body_fat_pct: number | null
          circumferences: Json
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          patient_id: string
          photos: string[]
          skinfolds: Json
          updated_at: string
          weight_kg: number | null
        }
        Insert: {
          assessed_on?: string
          body_fat_pct?: number | null
          circumferences?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          patient_id: string
          photos?: string[]
          skinfolds?: Json
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          assessed_on?: string
          body_fat_pct?: number | null
          circumferences?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          patient_id?: string
          photos?: string[]
          skinfolds?: Json
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "physical_assessments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      professional_notifications: {
        Row: {
          created_at: string
          id: string
          kind: string
          message: string
          patient_id: string | null
          professional_id: string
          pushed_at: string | null
          read_at: string | null
          title: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind: string
          message: string
          patient_id?: string | null
          professional_id: string
          pushed_at?: string | null
          read_at?: string | null
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          message?: string
          patient_id?: string | null
          professional_id?: string
          pushed_at?: string | null
          read_at?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "professional_notifications_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          patient_id: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          patient_id?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          patient_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_suggestions: {
        Row: {
          created_at: string
          id: string
          items: Json
          name: string
          patient_id: string
          preparation: string | null
          professional_id: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          items?: Json
          name: string
          patient_id: string
          preparation?: string | null
          professional_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          items?: Json
          name?: string
          patient_id?: string
          preparation?: string | null
          professional_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_suggestions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      renewal_forecasts: {
        Row: {
          amount: number
          created_at: string
          expected_month: string
          id: string
          notes: string | null
          patient_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          expected_month: string
          id?: string
          notes?: string | null
          patient_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          expected_month?: string
          id?: string
          notes?: string | null
          patient_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "renewal_forecasts_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      snack_option_items: {
        Row: {
          created_at: string
          food_id: string
          grams: number
          id: string
          position: number
          snack_id: string
        }
        Insert: {
          created_at?: string
          food_id: string
          grams?: number
          id?: string
          position?: number
          snack_id: string
        }
        Update: {
          created_at?: string
          food_id?: string
          grams?: number
          id?: string
          position?: number
          snack_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "snack_option_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "snack_option_items_snack_id_fkey"
            columns: ["snack_id"]
            isOneToOne: false
            referencedRelation: "snack_options"
            referencedColumns: ["id"]
          },
        ]
      }
      snack_options: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          notes: string | null
          preparation: string | null
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notes?: string | null
          preparation?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notes?: string | null
          preparation?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      weekly_checkins: {
        Row: {
          bowel_consistency: string | null
          bowel_frequency: string | null
          created_at: string
          diet_adherence: string | null
          diet_mode: string
          estimated_daily_kcal: number | null
          feedback: string | null
          hunger_intensity: number | null
          hunger_periods: string[]
          id: string
          patient_id: string
          sleep_hours: string | null
          sleep_quality: string | null
          trains_with_consultancy: boolean | null
          week_date: string
          weight_kg: number | null
        }
        Insert: {
          bowel_consistency?: string | null
          bowel_frequency?: string | null
          created_at?: string
          diet_adherence?: string | null
          diet_mode: string
          estimated_daily_kcal?: number | null
          feedback?: string | null
          hunger_intensity?: number | null
          hunger_periods?: string[]
          id?: string
          patient_id: string
          sleep_hours?: string | null
          sleep_quality?: string | null
          trains_with_consultancy?: boolean | null
          week_date: string
          weight_kg?: number | null
        }
        Update: {
          bowel_consistency?: string | null
          bowel_frequency?: string | null
          created_at?: string
          diet_adherence?: string | null
          diet_mode?: string
          estimated_daily_kcal?: number | null
          feedback?: string | null
          hunger_intensity?: number | null
          hunger_periods?: string[]
          id?: string
          patient_id?: string
          sleep_hours?: string | null
          sleep_quality?: string | null
          trains_with_consultancy?: boolean | null
          week_date?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "weekly_checkins_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      weight_logs: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          logged_on: string
          patient_id: string
          weight_kg: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          logged_on?: string
          patient_id: string
          weight_kg: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          logged_on?: string
          patient_id?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "weight_logs_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_logs: {
        Row: {
          activity: string
          created_at: string
          details: Json | null
          external_id: string | null
          id: string
          kcal: number
          log_date: string
          met: number
          minutes: number
          patient_id: string
          source: string
          weight_kg: number
        }
        Insert: {
          activity: string
          created_at?: string
          details?: Json | null
          external_id?: string | null
          id?: string
          kcal: number
          log_date: string
          met: number
          minutes: number
          patient_id: string
          source?: string
          weight_kg: number
        }
        Update: {
          activity?: string
          created_at?: string
          details?: Json | null
          external_id?: string | null
          id?: string
          kcal?: number
          log_date?: string
          met?: number
          minutes?: number
          patient_id?: string
          source?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_logs_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_access_patient: { Args: { _patient_id: string }; Returns: boolean }
      can_view_diet: { Args: { _diet_id: string }; Returns: boolean }
      defer_weekly_checkin: {
        Args: { _patient_id: string; _week_date: string }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_platform_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      owns_diet: { Args: { _diet_id: string }; Returns: boolean }
      sync_professional_role: {
        Args: { _active: boolean; _email: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "professional" | "student"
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
    Enums: {
      app_role: ["professional", "student"],
    },
  },
} as const
