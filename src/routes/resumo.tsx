import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { format, parseISO, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MessageCircle } from "lucide-react";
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

function Stat({ label, value, tone = "" }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="min-w-0 rounded-md border border-border bg-card p-3 sm:p-4">
      <p className="mb-2 text-sm text-muted-foreground">{label}</p>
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
    <div className="space-y-6">
      <PageTitle title="Resumo">
        <Button variant="whatsapp" size="sm" disabled={isLoading || isError || !selected.length} onClick={() => setWhatsapp(true)}><MessageCircle /> Enviar resumo</Button>
      </PageTitle>
      <div className="flex flex-wrap items-end gap-3 border-y border-border py-3">
        <Tabs value={scope} onValueChange={setScope} className="w-full sm:w-auto">
          <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="mensal">Mensal</TabsTrigger><TabsTrigger value="total">Total geral</TabsTrigger></TabsList>
        </Tabs>
        {scope === "mensal" && <div className="w-full space-y-1 sm:w-48"><Label htmlFor="summary-month">Mês</Label><Input id="summary-month" type="month" value={month} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { setMonth(e.target.value); setYear(e.target.value.slice(0, 4)); } }} /></div>}
      </div>
      {isLoading ? <p className="text-muted-foreground">Carregando resumo...</p> : isError ? <p className="text-destructive">Não foi possível carregar os agendamentos.</p> : <>
        <section className="space-y-3">
          <h2 className="text-xl font-semibold first-letter:uppercase">{period}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat label="Faturamento · concluídos" value={money(stats.revenue)} tone="text-primary" />
            <Stat label="Valor previsto · sem cancelados" value={money(stats.expected)} />
            <Stat label="Ticket médio · concluídos" value={money(stats.ticket)} />
            <Stat label="Agendamentos totais" value={stats.total} />
            <Stat label="Atendimentos ativos" value={stats.active} />
            <Stat label="Clientes · sem cancelados" value={stats.clients} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Concluídos" value={stats.completed} tone="text-status-done" />
            <Stat label="Confirmados" value={stats.confirmed} tone="text-status-confirmed" />
            <Stat label="Pendentes" value={stats.pending} tone="text-status-pending" />
            <Stat label="Cancelados" value={stats.cancelled} tone="text-status-cancelled" />
          </div>
          {scope === "mensal" && <p className="text-sm text-muted-foreground">Faturamento do mês anterior: <strong className="text-foreground">{money(previous.revenue)}</strong>{growth !== null && ` · ${growth > 0 ? "+" : ""}${growth.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</p>}
          {!selected.length && <p className="text-sm text-muted-foreground">Nenhum agendamento neste período.</p>}
        </section>
        <section className="space-y-4 border-t border-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Visão macro · evolução mensal</h2>
            <Select value={year} onValueChange={setYear}><SelectTrigger className="w-28" aria-label="Ano da visão macro"><SelectValue /></SelectTrigger><SelectContent>{years.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label={`Agendamentos em ${year}`} value={annual.total} />
            <Stat label="Concluídos no ano" value={annual.completed} />
            <Stat label="Faturamento anual" value={money(annual.revenue)} tone="text-primary" />
            <Stat label="Previsto no ano" value={money(annual.expected)} />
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
        <section className="space-y-3 border-t border-border pt-5">
          <h2 className="text-xl font-semibold">Serviços mais procurados · {scope === "mensal" ? "mês" : "total"}</h2>
          {top.map(([name, count]) => <div key={name} className="space-y-1"><div className="flex justify-between gap-3 text-sm"><span className="min-w-0 break-words">{name}</span><span className="shrink-0 text-muted-foreground">{count}</span></div><progress aria-label={name} value={count} max={top[0]?.[1] || 1} className="h-2 w-full accent-primary" /></div>)}
          {!top.length && <p className="text-sm text-muted-foreground">Sem serviços neste período.</p>}
        </section>
      </>}
      <WhatsAppDialog open={whatsapp} onOpenChange={setWhatsapp} phone={settings?.owner_whatsapp ?? ""} message={message} title="Enviar resumo" />
    </div>
  );
}
