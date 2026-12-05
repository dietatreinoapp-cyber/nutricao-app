import { supabase } from "@/integrations/supabase/client";
import { dietStatus } from "./diet-validity";

export const dietForDateQuery = (date: Date) => ({
  queryKey: ["my-diet", date.toDateString()],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("diets")
      .select("*, meals(*, meal_items(*, foods(*)), meal_snack_options(id, variation_index, custom_items, snack_options(id, name, preparation, notes, snack_option_items(id, food_id, grams, position, foods(*)))))")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const weekday = date.getDay();
    const valid = data.filter((d) => dietStatus(d, date) === "ativo");
    const today = valid.filter((d) => (d.days_of_week ?? []).includes(weekday));
    return (today.length ? today : valid).map((diet) => {
      const all = diet.meals ?? [];
      const meals = all
        .filter((m) => !m.parent_meal_id)
        .map((m) => ({ ...m, options: all.filter((o) => o.parent_meal_id === m.id).sort((a, b) => a.position - b.position) }));
      return { ...diet, meals };
    });
  },
});

export const myDietQuery = dietForDateQuery(new Date());
