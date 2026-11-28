import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { format, parseISO, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  MessageCircle,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageTitle } from "@/components/studio/AppShell";
import { WhatsAppDialog } from "@/components/studio/WhatsAppDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { appointmentStats, monthlyStats, money, useAppointments, useSettings } from "@/lib/studio";

export const Route = createFileRoute("/resumo")({
  head: () => ({
    meta: [
      { title: "Resumos mensais e visão geral · Studio Larissa Sthefany" },
      { name: "description", content: "Resumo mensal e total, evolução anual, atendimentos e faturamento do Studio Larissa Sthefany." },
      { property: "og:title", content: "Resumos mensais e visão geral · Studio Larissa Sthefany" },
      { property: "og:description", content: "Atendimentos, faturamento e evolução mensal do studio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SummaryPage,
});

function Stat({
  label,
  value,
  tone = "",
  icon: Icon,
}: {
  label: string;
  value: string | number;
  tone?: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
        {Icon && <Icon aria-hidden className="h-4 w-4 shrink-0" />}
        <span>{label}</span>
      </div>
      <p className={`break-words text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

function SummaryPage() {
  const { data: appts = [], isLoading, isError } = useAppointments();
  const { data: settings } = useSettings();
  const [month, setMonth] = useState(() => format(new Date(), "yyyy-MM"));
  const [year, setYear] = useState(() => format(new Date(), "yyyy"));
  const [scope, setScope] = useState("mensal");
  const [whatsapp, setWhatsapp] = useState(false);
  const selected = scope === "total" ? appts : appts.filter((a) => a.date.startsWith(month + "-"));
  const stats = appointmentStats(selected);
  const previousMonth = format(subMonths(parseISO(`${month}-01`), 1), "yyyy-MM");
  const previous = appointmentStats(appts.filter((a) => a.date.startsWith(previousMonth + "-")));
  const evolution = monthlyStats(appts, year);
  const annual = appointmentStats(appts.filter((a) => a.date.startsWith(year + "-")));
  const years = Array.from(new Set([year, format(new Date(), "yyyy"), ...appts.map((a) => a.date.slice(0, 4))])).sort().reverse();
  const period = scope === "total" ? "Todo o histórico" : format(parseISO(`${month}-01`), "MMMM 'de' yyyy", { locale: ptBR });
  const growth = previous.revenue ? ((stats.revenue - previous.revenue) / previous.revenue) * 100 : null;
  const top = stats.services.slice(0, 5);
  const message = `Studio Larissa Sthefany\nResumo: ${period}\n\nAgendamentos: ${stats.total}\nAtendimentos ativos: ${stats.active}\nConcluídos: ${stats.completed}\nConfirmados: ${stats.confirmed}\nPendentes: ${stats.pending}\nCancelados: ${stats.cancelled}\nClientes atendidos/agendados: ${stats.clients}\n\nFaturamento (concluídos): ${money(stats.revenue)}\nValor previsto (sem cancelados): ${money(stats.expected)}\nTicket médio (concluídos): ${money(stats.ticket)}\n\nServiços mais procurados:\n${top.map(([name, count]) => `${name}: ${count}`).join("\n") || "Sem dados."}`;

  return (
    <div className="space-y-5">
      <PageTitle title="Resumo">
        <Button variant="whatsapp" size="sm" disabled={isLoading || isError || !selected.length} onClick={() => setWhatsapp(true)}><MessageCircle /> Enviar resumo</Button>
      </PageTitle>
      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-card sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div>
            <h2 className="font-semibold">Período do relatório</h2>
            <p className="text-sm text-muted-foreground">Escolha o intervalo para analisar os resultados.</p>
          </div>
          <Tabs value={scope} onValueChange={setScope} className="w-full sm:w-auto">
            <TabsList className="grid w-full grid-cols-2 sm:w-64"><TabsTrigger value="mensal">Mensal</TabsTrigger><TabsTrigger value="total">Total geral</TabsTrigger></TabsList>
          </Tabs>
        </div>
        {scope === "mensal" && (
          <div className="w-full space-y-1 sm:w-52">
            <Label htmlFor="summary-month">Mês analisado</Label>
            <Input id="summary-month" type="month" value={month} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { setMonth(e.target.value); setYear(e.target.value.slice(0, 4)); } }} />
          </div>
        )}
      </div>
      {isLoading ? <p className="rounded-lg border border-border bg-card p-5 text-muted-foreground">Carregando resumo...</p> : isError ? <p role="alert" className="rounded-lg border border-destructive/30 bg-card p-5 text-destructive">Não foi possível carregar os agendamentos.</p> : <>
        <section aria-labelledby="period-results-title" className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Visão geral</p>
              <h2 id="period-results-title" className="text-xl font-semibold capitalize">{period}</h2>
            </div>
            {scope === "mensal" && (
              <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted/60 px-3 py-2 text-sm">
                {growth === null ? <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden /> : growth >= 0 ? <TrendingUp className="h-4 w-4 text-status-done" aria-hidden /> : <TrendingDown className="h-4 w-4 text-status-cancelled" aria-hidden />}
                <span className="text-muted-foreground">Mês anterior</span>
                <strong className="tabular-nums">{money(previous.revenue)}</strong>
                {growth !== null && <span className={growth >= 0 ? "font-medium text-status-done" : "font-medium text-status-cancelled"}>{growth > 0 ? "+" : ""}{growth.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span>}
              </div>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">Financeiro</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Stat label="Faturamento realizado" value={money(stats.revenue)} tone="text-primary" icon={CircleDollarSign} />
              <Stat label="Valor previsto" value={money(stats.expected)} icon={CalendarDays} />
              <Stat label="Ticket médio realizado" value={money(stats.ticket)} icon={CircleDollarSign} />
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">Atendimentos</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Stat label="Agendamentos" value={stats.total} icon={CalendarDays} />
              <Stat label="Atendimentos ativos" value={stats.active} icon={CheckCircle2} />
              <Stat label="Clientes atendidas" value={stats.clients} icon={Users} />
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">Situação dos agendamentos</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Concluídos" value={stats.completed} tone="text-status-done" icon={CheckCircle2} />
              <Stat label="Confirmados" value={stats.confirmed} tone="text-status-confirmed" icon={CalendarDays} />
              <Stat label="Pendentes" value={stats.pending} tone="text-status-pending" icon={Clock3} />
              <Stat label="Cancelados" value={stats.cancelled} tone="text-status-cancelled" />
            </div>
          </div>
          {!selected.length && <p className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground">Nenhum agendamento neste período.</p>}
        </section>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(260px,1fr)]">
          <section aria-labelledby="annual-report-title" className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Comparativo</p>
                <h2 id="annual-report-title" className="text-xl font-semibold">Evolução anual</h2>
              </div>
              <div className="w-28">
                <Label className="sr-only" htmlFor="summary-year">Ano</Label>
                <Select value={year} onValueChange={setYear}><SelectTrigger id="summary-year" aria-label="Ano da evolução"><SelectValue /></SelectTrigger><SelectContent>{years.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent></Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Faturamento no ano" value={money(annual.revenue)} tone="text-primary" icon={CircleDollarSign} />
              <Stat label="Atendimentos concluídos" value={annual.completed} icon={CheckCircle2} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm tabular-nums">
                <caption className="sr-only">Evolução mensal de {year}</caption>
                <thead className="border-b border-border text-muted-foreground"><tr><th className="py-3 text-left font-medium">Mês</th><th className="p-2 text-right font-medium">Total</th><th className="p-2 text-right font-medium">Concluídos</th><th className="p-2 text-right font-medium">Cancelados</th><th className="p-2 text-right font-medium">Faturamento</th><th className="py-2 pl-2 text-right font-medium">Previsto</th></tr></thead>
                <tbody>{evolution.map((row) => <tr key={row.month} className="border-b border-border/60 hover:bg-muted/50"><td className="py-2"><Button size="sm" variant="link" className="px-0 capitalize" onClick={() => { setMonth(row.month); setScope("mensal"); }}>{format(parseISO(`${row.month}-01`), "MMM", { locale: ptBR })}</Button></td><td className="p-2 text-right">{row.total}</td><td className="p-2 text-right">{row.completed}</td><td className="p-2 text-right">{row.cancelled}</td><td className="p-2 text-right font-medium">{money(row.revenue)}</td><td className="py-2 pl-2 text-right">{money(row.expected)}</td></tr>)}</tbody>
                <tfoot><tr className="font-semibold"><td className="py-3">Total anual</td><td className="p-2 text-right">{annual.total}</td><td className="p-2 text-right">{annual.completed}</td><td className="p-2 text-right">{annual.cancelled}</td><td className="p-2 text-right">{money(annual.revenue)}</td><td className="py-2 pl-2 text-right">{money(annual.expected)}</td></tr></tfoot>
              </table>
            </div>
          </section>
          <section aria-labelledby="popular-services-title" className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Desempenho</p>
              <h2 id="popular-services-title" className="text-xl font-semibold">Serviços mais procurados</h2>
              <p className="mt-1 text-sm capitalize text-muted-foreground">{period}</p>
            </div>
            <div className="space-y-4">
              {top.map(([name, count]) => <div key={name} className="space-y-1.5"><div className="flex justify-between gap-3 text-sm"><span className="min-w-0 break-words font-medium">{name}</span><span className="shrink-0 tabular-nums text-muted-foreground">{count} atend.</span></div><progress aria-label={`${name}: ${count} atendimentos`} value={count} max={top[0]?.[1] || 1} className="h-2 w-full accent-primary" /></div>)}
              {!top.length && <p className="rounded-md bg-muted/50 p-4 text-sm text-muted-foreground">Sem serviços neste período.</p>}
            </div>
          </section>
        </div>
      </>}
      <WhatsAppDialog open={whatsapp} onOpenChange={setWhatsapp} phone={settings?.owner_whatsapp ?? ""} message={message} title="Enviar resumo" />
    </div>
  );
}
