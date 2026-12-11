import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SpotlightTour, type SpotlightStep } from "@/components/SpotlightTour";

const STORAGE_KEY = "ccg-onboarding-done-v1";

const STEPS: SpotlightStep[] = [
  {
    title: "Bem-vindo(a) ao seu app!",
    text: "Aqui você acompanha sua dieta, registra o que comeu, seus treinos e sua evolução. Vamos ver rapidinho como funciona?",
  },
  {
    title: "Diário",
    text: "É a sua tela do dia a dia. Escolha a data no topo e acompanhe as calorias que ainda restam.",
    target: "diary-date",
    tab: "macros",
    tips: [
      "Registre seu peso ao acordar, em jejum.",
      "Abra cada refeição e marque os alimentos que comeu.",
      "Comeu outra quantidade? Toque nos gramas e ajuste.",
      "Use “Substituir” para ver alimentos equivalentes.",
      "Seguiu tudo? Toque em “Dieta 100%”.",
      "Recados do nutricionista aparecem no topo da tela: leia e toque no X para dispensar.",
    ],
  },
  {
    title: "Registro por foto",
    text: "Comeu algo diferente? Tire uma foto do prato e o app identifica os alimentos para você.",
    target: "meal-photo",
    tab: "macros",
    openMeal: true,
    tips: [
      "No Diário, abra a refeição e toque na câmera ao lado de “Registrar refeição”.",
      "Fotografe o prato (ou escolha uma imagem da galeria).",
      "O app identifica os alimentos e estima as quantidades.",
      "Confira, ajuste os gramas se necessário e toque em “Registrar refeição”.",
    ],
  },
  {
    title: "Registro por voz",
    text: "Prefere falar? Conte o que comeu e o app monta a refeição com os gramas para você.",
    target: "meal-voice",
    tab: "macros",
    openMeal: true,
    tips: [
      "No Diário, abra a refeição e toque no microfone ao lado de “Registrar refeição”.",
      "Na primeira vez, permita o uso do microfone.",
      "Fale naturalmente, por exemplo: “150 gramas de arroz, 120 gramas de frango e uma colher de azeite”.",
      "Toque no quadrado para concluir.",
      "Confira os alimentos e gramas, ajuste se precisar e salve. O áudio não fica guardado.",
    ],
  },
  {
    title: "Registrar refeição",
    text: "Depois de marcar os alimentos, confirme o registro neste botão.",
    target: "meal-register",
    tab: "macros",
    openMeal: true,
    tips: ["Toque em “Registrar refeição” para salvar o que você comeu neste horário."],
  },
  {
    title: "Água",
    text: "Ainda no Diário, registre sua hidratação.",
    target: "agua-card",
    tab: "agua",
    tips: [
      "Toque nos botões de água sempre que beber.",
      "Toque no lápis ao lado da água para escolher a quantidade do seu copo ou garrafa.",
      "Bebeu a mais por engano? Use a setinha para desfazer.",
    ],
  },
  {
    title: "Treino",
    text: "Abra o card Treinos no Diário para acessar sua ficha ou registrar o gasto do dia.",
    target: "treino-tab",
    tab: "treino",
    tips: [
      "Plano Dieta + Treino: toque em “Abrir minha ficha de treino”.",
      "Plano apenas Dieta: registre musculação e cardio na caixa “Treino” para o gasto calórico do dia ficar correto.",
      "As calorias gastas no treino são somadas às calorias que você ainda pode comer.",
    ],
  },
  {
    title: "Lista de compras",
    text: "O app soma todos os alimentos da sua dieta e monta a lista separada por setor do mercado.",
    target: "nav-compras",
    tips: ["Escolha comprar para 1 dia, 1 semana ou 1 mês.", "Marque os itens conforme coloca no carrinho."],
  },
  {
    title: "Perfil",
    text: "Veja sua meta de peso, o gráfico de evolução, avaliações físicas e fotos de antes e depois.",
    target: "nav-perfil",
    tips: ["Você pode rever este tutorial a qualquer momento no botão “Como usar o app”, aqui no Perfil."],
  },
  {
    title: "Instale o app no celular",
    text: "Coloque o ícone do app na tela inicial para abrir com um toque e receber avisos do nutricionista.",
    allowAppInteraction: true,
    tips: [
      "iPhone: abra no Safari, toque no botão Compartilhar (quadrado com seta para cima) e escolha “Adicionar à Tela de Início”.",
      "Android: abra no Chrome, toque nos três pontinhos no canto superior e escolha “Instalar aplicativo” ou “Adicionar à tela inicial”.",
      "Confirme o nome e toque em “Adicionar”. O ícone da marca aparecerá na sua tela.",
      "No iPhone, os avisos no celular só funcionam depois de adicionar à Tela de Início.",
      "Depois de instalar, toque na engrenagem no topo do Diário, abra “Preferências” e ative “Avisos no celular”.",
    ],
  },
  {
    title: "Tudo pronto!",
    text: "O segredo é a constância: registre um pouquinho todos os dias. Bons resultados!",
  },
];

type PatientTourContextValue = {
  tourActive: boolean;
  settingsSheetOpen: boolean;
  setSettingsSheetOpen: (open: boolean) => void;
  startTour: (beforeOpen?: () => void) => void;
  registerPrepareStep: (fn: ((step: SpotlightStep) => void) | undefined) => void;
};

