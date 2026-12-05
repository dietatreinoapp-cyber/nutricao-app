import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import logoFull from "@/assets/logo-full.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Caio Correa Goulart — Nutrição Esportiva e Clínica" },
      { name: "description", content: "Planos alimentares, cálculo de macros e acompanhamento de pacientes em um só lugar." },
      { property: "og:title", content: "Caio Correa Goulart — Nutrição Esportiva e Clínica" },
      { property: "og:description", content: "Planos alimentares, cálculo de macros e acompanhamento de pacientes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="min-h-screen bg-brand text-primary-foreground">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-6 py-10">
        <header className="flex items-center">
          <img src={logoFull.url} alt="Caio Correa Goulart — Nutrição Esportiva e Clínica" className="h-auto w-64 max-w-full sm:w-80" />
        </header>
        <section className="max-w-2xl py-20">
          <h1 className="text-5xl font-bold leading-[1.05] md:text-7xl">Movimento que começa no prato.</h1>
          <p className="mt-6 max-w-lg text-lg opacity-80">
            Planos alimentares precisos, macros calculados por grama e acompanhamento contínuo entre nutricionista e paciente.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">
              <Link to="/auth">Entrar</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10">
              <Link to="/auth" search={{ mode: "signup" }}>Criar conta</Link>
            </Button>
          </div>
        </section>
        <footer className="text-xs opacity-60">© {new Date().getFullYear()} Caio Correa Goulart</footer>
      </div>
    </main>
  );
}
