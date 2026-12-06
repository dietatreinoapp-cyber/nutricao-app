import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

type TrainingEmbedChromeValue = {
  workoutActive: boolean;
  setWorkoutActive: (active: boolean) => void;
};

const noopSetWorkoutActive = (_active: boolean) => {};

const TrainingEmbedChromeContext = createContext<TrainingEmbedChromeValue | null>(null);

export function TrainingEmbedChromeProvider({ children }: { children: ReactNode }) {
  const [workoutActive, setWorkoutActive] = useState(false);
  const value = useMemo(() => ({ workoutActive, setWorkoutActive }), [workoutActive]);
  return <TrainingEmbedChromeContext.Provider value={value}>{children}</TrainingEmbedChromeContext.Provider>;
}

export function useTrainingEmbedChrome(): TrainingEmbedChromeValue {
  const ctx = useContext(TrainingEmbedChromeContext);
  if (!ctx) {
    return { workoutActive: false, setWorkoutActive: noopSetWorkoutActive };
  }
  return ctx;
}