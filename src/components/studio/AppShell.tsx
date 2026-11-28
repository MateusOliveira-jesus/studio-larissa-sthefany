import { Link } from "@tanstack/react-router";
import { CalendarDays, ListChecks, Users, Sparkles, BarChart3, Settings } from "lucide-react";
import type { ReactNode } from "react";

const NAV = [
  { to: "/", label: "Agenda", icon: CalendarDays },
  { to: "/agendamentos", label: "Gerenciar", icon: ListChecks },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/servicos", label: "Serviços", icon: Sparkles },
  { to: "/resumo", label: "Resumo", icon: BarChart3 },
  { to: "/configuracoes", label: "Ajustes", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-3 leading-tight">
            <span className="grid h-9 w-9 place-items-center rounded-md bg-primary font-display text-sm font-semibold text-primary-foreground">LS</span>
            <span>
            <span className="block font-display text-lg font-semibold text-foreground">Larissa Sthefany</span>
            <span className="block text-xs text-muted-foreground">Studio de beleza</span>
            </span>
          </Link>
          <nav className="hidden gap-1 md:flex">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: n.to === "/" }}
                className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary data-[status=active]:bg-primary data-[status=active]:text-primary-foreground"
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 md:pb-10 md:pt-8">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-border bg-card/90 p-1 shadow-soft backdrop-blur-xl md:hidden">
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: n.to === "/" }}
            className="flex flex-col items-center gap-0.5 rounded-md py-1.5 text-[10px] font-medium text-muted-foreground transition-colors data-[status=active]:bg-secondary data-[status=active]:text-primary"
          >
            <n.icon className="h-5 w-5" aria-hidden />
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
