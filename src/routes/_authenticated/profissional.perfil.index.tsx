import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/profissional/perfil/")({
  beforeLoad: () => {
    throw redirect({ to: "/profissional/perfil/avaliacao" });
  },
});
