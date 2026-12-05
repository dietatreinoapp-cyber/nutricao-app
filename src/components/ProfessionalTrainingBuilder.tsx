import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp, Copy, Dumbbell, Info, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { TRAINING_GROUPS, duplicateTrainingDay, emptyTrainingDay, emptyTrainingDraft, emptyTrainingExercise, mergeGeneratedTraining, type TrainingDay, type TrainingDraft, type TrainingExercise } from "@/lib/training-builder";
import { generateTrainingDraft, publishTrainingSheet } from "@/lib/training-builder.functions";
import { TrainingLibraryPanels } from "@/components/TrainingLibraryPanels";

type Patient = { id: string; full_name: string; email?: string | null };

export function ProfessionalTrainingBuilder({ patients, tab }: { patients: Patient[]; tab: string }) {
  const [draft, setDraft] = useState<TrainingDraft>(emptyTrainingDraft);
  const [dayIndex, setDayIndex] = useState(0);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [rawText, setRawText] = useState("");
  const [preview, setPreview] = useState<TrainingDraft | null>(null);
  const [generationError, setGenerationError] = useState("");
  const runGenerate = useServerFn(generateTrainingDraft);
  const generate = useMutation({
    mutationFn: runGenerate,
    onSuccess: result => { setPreview(result.draft); setGenerationError(result.error ?? ""); },
    onError: () => setGenerationError("Não foi possível gerar a ficha. Confira seu acesso e tente novamente."),
  });
  const [activate, setActivate] = useState(true);
  const queryClient = useQueryClient();
  const runPublish = useServerFn(publishTrainingSheet);
  const publish = useMutation({
    mutationFn: runPublish,
    onSuccess: result => {
      if (!result.ok) { toast.error(result.error ?? "Não foi possível publicar a ficha."); return; }
      toast.success(activate ? "Ficha publicada e ativada no app de treino." : "Ficha salva no app de treino.");
      void queryClient.invalidateQueries({ queryKey: ["training-app-sheets"] });
      setDraft(emptyTrainingDraft()); setDayIndex(0);
    },
    onError: () => toast.error("Não foi possível publicar a ficha. Confira seu acesso e tente novamente."),
  });
  const day = draft.days[dayIndex] ?? draft.days[0];
  const patch = (value: Partial<TrainingDraft>) => setDraft(previous => ({ ...previous, ...value }));
  const patchDay = (value: Partial<TrainingDay>) => setDraft(previous => ({ ...previous, days: previous.days.map((item, i) => i === dayIndex ? { ...item, ...value } : item) }));
  const patchExercise = (id: string, value: Partial<TrainingExercise>) => {
    if (day) patchDay({ exercises: day.exercises.map(item => item.id === id ? { ...item, ...value } : item) });
  };
  const moveExercise = (index: number, direction: number) => {
    if (!day) return;
    const list = [...day.exercises];
    const a = list[index], b = list[index + direction];
    if (!a || !b) return;
    list[index] = b; list[index + direction] = a; patchDay({ exercises: list });
  };
  const prescriptionHint = (ex: TrainingExercise) => {
    const sets = ex.sets.trim() || "—";
    const reps = ex.reps.trim() || "—";
    return `${sets}×${reps}${ex.rir.trim() ? ` · RIR ${ex.rir}` : ""}`;
  };

  return <>
    <div hidden={tab !== "criacao"} className="mx-auto max-w-3xl space-y-6">
      {/* Trainer controls */}
      <section className="space-y-4 rounded-2xl border border-border/60 bg-card p-4 shadow-sm sm:p-5" aria-label="Controles do treinador">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Dumbbell className="size-5 text-primary" />
            <div>
              <p className="font-display text-lg font-semibold leading-none">Criação de treino</p>
              <p className="mt-1 text-xs text-muted-foreground">Rascunho não salvo · mesma visão da ficha do aluno</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button onClick={() => { setGeneratorOpen(true); setPreview(null); setGenerationError(""); }}><Sparkles />Gerar ficha por texto</Button>
            <Button variant="ghost" size="icon" title="Como funciona a geração por texto" aria-label="Como funciona a geração por texto" onClick={() => setHelpOpen(true)}><Info /></Button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paciente">
            <Select value={draft.patientId} onValueChange={value => patch({ patientId: value })}>
              <SelectTrigger aria-label="Paciente"><SelectValue placeholder="Selecione o paciente" /></SelectTrigger>
              <SelectContent>{patients.map(patient => <SelectItem key={patient.id} value={patient.id}>{patient.full_name}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <TextField label="Meta de cardio semanal (minutos)" type="number" value={draft.cardioGoalMinutes} onChange={cardioGoalMinutes => patch({ cardioGoalMinutes })} />
          <TextField label="Início da validade" type="date" value={draft.startsOn} onChange={startsOn => patch({ startsOn })} />
          <TextField label="Fim da validade" type="date" value={draft.endsOn} onChange={endsOn => patch({ endsOn })} />
        </div>
      </section>

      {/* Sheet header — student ficha look */}
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Ficha</p>
        <Input
          aria-label="Nome da ficha"
          className="h-auto border-0 bg-transparent px-0 font-display text-3xl font-semibold shadow-none focus-visible:ring-0"
          placeholder="Nome da ficha"
          value={draft.name}
          onChange={event => patch({ name: event.target.value })}
        />
        {(draft.startsOn || draft.endsOn) && (
          <p className="text-sm text-muted-foreground">
            Validade{draft.startsOn ? ` a partir de ${draft.startsOn}` : ""}{draft.endsOn ? ` até ${draft.endsOn}` : ""}
          </p>
        )}
      </div>

      {/* Weekly cardio meta card */}
      <div className="rounded-lg border border-border/60 bg-card p-4 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Cardio da semana</p>
        <p className="mt-1 font-display text-2xl tabular-nums">{draft.cardioGoalMinutes.trim() || "0"} <span className="text-base font-sans text-muted-foreground">min meta</span></p>
        <p className="mt-1 text-sm text-muted-foreground">O aluno verá o progresso semanal neste card.</p>
      </div>

      {/* Day pills */}
      <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1">
        {draft.days.map((item, i) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setDayIndex(i)}
            className={cn(
              "flex h-14 min-w-16 shrink-0 flex-col items-center justify-center rounded-full border px-4 transition",
              i === dayIndex
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border/60 bg-card text-foreground hover:bg-muted/60",
            )}
          >
            <span className="font-display text-xl leading-none">{item.label || String(i + 1)}</span>
            {item.subtitle ? <span className="mt-0.5 max-w-20 truncate text-[10px] opacity-80">{item.subtitle}</span> : null}
          </button>
        ))}
        <Button
          variant="ghost"
          className="h-14 shrink-0 rounded-full"
          disabled={draft.days.length >= 26}
          onClick={() => { patch({ days: [...draft.days, emptyTrainingDay(draft.days.length)] }); setDayIndex(draft.days.length); }}
        >
          <Plus />Adicionar treino
        </Button>
      </div>

      {day && <section className="space-y-5" aria-label={`Treino ${day.label}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-3">
            <TextField label="Foco do treino" value={day.focus} onChange={focus => patchDay({ focus })} inputClassName="font-display text-2xl font-semibold h-auto border-0 bg-transparent px-0 shadow-none focus-visible:ring-0" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <TextField label="Letra do treino" value={day.label} onChange={label => patchDay({ label })} />
              <TextField label="Título do treino" value={day.title} onChange={title => patchDay({ title })} />
              <TextField label="Descrição curta" value={day.subtitle} onChange={subtitle => patchDay({ subtitle })} />
              <Field label="Dia da semana">
                <Select value={day.weekday} onValueChange={weekday => patchDay({ weekday })}>
                  <SelectTrigger aria-label="Dia da semana"><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>{["Livre", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"].map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <label className="flex items-center gap-2 self-end py-2 text-sm"><Checkbox checked={day.cardioOnly} onCheckedChange={checked => patchDay({ cardioOnly: checked === true })} />Treino somente cardio</label>
            </div>
          </div>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" aria-label="Duplicar treino" title="Duplicar treino" disabled={draft.days.length >= 26} onClick={() => { patch({ days: [...draft.days, duplicateTrainingDay(day, draft.days.length)] }); setDayIndex(draft.days.length); }}><Copy /></Button>
            <Button variant="ghost" size="icon" aria-label="Remover treino" title="Remover treino" disabled={draft.days.length <= 1} onClick={() => { patch({ days: draft.days.filter(item => item.id !== day.id) }); setDayIndex(0); }}><Trash2 /></Button>
          </div>
        </div>

        <div className="space-y-2 border-l-2 border-accent pl-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{day.cardioOnly ? "Cardio" : "Cardio pós-treino"}</p>
          <Textarea aria-label="Orientações do cardio" placeholder="Orientações do cardio" className="min-h-20 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0" value={day.cardioGuidance} onChange={event => patchDay({ cardioGuidance: event.target.value })} />
        </div>

        {!day.cardioOnly && <>
          <div className="mt-2 space-y-4">
            {day.exercises.map((ex, i) => (
              <ExerciseEditCard
                key={ex.id}
                index={i}
                exercise={ex}
                prescription={prescriptionHint(ex)}
                isFirst={i === 0}
                isLast={i === day.exercises.length - 1}
                onChange={value => patchExercise(ex.id, value)}
                onMove={direction => moveExercise(i, direction)}
                onRemove={() => patchDay({ exercises: day.exercises.filter(item => item.id !== ex.id) })}
              />
            ))}
          </div>
          <Button variant="outline" className="w-full sm:w-auto" onClick={() => patchDay({ exercises: [...day.exercises, emptyTrainingExercise()] })}><Plus />Adicionar exercício</Button>
        </>}
      </section>}

      <section className="space-y-3 rounded-2xl border border-border/60 bg-card p-4 shadow-sm sm:p-5">
        <h3 className="font-display text-xl font-semibold">Diretrizes</h3>
        <Field label="Diretrizes gerais da ficha">
          <Textarea aria-label="Diretrizes gerais da ficha" rows={4} value={draft.guidelines} onChange={event => patch({ guidelines: event.target.value })} />
        </Field>
      </section>

      <div className="flex flex-wrap items-center gap-4 border-t pt-5">
        <Button disabled={publish.isPending} onClick={() => publish.mutate({ data: { draft, active: activate } })}>
          {publish.isPending ? <Loader2 className="animate-spin" /> : <Dumbbell />}
          {publish.isPending ? "Publicando…" : "Salvar e publicar ficha"}
        </Button>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={activate} onCheckedChange={checked => setActivate(checked === true)} />
          Ativar para o paciente (substitui a ficha ativa atual)
        </label>
      </div>
      <p className="text-xs text-muted-foreground">A ficha é gravada diretamente no app de treino. O paciente precisa ter o mesmo e-mail cadastrado nos dois aplicativos.</p>
    </div>
    <TrainingLibraryPanels tab={tab} />
    <Dialog open={helpOpen} onOpenChange={setHelpOpen}><DialogContent><DialogHeader><DialogTitle>Gerar ficha por texto</DialogTitle><DialogDescription>Auxílio de IA para estruturar a prescrição.</DialogDescription></DialogHeader><div className="space-y-3 text-sm"><p>Informe o objetivo, frequência semanal, divisão dos treinos, exercícios, séries, repetições e orientações. Você também pode colar uma metodologia ou uma prescrição já escrita.</p><p>Exemplo: Treino A — Peito e Costas. Supino inclinado: 3 séries de 8–10 repetições, RIR 1–2 e descanso de 2 minutos. Puxada frontal: 3 séries de 10–12. Cardio pós-treino: 20 minutos de esteira.</p><p>A IA organiza uma prévia. Confira e ajuste todos os campos antes de publicar. A geração não salva nem envia a ficha ao paciente. Não inclua dados pessoais no texto.</p></div></DialogContent></Dialog>
    <Dialog open={generatorOpen} onOpenChange={open => { if (!generate.isPending) setGeneratorOpen(open); }}><DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Gerar ficha por texto</DialogTitle><DialogDescription>{preview ? "Prévia para revisão — ainda não aplicada à ficha." : "Exercícios, divisão e orientações da prescrição."}</DialogDescription></DialogHeader>
      {generationError && <p role="alert" className="text-sm text-destructive">{generationError}</p>}
      {preview ? <div className="space-y-4"><h3 className="font-display text-xl">{preview.name}</h3>{preview.days.map(item => <section key={item.id} className="border-b pb-3"><h4 className="font-display">{item.label} · {item.title || item.focus}</h4><ul className="mt-2 space-y-1 text-sm">{item.exercises.map(ex => <li key={ex.id}>{ex.name} · {ex.group} · {ex.sets} × {ex.reps} {ex.rir}</li>)}</ul>{item.cardioGuidance && <p className="mt-2 text-sm">Cardio: {item.cardioGuidance}</p>}</section>)}<p className="text-sm text-muted-foreground">Aplicar substitui os dias e exercícios do rascunho atual, preservando paciente e validade.</p><div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => setPreview(null)}>Voltar ao texto</Button><Button onClick={() => { setDraft(previous => mergeGeneratedTraining(previous, preview)); setDayIndex(0); setGeneratorOpen(false); }}>Aplicar ao rascunho</Button></div></div> : <div className="space-y-4"><Field label="Texto da prescrição"><Textarea aria-label="Texto da prescrição" rows={9} maxLength={15000} disabled={generate.isPending} value={rawText} onChange={event => setRawText(event.target.value)} /></Field><div className="flex justify-end"><Button disabled={generate.isPending || rawText.trim().length < 15} onClick={() => { setGenerationError(""); generate.mutate({ data: { text: rawText } }); }}>{generate.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}{generate.isPending ? "Gerando ficha…" : "Gerar prévia"}</Button></div></div>}
    </DialogContent></Dialog>
  </>;
}

function ExerciseEditCard({
  index,
  exercise: ex,
  prescription,
  isFirst,
  isLast,
  onChange,
  onMove,
  onRemove,
}: {
  index: number;
  exercise: TrainingExercise;
  prescription: string;
  isFirst: boolean;
  isLast: boolean;
  onChange: (value: Partial<TrainingExercise>) => void;
  onMove: (direction: number) => void;
  onRemove: () => void;
}) {
  const label = String(index + 1).padStart(2, "0");
  const biset = Boolean(ex.biset.trim());
  return (
    <article aria-label={`Exercício ${index + 1}`} className={cn("rounded-2xl border border-border/60 bg-card p-4 shadow-sm", biset && "border-l-4 border-l-accent")}>
      <div className="flex items-start gap-3">
        <span className="font-display shrink-0 text-2xl text-accent">{label}</span>
        <div className="min-w-0 flex-1 space-y-1">
          <Input
            aria-label="Nome do exercício"
            className="h-auto border-0 bg-transparent px-0 font-display text-lg font-semibold shadow-none focus-visible:ring-0"
            placeholder="Nome do exercício"
            value={ex.name}
            onChange={event => onChange({ name: event.target.value })}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase text-muted-foreground">{ex.group || "Grupamento"}</span>
            {biset && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase text-accent">Bi-set</span>}
            <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-foreground">{prescription}</span>
          </div>
        </div>
        <div className="flex gap-1">
          <Button size="icon" variant="ghost" title="Mover exercício para cima" aria-label={`Mover exercício ${index + 1} para cima`} disabled={isFirst} onClick={() => onMove(-1)}><ArrowUp /></Button>
          <Button size="icon" variant="ghost" title="Mover exercício para baixo" aria-label={`Mover exercício ${index + 1} para baixo`} disabled={isLast} onClick={() => onMove(1)}><ArrowDown /></Button>
          <Button size="icon" variant="ghost" title="Remover exercício" aria-label={`Remover exercício ${index + 1}`} onClick={onRemove}><Trash2 /></Button>
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GroupField label="Grupamento muscular" value={ex.group} onChange={group => onChange({ group })} />
        <TextField label="Séries" type="number" value={ex.sets} onChange={sets => onChange({ sets })} />
        <TextField label="Repetições / metas por série" value={ex.reps} onChange={reps => onChange({ reps })} />
        <TextField label="RIR" value={ex.rir} onChange={rir => onChange({ rir })} />
        <TextField label="Bi-set" value={ex.biset} onChange={bisetValue => onChange({ biset: bisetValue })} />
        <TextField label="Exercício alternativo" value={ex.alternativeName} onChange={alternativeName => onChange({ alternativeName })} />
        <GroupField label="Grupamento alternativo" value={ex.alternativeGroup} onChange={alternativeGroup => onChange({ alternativeGroup })} />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="Observações, descanso e cadência"><Textarea aria-label="Observações, descanso e cadência" value={ex.note} onChange={event => onChange({ note: event.target.value })} /></Field>
        <Field label="Orientações de execução"><Textarea aria-label="Orientações de execução" value={ex.guidance} onChange={event => onChange({ guidance: event.target.value })} /></Field>
      </div>
    </article>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0 space-y-1.5"><Label>{label}</Label>{children}</div>;
}
function TextField({ label, value, onChange, type = "text", inputClassName }: { label: string; value: string; onChange: (value: string) => void; type?: string; inputClassName?: string }) {
  return <Field label={label}><Input aria-label={label} type={type} min={type === "number" ? 0 : undefined} className={inputClassName} value={value} onChange={event => onChange(event.target.value)} /></Field>;
}
function GroupField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <Field label={label}><Select value={value} onValueChange={onChange}><SelectTrigger aria-label={label}><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{[...TRAINING_GROUPS, ...(value && !TRAINING_GROUPS.includes(value) ? [value] : [])].map(group => <SelectItem key={group} value={group}>{group}</SelectItem>)}</SelectContent></Select></Field>;
}
