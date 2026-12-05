import { createFileRoute, redirect } from "@tanstack/react-router";

// Old URL kept working: /profissional/avaliacao now lives under Perfil do Aluno.
export const Route = createFileRoute("/_authenticated/profissional/avaliacao")({
  beforeLoad: () => {
    throw redirect({ to: "/profissional/perfil/avaliacao" });
  },
});
