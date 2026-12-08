import { createFileRoute, Link, Outlet, redirect, useNavigate, useLocation } from "@tanstack/react-router";
import { LayoutDashboard, Users, Apple, CalendarDays, ShoppingCart, LogOut, Calculator, Dumbbell, UserRound, Cookie, DatabaseBackup, Shield } from "lucide-react";
import { isPlatformOwnerEmail } from "@/lib/platform-owner";
import { supabase } from "@/integrations/supabase/client";
import { getMyRole, homeFor } from "@/lib/session";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PatientHeaderActions } from "@/components/PatientHeaderActions";
import { ProfessionalHeaderActions } from "@/components/ProfessionalHeaderActions";
import logoSymbol from "@/assets/logo-symbol.png.asset.json";
import logoMark from "@/assets/logo-mark.png.asset.json";
import navDiario from "@/assets/nav-diario.png.asset.json";
import navCompras from "@/assets/nav-compras.png.asset.json";
import navPerfil from "@/assets/nav-perfil.png.asset.json";
import { useQuery } from "@tanstack/react-query";
import { TrainingEmbedChromeProvider, useTrainingEmbedChrome } from "@/components/TrainingEmbedChrome";
import { PatientTourProvider } from "@/components/PatientOnboarding";
import { cn } from "@/lib/utils";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    const role = await getMyRole();
    const area = location.pathname.startsWith("/profissional") ? "professional" : "student";
    if (role && role !== area) throw redirect({ to: homeFor(role) });
    return { role, email: data.user.email ?? "" };
  },
  component: Layout,
});

const proNav = [
  { to: "/profissional", label: "Dashboard de pacientes", icon: LayoutDashboard },
  { to: "/profissional/perfil", label: "Perfil do Aluno", icon: UserRound },
  { to: "/profissional/calculo", label: "Montagem de dietas", icon: Calculator },
  { to: "/profissional/treinos", label: "Montagem de treinos", icon: Dumbbell },
  { to: "/profissional/lanches", label: "Opções de lanches", icon: Cookie },
  { to: "/profissional/alimentos", label: "Dicionário de alimentos", icon: Apple },
  { to: "/profissional/backup", label: "Backup e exportação", icon: DatabaseBackup },
] as const;
const studentNav = [
  { to: "/aluno", label: "Diário", icon: CalendarDays, img: navCompras.url },
  { to: "/aluno/compras", label: "Compras", icon: ShoppingCart, img: navDiario.url },
  { to: "/aluno/perfil", label: "Perfil", icon: UserRound, img: navPerfil.url },
] as const;

function Layout() {
  const { role, email } = Route.useRouteContext();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  };
  const { data: myPatient } = useQuery({
    queryKey: ["my-patient"],
    enabled: role !== "professional",
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from("patients").select("*").eq("user_id", u.user!.id).maybeSingle();
      return data;
    },
  });

  if (role !== "professional") {
    return (
      <TrainingEmbedChromeProvider>
        <PatientTourProvider>
          <StudentShell
            patientName={myPatient?.full_name ?? ""}
            accessBlocked={Boolean(myPatient?.access_blocked)}
            pathname={pathname}
            onSignOut={signOut}
          />
        </PatientTourProvider>
      </TrainingEmbedChromeProvider>
    );
  }

  return (
    <SidebarProvider>
      <ProSidebar email={email} pathname={pathname} signOut={signOut} />
      <main className="flex-1 bg-background">
        <header className="flex h-14 items-center gap-2 border-b px-4">
          <SidebarTrigger />
          <div className="ml-auto"><ProfessionalHeaderActions email={email} onSignOut={signOut} /></div>
        </header>
        <div className="p-6 md:p-8">
          <Outlet />
        </div>
      </main>
    </SidebarProvider>
  );
}

