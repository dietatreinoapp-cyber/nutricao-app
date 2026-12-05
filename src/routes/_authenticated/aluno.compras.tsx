import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ShoppingCart } from "lucide-react";
import { myDietQuery } from "@/lib/student-diet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmt } from "@/lib/nutrition";
import { CATEGORIES, categorize, type Category } from "@/lib/food-tools";

export const Route = createFileRoute("/_authenticated/aluno/compras")({
  head: () => ({ meta: [{ title: "Lista de compras — Caio Correa" }, { name: "description", content: "Itens da sua dieta para comprar, por seção do mercado." }, { property: "og:title", content: "Lista de compras — Caio Correa" }, { property: "og:description", content: "Itens da sua dieta para comprar, por seção do mercado." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Shopping,
});

type Item = { id: string; name: string; grams: number };

function Shopping() {
  const { data: diets } = useQuery(myDietQuery);
  const diet = diets?.[0] ?? null;
  const [days, setDays] = useState("7");
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [perItem, setPerItem] = useState<Record<string, string>>({});
  const [list, setList] = useState<Map<Category, Item[]> | null>(null);

  function generate() {
    const totals = new Map<string, Item>();
    for (const m of diet?.meals ?? [])
      for (const i of m.meal_items) {
        const cur = totals.get(i.food_id) ?? { id: i.food_id, name: i.foods?.name ?? "", grams: 0 };
        cur.grams += Number(i.grams);
        totals.set(i.food_id, cur);
      }
    const groups = new Map<Category, Item[]>();
    for (const it of [...totals.values()].sort((a, b) => a.name.localeCompare(b.name))) {
      const c = categorize(it.name);
      groups.set(c, [...(groups.get(c) ?? []), it]);
    }
    setList(groups);
    setChecked({}); setPerItem({});
  }

  const qty = (g: number, d: string) => {
    const t = g * Number(d);
    return t >= 1000 ? `${fmt(t / 1000, 2)} kg` : `${fmt(t)} g`;
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.3em] text-accent">Planejamento</p>
        <h1 className="text-3xl font-bold">Lista de compras</h1>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={days} onValueChange={(v) => { setDays(v); setPerItem({}); }}>
          <TabsList><TabsTrigger value="1">1 dia</TabsTrigger><TabsTrigger value="7">1 semana</TabsTrigger><TabsTrigger value="30">1 mês</TabsTrigger></TabsList>
        </Tabs>
        <Button onClick={generate} disabled={!diet}><ShoppingCart /> Gerar lista de compras</Button>
      </div>
      {!list ? (
        <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">
          {diet ? "Clique em “Gerar lista de compras” para somar os alimentos da sua dieta." : "Você ainda não tem um plano ativo."}
        </div>
      ) : list.size === 0 ? (
        <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">Seu plano ainda não tem alimentos.</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {CATEGORIES.filter((c) => list.has(c)).map((c) => (
            <section key={c} className="rounded-xl border bg-card">
              <h2 className="border-b px-5 py-3 font-bold">{c}</h2>
              <ul className="divide-y">
                {list.get(c)!.map((it) => (
                  <li key={it.id} className="flex items-center gap-3 px-5 py-3">
                    <Checkbox checked={!!checked[it.id]} onCheckedChange={(v) => setChecked({ ...checked, [it.id]: !!v })} />
                    <span className={checked[it.id] ? "flex-1 text-muted-foreground line-through" : "flex-1"}>{it.name}</span>
                    <select aria-label="Período" className="h-8 rounded-md border bg-background px-1 text-xs" value={perItem[it.id] ?? days} onChange={(e) => setPerItem({ ...perItem, [it.id]: e.target.value })}>
                      <option value="1">1 dia</option><option value="7">1 semana</option><option value="30">1 mês</option>
                    </select>
                    <span className="w-20 text-right font-medium">{qty(it.grams, perItem[it.id] ?? days)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
