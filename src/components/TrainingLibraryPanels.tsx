import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { listTrainingAppExercises, listTrainingAppSheets } from "@/lib/training-builder.functions";

const formatDate = (value: string | null) => value ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—";

export function TrainingLibraryPanels({ tab }: { tab: string }) {
  const fetchSheets = useServerFn(listTrainingAppSheets);
  const fetchExercises = useServerFn(listTrainingAppExercises);
  const sheets = useQuery({ queryKey: ["training-app-sheets"], queryFn: () => fetchSheets(), enabled: tab === "fichas" });
  const exercises = useQuery({ queryKey: ["training-app-exercises"], queryFn: () => fetchExercises(), enabled: tab === "biblioteca" });
  const [sheetSearch, setSheetSearch] = useState("");
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [group, setGroup] = useState("");
  const sheetRows = useMemo(() => {
    const q = sheetSearch.trim().toLowerCase();
    return (sheets.data?.sheets ?? []).filter(s => !q || s.name.toLowerCase().includes(q) || (s.student_email ?? "").toLowerCase().includes(q));
  }, [sheets.data, sheetSearch]);
  const groups = useMemo(() => [...new Set((exercises.data?.exercises ?? []).map(e => e.muscle_group || "Outros"))].sort(), [exercises.data]);
  const exerciseRows = useMemo(() => {
    const q = exerciseSearch.trim().toLowerCase();
    return (exercises.data?.exercises ?? []).filter(e => (!group || (e.muscle_group || "Outros") === group) && (!q || e.name.toLowerCase().includes(q)));
  }, [exercises.data, exerciseSearch, group]);

  if (tab === "fichas") return <section className="space-y-4">
    <Header title="Fichas de treino" loading={sheets.isFetching} onRefresh={() => void sheets.refetch()} />
    <SearchBox label="Buscar por ficha ou e-mail do paciente" value={sheetSearch} onChange={setSheetSearch} />
    <State loading={sheets.isLoading} error={sheets.data?.error ?? (sheets.isError ? "Não foi possível carregar as fichas." : null)} empty={!sheetRows.length} emptyText="Nenhuma ficha encontrada." />
    <ul className="grid gap-3 md:grid-cols-2">{sheetRows.map(s => <li key={s.id} className="space-y-2 rounded-lg border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2"><h3 className="truncate font-display">{s.name}</h3><Badge variant={s.active ? "default" : "secondary"}>{s.active ? "Ativa" : "Inativa"}</Badge></div>
      <p className="truncate text-sm text-muted-foreground">{s.student_email ?? "Modelo / sem paciente"}</p>
      <p className="text-xs text-muted-foreground">Validade: {formatDate(s.starts_on)} a {formatDate(s.ends_on)} · Criada em {formatDate(s.created_at)}</p>
      <p className="text-sm">{s.days_summary.map(d => `${d.label}${d.cardio_only ? " (cardio)" : ` (${d.exercises_count})`}`).join(" · ")}</p>
    </li>)}</ul>
  </section>;
  if (tab === "biblioteca") return <section className="space-y-4">
    <Header title="Biblioteca de exercícios" loading={exercises.isFetching} onRefresh={() => void exercises.refetch()} />
    <SearchBox label="Buscar exercício" value={exerciseSearch} onChange={setExerciseSearch} />
    <div className="flex flex-wrap gap-2">{["", ...groups].map(g => <Button key={g || "todos"} size="sm" variant={group === g ? "default" : "outline"} onClick={() => setGroup(g)}>{g || "Todos"}</Button>)}</div>
    <State loading={exercises.isLoading} error={exercises.data?.error ?? (exercises.isError ? "Não foi possível carregar a biblioteca." : null)} empty={!exerciseRows.length} emptyText="Nenhum exercício encontrado." />
    <ul className="divide-y rounded-lg border bg-card">{exerciseRows.map(e => <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5"><span className="truncate">{e.name}</span><Badge variant="outline">{e.muscle_group || "Outros"}</Badge></li>)}</ul>
  </section>;
  return null;
}

function Header({ title, loading, onRefresh }: { title: string; loading: boolean; onRefresh: () => void }) {
  return <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><h2 className="truncate font-display text-xl">{title}</h2><Button variant="outline" size="sm" disabled={loading} onClick={onRefresh}>{loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}Atualizar</Button></div>;
}
function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <div className="relative max-w-md"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label={label} placeholder={label} className="pl-9" value={value} onChange={e => onChange(e.target.value)} /></div>;
}
function State({ loading, error, empty, emptyText }: { loading: boolean; error: string | null; empty: boolean; emptyText: string }) {
  if (loading) return <p className="text-sm text-muted-foreground">Carregando do app de treino…</p>;
  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  return empty ? <p className="text-sm text-muted-foreground">{emptyText}</p> : null;
}
