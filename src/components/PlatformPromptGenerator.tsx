import { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  PROMPT_APPS,
  PROMPT_DIARY_BLOCKS,
  PROMPT_SCREENS,
  PROMPT_TASK_TYPES,
  buildDiaryPrompt,
  type PromptAppId,
  type PromptDiaryBlockId,
  type PromptScreenId,
  type PromptTaskTypeId,
} from "@/lib/platform-prompt-generator";

/** Platform Admin tool: structured prompts for Diário changes. */
export function PlatformPromptGenerator() {
  const [appId, setAppId] = useState<PromptAppId>("nutricao");
  const [screenId, setScreenId] = useState<PromptScreenId>("diario");
  const [blockId, setBlockId] = useState<PromptDiaryBlockId>("topo-fixo");
  const [taskTypeId, setTaskTypeId] = useState<PromptTaskTypeId>("ajuste-visual");
  const [description, setDescription] = useState("");
  const [copied, setCopied] = useState(false);

  const prompt = useMemo(
    () => buildDiaryPrompt({ appId, screenId, blockId, taskTypeId, description }),
    [appId, screenId, blockId, taskTypeId, description],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <section className="rounded-xl border bg-card p-6 shadow-sm" aria-labelledby="prompt-generator-title">
      <h2 id="prompt-generator-title" className="mb-1 text-lg font-semibold">
        Gerador de Prompts
      </h2>
      <p className="mb-6 text-sm text-muted-foreground">
        Monte um prompt com escopo fechado para pedir alterações no Diário do aluno (uso interno).
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="prompt-app">App</Label>
          <Select value={appId} onValueChange={(v) => setAppId(v as PromptAppId)}>
            <SelectTrigger id="prompt-app">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROMPT_APPS.map((app) => (
                <SelectItem key={app.id} value={app.id}>
                  {app.label} ({app.host})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="prompt-screen">Tela</Label>
          <Select value={screenId} onValueChange={(v) => setScreenId(v as PromptScreenId)}>
            <SelectTrigger id="prompt-screen">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROMPT_SCREENS.map((screen) => (
                <SelectItem key={screen.id} value={screen.id}>
                  {screen.label} ({screen.file})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="prompt-block">Bloco / aba alvo</Label>
          <Select value={blockId} onValueChange={(v) => setBlockId(v as PromptDiaryBlockId)}>
            <SelectTrigger id="prompt-block">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROMPT_DIARY_BLOCKS.map((block) => (
                <SelectItem key={block.id} value={block.id}>
                  {block.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="prompt-task">Tipo de tarefa</Label>
          <Select value={taskTypeId} onValueChange={(v) => setTaskTypeId(v as PromptTaskTypeId)}>
            <SelectTrigger id="prompt-task">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROMPT_TASK_TYPES.map((task) => (
                <SelectItem key={task.id} value={task.id}>
                  {task.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="prompt-desc">Descrição da alteração</Label>
          <Textarea
            id="prompt-desc"
            rows={4}
            placeholder="Ex.: aumentar o espaçamento entre os botões de água e deixar o texto do meta mais legível no mobile."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </div>

      <div className="mt-6 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label className="text-sm font-medium">Prompt gerado</Label>
          <Button type="button" size="sm" variant="outline" onClick={() => void copy()}>
            {copied ? (
              <>
                <Check className="mr-2 h-4 w-4 text-emerald-600" aria-hidden />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="mr-2 h-4 w-4" aria-hidden />
                Copiar Prompt
              </>
            )}
          </Button>
        </div>
        <pre className="max-h-[min(24rem,50vh)] overflow-auto rounded-lg border bg-muted/40 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
          {prompt}
        </pre>
      </div>
    </section>
  );
}