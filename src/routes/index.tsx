import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, ClipboardList, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { STATUS, appointmentStats, daySummary, fmtDateLong, hhmm, money, toISODate, useAppointments, useSettings, type Appointment, type Status } from "@/lib/studio";
import { AppointmentCard } from "@/components/studio/AppointmentCard";
import { AppointmentDialog } from "@/components/studio/AppointmentDialog";
import { WhatsAppDialog } from "@/components/studio/WhatsAppDialog";
import { ClearAgendaButton } from "@/components/studio/ClearAgendaDialog";
import { ExportMenu } from "@/components/studio/ExportMenu";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Agenda · Studio Larissa Sthefany" },
      { name: "description", content: "Agenda diária, semanal e mensal do Studio Larissa Sthefany." },
      { property: "og:title", content: "Agenda · Studio Larissa Sthefany" },
      { property: "og:description", content: "Agenda do Studio Larissa Sthefany." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AgendaPage,
});

type View = "dia" | "semana" | "mes";

function AgendaPage() {
  const { data: appts = [], isLoading, isError } = useAppointments();
  const { data: settings } = useSettings();
  const [view, setView] = useState<View>("dia");
  const [cursor, setCursor] = useState(() => new Date());
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [duplicate, setDuplicate] = useState(false);
  const day = toISODate(cursor);

  const byDate = useMemo(() => {
    const m = new Map<string, Appointment[]>();
    for (const a of appts) m.set(a.date, [...(m.get(a.date) ?? []), a]);
    for (const l of m.values()) l.sort((x, y) => x.start_time.localeCompare(y.start_time));
    return m;
  }, [appts]);

  const step = (n: number) =>
    setCursor((c) => (view === "dia" ? addDays(c, n) : view === "semana" ? addDays(c, 7 * n) : addMonths(c, n)));
  const openNew = () => { setDuplicate(false); setEditing(null); setFormOpen(true); };
  const openEdit = (a: Appointment) => { setDuplicate(false); setEditing(a); setFormOpen(true); };
  const openDuplicate = (a: Appointment) => { setDuplicate(true); setEditing(a); setFormOpen(true); };
  const goDay = (d: Date) => { setCursor(d); setView("dia"); };

  const label =
    view === "dia" ? fmtDateLong(day)
      : view === "semana" ? `${format(startOfWeek(cursor), "d MMM", { locale: ptBR })} – ${format(endOfWeek(cursor), "d MMM", { locale: ptBR })}`
        : format(cursor, "MMMM 'de' yyyy", { locale: ptBR });
  const visible = appts.filter((a) => view === "dia" ? a.date === day : view === "semana" ? a.date >= toISODate(startOfWeek(cursor)) && a.date <= toISODate(endOfWeek(cursor)) : a.date.startsWith(format(cursor, "yyyy-MM")));
  const daily = appointmentStats(byDate.get(day) ?? []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-sm text-muted-foreground">Olá, Larissa</p><h1 className="text-2xl font-semibold">Agenda</h1></div>
        <div className="flex flex-wrap gap-2"><ExportMenu list={visible} phone={settings?.owner_whatsapp ?? ""} disabled={isLoading || isError} /><Button variant="hero" onClick={openNew}><Plus /> Novo agendamento</Button></div>
      </div>

      <div className="border-y border-border py-3">
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="dia">Dia</TabsTrigger>
            <TabsTrigger value="semana">Semana</TabsTrigger>
            <TabsTrigger value="mes">Mês</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="mt-3 flex items-center justify-between gap-2">
          <Button variant="ghost" size="icon" aria-label="Anterior" onClick={() => step(-1)}><ChevronLeft /></Button>
          <div className="text-center">
            <p className="font-display text-base font-semibold first-letter:uppercase">{label}</p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Próximo" onClick={() => step(1)}><ChevronRight /></Button>
        </div>
        <div className="mt-3 flex items-center justify-center gap-2"><Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>Hoje</Button><Input className="w-40" aria-label="Ir para data" type="date" value={day} onChange={(e) => { if (e.target.value) setCursor(new Date(e.target.value + "T12:00")); }} /></div>
        <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-muted-foreground">
          {(Object.keys(STATUS) as Status[]).map((s) => (
            <span key={s} className="flex items-center gap-1"><span className={cn("h-2 w-2 rounded-full", STATUS[s].dot)} />{STATUS[s].label}</span>
          ))}
        </div>
      </div>

      {isLoading && <p className="text-center text-muted-foreground">Carregando...</p>}
      {isError && <p role="alert" className="text-center text-destructive">Não foi possível carregar a agenda. Atualize a página.</p>}

      {view === "dia" && (
        <section className="space-y-3">
          <div className="grid grid-cols-3 divide-x divide-border border-b border-border pb-3 text-sm"><div><p className="text-xs text-muted-foreground">Atendimentos</p><p className="mt-1 font-semibold tabular-nums">{daily.active}</p></div><div className="pl-3"><p className="text-xs text-muted-foreground">Pendentes</p><p className="mt-1 font-semibold tabular-nums">{daily.pending}</p></div><div className="pl-3"><p className="text-xs text-muted-foreground">Previsto</p><p className="mt-1 break-words font-semibold tabular-nums text-primary">{money(daily.expected)}</p></div></div>
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" size="sm" onClick={() => setSummaryOpen(true)}><ClipboardList /> Resumo do dia</Button>
            <ClearAgendaButton className="h-8 px-3 text-xs" />
          </div>
          {(byDate.get(day) ?? []).length === 0 && !isLoading && !isError && (
            <div className="border-b border-border py-12 text-center text-sm text-muted-foreground">
              Nenhum agendamento neste dia.
            </div>
          )}
          <div className="grid gap-3 lg:grid-cols-2">{(byDate.get(day) ?? []).map((a) => <AppointmentCard key={a.id} a={a} onEdit={openEdit} onDuplicate={openDuplicate} />)}</div>
        </section>
      )}

      {view === "semana" && (
        <section className="grid gap-2 md:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor), i)).map((d) => {
            const iso = toISODate(d);
            const list = byDate.get(iso) ?? [];
            const isToday = iso === toISODate(new Date());
            return (
              <Button variant="outline" key={iso} onClick={() => goDay(d)} className={cn("block h-auto min-h-24 min-w-0 whitespace-normal p-2 text-left", isToday && "border-primary")}>
                <p className="text-xs font-semibold capitalize text-muted-foreground">{format(d, "EEE d", { locale: ptBR })}</p>
                <div className="mt-1 space-y-1">
                  {list.length === 0 && <p className="text-xs text-muted-foreground/70">Livre</p>}
                  {list.map((a) => (
                    <div key={a.id} className={cn("truncate rounded-md border px-1.5 py-0.5 text-xs", STATUS[a.status as Status].className)}>
                      {hhmm(a.start_time)} {a.client_name.split(" ")[0]}
                    </div>
                  ))}
                </div>
              </Button>
            );
          })}
        </section>
      )}

      {view === "mes" && (
        <section className="rounded-lg border border-border/60 bg-card p-2 shadow-card">
          <div className="grid grid-cols-7 text-center text-xs font-medium text-muted-foreground">
            {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <div key={i} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {(() => {
              const days: Date[] = [];
              for (let d = startOfWeek(startOfMonth(cursor)); d <= endOfWeek(endOfMonth(cursor)); d = addDays(d, 1)) days.push(d);
              return days.map((d) => {
                const iso = toISODate(d);
                const list = (byDate.get(iso) ?? []);
                const isToday = iso === toISODate(new Date());
                return (
                  <Button variant="ghost" key={iso} onClick={() => goDay(d)}
                    className={cn("flex h-auto min-w-0 aspect-square flex-col items-center justify-start rounded-md p-1 text-sm transition hover:bg-secondary",
                      !isSameMonth(d, cursor) && "text-muted-foreground/50", isToday && "bg-primary text-primary-foreground hover:bg-primary/90")}>
                    <span>{format(d, "d")}</span>
                    <span className="mt-auto flex flex-wrap justify-center gap-0.5">
                      {list.slice(0, 4).map((a) => <span key={a.id} className={cn("h-1.5 w-1.5 rounded-full", STATUS[a.status as Status].dot)} />)}
                    </span>
                  </Button>
                );
              });
            })()}
          </div>
        </section>
      )}

      <AppointmentDialog open={formOpen} onOpenChange={setFormOpen} appointment={editing} defaultDate={day} duplicate={duplicate} />
      <WhatsAppDialog open={summaryOpen} onOpenChange={setSummaryOpen} title="Resumo do dia"
        phone={settings?.owner_whatsapp ?? ""} message={daySummary(day, appts)} />
    </div>
  );
}
