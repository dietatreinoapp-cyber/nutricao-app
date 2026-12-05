import { supabase } from "@/integrations/supabase/client";

export type FoodRow = { id: string; name: string; kcal: number; carbs: number; protein: number; fat: number; fiber: number; created_by?: string | null };

/** Loads the whole food dictionary in pages (the API caps each response at 1000 rows). */
export async function fetchAllFoods(columns = "id,name,kcal,carbs,protein,fat,fiber"): Promise<FoodRow[]> {
  const page = 1000;
  const all: FoodRow[] = [];
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase.from("foods").select(columns).order("name").order("id").range(from, from + page - 1);
    if (error) throw error;
    all.push(...((data ?? []) as unknown as FoodRow[]));
    if (!data || data.length < page) break;
  }
  return all;
}
