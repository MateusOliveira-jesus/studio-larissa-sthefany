import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Plus, Search, SlidersHorizontal } from "lucide-react";
import { startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageTitle } from "@/components/studio/AppShell";
import { AppointmentCard } from "@/components/studio/AppointmentCard";
import { AppointmentDialog } from "@/components/studio/AppointmentDialog";
import { ExportMenu } from "@/components/studio/ExportMenu";
import { STATUS, STATUS_LIST, useAppointments, useServices, useSettings, sortAppointments, toISODate, type Appointment } from "@/lib/studio";

export const Route = createFileRoute("/agendamentos")({
  head: () => ({
    meta: [
      { title: "Gerenciar agendamentos · Studio Larissa Sthefany" },
      { name: "description", content: "Busque, filtre e gerencie agendamentos." },
      { property: "og:title", content: "Gerenciar agendamentos" },
      { property: "og:description", content: "Busque, filtre e gerencie agendamentos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ManagePage,
});

function ManagePage() {
  const { data: appts = [], isLoading, isError } = useAppointments();
  const { data: services = [] } = useServices();
  const { data: settings } = useSettings();
  const [duplicate, setDuplicate] = useState(false);
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [q, setQ] = useState("");
  const [date, setDate] = useState("");
  const [until, setUntil] = useState("");
  const [period, setPeriod] = useState("todos");
  const [status, setStatus] = useState("todos");
  const [service, setService] = useState("todos");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [open, setOpen] = useState(false);
  const activeFilterCount = [
    Boolean(q.trim()),
    Boolean(date),
    Boolean(until),
    status !== "todos",
    service !== "todos",
  ].filter(Boolean).length;

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return sortAppointments(appts
      .filter((a) => !term || a.client_name.toLowerCase().includes(term) || (digits && a.client_phone.replace(/\D/g, "").includes(digits)))
      .filter((a) => !date || a.date >= date)
      .filter((a) => !until || a.date <= until)
      .filter((a) => status === "todos" || a.status === status)
      .filter((a) => service === "todos" || a.service_name === service), order);
  }, [appts, q, date, until, status, service, order]);
  const pickPeriod = (value: string) => {
    setPeriod(value);
    const now = new Date();
    if (value === "hoje") { setDate(toISODate(now)); setUntil(toISODate(now)); }
    else if (value === "semana") { setDate(toISODate(startOfWeek(now))); setUntil(toISODate(endOfWeek(now))); }
    else if (value === "mes") { setDate(toISODate(startOfMonth(now))); setUntil(toISODate(endOfMonth(now))); }
    else { setDate(""); setUntil(""); }
  };

  const serviceNames = Array.from(new Set([...services.map((s) => s.name), ...appts.map((a) => a.service_name)])).sort();

  return (
    <div>
      <PageTitle title="Gerenciar">
        <ExportMenu list={list} phone={settings?.owner_whatsapp ?? ""} disabled={isLoading || isError} />
        <Button
          variant={activeFilterCount > 0 ? "soft" : "outline"}
          aria-label={activeFilterCount > 0 ? `Filtros, ${activeFilterCount} ativos` : "Filtros"}
          aria-expanded={filtersOpen}
          aria-controls="appointment-filters"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <SlidersHorizontal /> Filtros
          {activeFilterCount > 0 && (
            <span className="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
              {activeFilterCount}
            </span>
          )}
        </Button>
        <Button variant="hero" onClick={() => { setDuplicate(false); setEditing(null); setOpen(true); }}><Plus /> Novo</Button>
      </PageTitle>
      <div
        id="appointment-filters"
        className={filtersOpen ? "mb-4 space-y-2 border-y border-border py-3" : "hidden"}
      >
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input className="pl-9" placeholder="Buscar por nome ou telefone" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Select value={period} onValueChange={pickPeriod}><SelectTrigger aria-label="Período"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todo o histórico</SelectItem><SelectItem value="hoje">Hoje</SelectItem><SelectItem value="semana">Esta semana</SelectItem><SelectItem value="mes">Este mês</SelectItem><SelectItem value="personalizado">Período personalizado</SelectItem></SelectContent></Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              {STATUS_LIST.map((s) => <SelectItem key={s} value={s}>{STATUS[s].label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={service} onValueChange={setService}>
            <SelectTrigger aria-label="Serviço"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os serviços</SelectItem>
              {serviceNames.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2"><label className="space-y-1 text-xs text-muted-foreground">De<Input type="date" aria-label="Data inicial" value={date} onChange={(e) => { setDate(e.target.value); setPeriod("personalizado"); }} /></label><label className="space-y-1 text-xs text-muted-foreground">Até<Input type="date" aria-label="Data final" value={until} min={date || undefined} onChange={(e) => { setUntil(e.target.value); setPeriod("personalizado"); }} /></label></div>
        {(q || date || until || status !== "todos" || service !== "todos") && (
          <Button variant="link" size="sm" className="px-0" onClick={() => { setQ(""); setDate(""); setUntil(""); setPeriod("todos"); setStatus("todos"); setService("todos"); }}>Limpar filtros</Button>
        )}
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{list.length} agendamento(s)</p>
        <Select value={order} onValueChange={(value) => setOrder(value === "desc" ? "desc" : "asc")}>
          <SelectTrigger className="w-full sm:w-64" aria-label="Ordenar por data"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="asc">Data: mais antigos primeiro</SelectItem>
            <SelectItem value="desc">Data: mais recentes primeiro</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {isLoading && <p className="py-6 text-muted-foreground">Carregando agendamentos...</p>}
      {isError && <p role="alert" className="py-6 text-destructive">Não foi possível carregar os agendamentos. Atualize a página.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {list.map((a) => <AppointmentCard key={a.id} a={a} showDate onEdit={(x) => { setDuplicate(false); setEditing(x); setOpen(true); }} onDuplicate={(x) => { setDuplicate(true); setEditing(x); setOpen(true); }} />)}
      </div>
      <AppointmentDialog open={open} onOpenChange={setOpen} appointment={editing} duplicate={duplicate} />
      {list.length === 0 && !isLoading && !isError && <p className="py-8 text-center text-muted-foreground">Nenhum agendamento encontrado.</p>}
    </div>
  );
}
