import { useState } from "react";
import { BarChart3, BookOpen, Home, Ruler, Wallet } from "lucide-react";
import { DiaryHistoryCalendar } from "@/components/DiaryHistoryCalendar";
import { PhysicalAssessment } from "@/components/PhysicalAssessment";
import { WeightChart, WeightEntry, WeightGoal, WeightHistory } from "@/components/WeightTracking";
import { WaterGoal } from "@/components/WaterGoal";
import { ProgressHistory } from "@/components/ProgressHistory";
import { WorkoutProgress } from "@/components/WorkoutProgress";
import { CheckinHistory, FinancialTab } from "@/components/FinancialTab";
import { PatientDiaryCoachGoals } from "@/components/PatientDiaryCoachGoals";

type Patient = Parameters<typeof PhysicalAssessment>[0]["patient"];

/** Perfil em sub-abas. Profissional vê "Diário do aluno" (somente leitura); paciente vê "Financeiro". */
export function ProfileTabs({ patient, isProfessional }: { patient: Patient; isProfessional: boolean }) {
  const tabs = [
    ...(isProfessional ? [{ key: "geral", label: "Geral", icon: Home }] : []),
    { key: "progressao", label: "Progressão & históricos", icon: BarChart3 },
    { key: "avaliacao", label: "Avaliação física", icon: Ruler },
    ...(isProfessional
      ? [{ key: "diario", label: "Diário do aluno", icon: BookOpen }]
      : [{ key: "financeiro", label: "Financeiro", icon: Wallet }]),
  ];
  const [diaryDate, setDiaryDate] = useState(() => new Date());
  const [tab, setTab] = useState(isProfessional ? "geral" : "progressao");
  return (
    <div className="space-y-6">
      <div className="flex gap-1 overflow-x-auto border-b">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setTab(t.key)}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            <t.icon className="h-4 w-4" />{t.label}
          </button>
        ))}
      </div>
      {tab === "geral" && isProfessional && (
        <div className="space-y-6">
          <PatientDiaryCoachGoals patientId={patient.id} />
          {isProfessional && <WeightEntry patient={patient} trainer />}
          <WeightGoal patient={patient} canEdit={isProfessional} />
          <WaterGoal patientId={patient.id} canEdit={isProfessional} />
          <WeightChart patient={patient} />
          <WeightHistory patient={patient} />
        </div>
      )}
      {tab === "avaliacao" && <PhysicalAssessment patient={patient} isProfessional={isProfessional} />}
      {tab === "diario" && isProfessional && (
        <div>
          <p className="mb-3 text-xs text-muted-foreground">Somente visualização — os registros do paciente não podem ser alterados aqui.</p>
          <DiaryHistoryCalendar patientId={patient.id} selected={diaryDate} onSelect={setDiaryDate} readOnly />
        </div>
      )}
      {tab === "progressao" && (
        <div className="space-y-6">
          <ProgressHistory patient={patient} />
          <WorkoutProgress patientId={patient.id} />
          <CheckinHistory patientId={patient.id} />
        </div>
      )}
      {tab === "financeiro" && !isProfessional && <FinancialTab patientId={patient.id} />}
    </div>
  );
}