const PatientTourContext = createContext<PatientTourContextValue | null>(null);

const isDiaryPath = (pathname: string) => pathname === "/aluno" || pathname === "/aluno/";

/** Single tour instance for the student shell (auto + manual); survives settings sheet close. */
export function PatientTourProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const prepareStepRef = useRef<((step: SpotlightStep) => void) | undefined>(undefined);
  const pendingOpenRef = useRef(false);
  const autoStartQueuedRef = useRef(false);

  const registerPrepareStep = useCallback((fn: ((step: SpotlightStep) => void) | undefined) => {
    prepareStepRef.current = fn;
  }, []);

  const openTour = useCallback(() => {
    requestAnimationFrame(() => setOpen(true));
  }, []);

  const startTour = useCallback((beforeOpen?: () => void) => {
    beforeOpen?.();
    if (!isDiaryPath(pathname)) {
      pendingOpenRef.current = true;
      void navigate({ to: "/aluno", search: {} });
      return;
    }
    openTour();
  }, [navigate, openTour, pathname]);

  useEffect(() => {
    if (!pendingOpenRef.current || !isDiaryPath(pathname)) return;
    pendingOpenRef.current = false;
    const timer = window.setTimeout(openTour, 100);
    return () => window.clearTimeout(timer);
  }, [pathname, openTour]);

  useEffect(() => {
    if (autoStartQueuedRef.current) return;
    autoStartQueuedRef.current = true;
    try {
      if (localStorage.getItem(STORAGE_KEY)) return;
    } catch {
      return;
    }
    if (!isDiaryPath(pathname)) {
      pendingOpenRef.current = true;
      void navigate({ to: "/aluno", search: {} });
      return;
    }
    openTour();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- first visit only
  }, []);

  const onPrepareStep = useCallback((step: SpotlightStep) => {
    prepareStepRef.current?.(step);
  }, []);

  return (
    <PatientTourContext.Provider
      value={{ tourActive: open, settingsSheetOpen, setSettingsSheetOpen, startTour, registerPrepareStep }}
    >
      {children}
      <PatientOnboarding
        open={open}
        onOpenChange={setOpen}
        onPrepareStep={onPrepareStep}
        settingsSheetOpen={settingsSheetOpen}
      />
    </PatientTourContext.Provider>
  );
}

export function usePatientTour() {
  const ctx = useContext(PatientTourContext);
  if (!ctx) throw new Error("usePatientTour must be used within PatientTourProvider");
  return ctx;
}

/** Registers diary tab/accordion preparation while the Diário route is mounted. */
export function usePatientTourPrepareStep(prepare: (step: SpotlightStep) => void) {
  const { registerPrepareStep } = usePatientTour();
  useEffect(() => {
    registerPrepareStep(prepare);
    return () => registerPrepareStep(undefined);
  }, [prepare, registerPrepareStep]);
}

export function PatientOnboarding({
  open,
  onOpenChange,
  onPrepareStep,
  settingsSheetOpen = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPrepareStep?: (step: SpotlightStep) => void;
  settingsSheetOpen?: boolean;
}) {
  const [step, setStep] = useState(0);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) setStep(0);
    wasOpen.current = open;
  }, [open]);
  const prepareRef = useRef(onPrepareStep);
  prepareRef.current = onPrepareStep;
  useEffect(() => {
    if (!open) return;
    const current = STEPS[step];
    if (!current) return;
    prepareRef.current?.(current);
    const retry = window.setTimeout(() => prepareRef.current?.(current), 450);
    return () => window.clearTimeout(retry);
  }, [open, step]);

  const current = STEPS[step] ?? STEPS[0]!;
  const close = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
    onOpenChange(false);
  };

  const passthroughOverlay = Boolean(current.allowAppInteraction || settingsSheetOpen);

  return (
    <SpotlightTour
      open={open}
      step={current}
      stepIndex={step}
      stepCount={STEPS.length}
      onClose={close}
      onPrev={() => setStep((v) => Math.max(0, v - 1))}
      onNext={() => setStep((v) => Math.min(STEPS.length - 1, v + 1))}
      onJump={setStep}
      passthroughOverlay={passthroughOverlay}
    />
  );
}

/** @deprecated Use PatientTourProvider + usePatientTourPrepareStep */
export function PatientOnboardingAuto({
  onPrepareStep,
  onActiveChange,
}: {
  onPrepareStep?: (step: SpotlightStep) => void;
  onActiveChange?: (active: boolean) => void;
}) {
  const { tourActive, registerPrepareStep } = usePatientTour();
  useEffect(() => {
    registerPrepareStep(onPrepareStep);
    return () => registerPrepareStep(undefined);
  }, [onPrepareStep, registerPrepareStep]);
  useEffect(() => {
    onActiveChange?.(tourActive);
  }, [tourActive, onActiveChange]);
  return null;
}

export function PatientOnboardingButton({ onBeforeStart }: { onBeforeStart?: () => void }) {
  const { startTour } = usePatientTour();
  return (
    <Button
      variant="outline"
      className="w-full"
      type="button"
      onClick={() => startTour(onBeforeStart)}
    >
      <HelpCircle className="mr-2 h-4 w-4" /> Como usar o app
    </Button>
  );
}