function StudentShell({
  patientName,
  accessBlocked,
  pathname,
  onSignOut,
}: {
  patientName: string;
  accessBlocked: boolean;
  pathname: string;
  onSignOut: () => void;
}) {
  const { workoutActive } = useTrainingEmbedChrome();
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex h-16 items-center justify-between border-b border-header-line px-4">
        <div className="flex min-w-0 items-center gap-3">
          <span role="img" aria-label="Caio Correa Goulart" className="icon-mask block h-9 w-9 shrink-0 text-brand-ink" style={{ maskImage: `url(${logoMark.url})`, WebkitMaskImage: `url(${logoMark.url})` }} />
          <p className="truncate font-display text-xl font-medium text-ink">{patientName}</p>
        </div>
        <PatientHeaderActions onSignOut={onSignOut} />
      </header>
      <main
        className={cn(
          "min-w-0 flex-1 p-4 sm:p-6 md:p-8",
          workoutActive ? "pb-4 sm:pb-4 md:pb-4" : "pb-24 sm:pb-24 md:pb-24",
        )}
      >
        {accessBlocked ? (
          <div className="mx-auto mt-16 max-w-md space-y-4 rounded-2xl border bg-card p-8 text-center">
            <img src={logoSymbol.url} alt="" className="mx-auto h-14 w-14 object-contain" />
            <h1 className="font-display text-2xl font-bold">Seu plano expirou</h1>
            <p className="text-muted-foreground">O acesso ao app está pausado no momento. Fale com seu treinador/nutricionista para renovar e voltar a acessar sua dieta e seus treinos.</p>
            <button type="button" onClick={onSignOut} className="text-sm font-medium text-accent underline">Sair</button>
          </div>
        ) : (
          <Outlet />
        )}
      </main>
      {!accessBlocked && !workoutActive && (
        <nav className="fixed inset-x-0 bottom-0 z-40 bg-transparent backdrop-blur-sm">
          <div className="mx-auto flex max-w-lg items-stretch justify-around">
            {studentNav.map((item) => {
              const active = (item.to === "/aluno" ? pathname === "/aluno" || pathname === "/aluno/" : pathname === item.to || pathname.startsWith(item.to + "/"));
              const cls = `flex flex-1 flex-col items-center gap-1 py-2 font-sans text-[11px] bg-transparent text-[#1D473B] dark:text-[#F25830] ${active ? "font-bold" : "font-normal"}`;
              const inner = (
                <>
                  <span aria-hidden className={`icon-mask block bg-current transition-all ${active ? "h-10 w-12" : "h-8 w-10"}`} style={{ maskImage: `url(${item.img})`, WebkitMaskImage: `url(${item.img})`, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "center", WebkitMaskPosition: "center" }} />
                  <span>{item.label}</span>
                </>
              );
              return <Link key={item.label} to={item.to} preload="intent" className={cls} data-tour={item.label === "Compras" ? "nav-compras" : item.label === "Perfil" ? "nav-perfil" : "nav-diario"}>{inner}</Link>;
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

function ProSidebar({ email, pathname, signOut }: { email: string; pathname: string; signOut: () => void }) {
  const { setOpenMobile } = useSidebar();
  return (
      <Sidebar>
        <SidebarHeader className="p-4">
          <div className="flex items-center gap-3">
            <img src={logoSymbol.url} alt="Caio Correa Goulart" className="h-9 w-9 object-contain" />
            <div className="leading-tight">
              <p className="font-display text-sm font-bold">Caio Correa</p>
              <p className="text-[10px] uppercase tracking-widest opacity-70">Ambiente do Profissional</p>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel className="text-sidebar-foreground/60">
              <Users className="mr-1 h-3 w-3" /> Gestão
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {proNav.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={pathname === item.to || pathname.startsWith(item.to + "/")}>
                      <Link to={item.to} onClick={() => setOpenMobile(false)}>
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
                {isPlatformOwnerEmail(email) ? (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname === "/profissional/admin" || pathname.startsWith("/profissional/admin/")}
                    >
                      <Link to="/profissional/admin" onClick={() => setOpenMobile(false)}>
                        <Shield />
                        <span>Admin Plataforma</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ) : null}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="p-3">
          <p className="truncate px-2 text-xs opacity-70">{email}</p>
          <div className="flex items-center gap-1">
            <ThemeToggle className="text-sidebar-foreground hover:bg-sidebar-accent" />
            <SidebarMenuButton onClick={signOut}>
              <LogOut /> <span>Sair</span>
            </SidebarMenuButton>
          </div>
        </SidebarFooter>
      </Sidebar>
  );
}
