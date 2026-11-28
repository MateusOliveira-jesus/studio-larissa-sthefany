import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/studio/AppShell";
import { ClearAgendaButton } from "@/components/studio/ClearAgendaDialog";
import { BackupPanel } from "@/components/studio/BackupPanel";
import { WEEKDAYS, fmtDateShort, friendlyError, hhmm, maskPhone, toISODate, useBlocks, useRefresh, useSettings, type DayHours } from "@/lib/studio";

export const Route = createFileRoute("/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações · Studio Larissa Sthefany" },
      { name: "description", content: "Horários de funcionamento, bloqueios e WhatsApp." },
      { property: "og:title", content: "Configurações" },
      { property: "og:description", content: "Horários de funcionamento, bloqueios e WhatsApp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const defaultHours = (): Record<string, DayHours> =>
  Object.fromEntries(WEEKDAYS.map((_, i) => [String(i), { open: i !== 0, start: "09:00", end: "18:00" }]));

function SettingsPage() {
  const { data: settings } = useSettings();
  const { data: blocks = [] } = useBlocks();
  const refresh = useRefresh();
  const [hours, setHours] = useState<Record<string, DayHours>>(defaultHours());
  const [wa, setWa] = useState("");
  const [buffer, setBuffer] = useState("0");
  const [b, setB] = useState({ date: toISODate(new Date()), allDay: true, start: "12:00", end: "13:00", reason: "" });

  useEffect(() => {
    if (!settings) return;
    setHours({ ...defaultHours(), ...(settings.hours as Record<string, DayHours>) });
    setWa(settings.owner_whatsapp);
    setBuffer(String(settings.buffer_min));
  }, [settings]);

  const save = async () => {
    const { error } = await supabase.from("settings").upsert({ id: 1, hours, owner_whatsapp: wa, buffer_min: Number(buffer) || 0 });
    if (error) return void toast.error(friendlyError(error));
    await refresh("settings");
    toast.success("Configurações salvas");
  };
  const addBlock = async () => {
    const row = { date: b.date, start_time: b.allDay ? null : b.start, end_time: b.allDay ? null : b.end, reason: b.reason || null };
    const { error } = await supabase.from("blocks").insert(row);
    if (error) return void toast.error(friendlyError(error));
    await refresh("blocks");
    toast.success("Horário bloqueado");
    setB({ ...b, reason: "" });
  };
  const removeBlock = async (id: string) => {
    const { error } = await supabase.from("blocks").delete().eq("id", id);
    if (error) return void toast.error(friendlyError(error));
    await refresh("blocks");
    toast.success("Bloqueio removido");
  };
  const upd = (i: number, p: Partial<DayHours>) => setHours((h) => ({ ...h, [String(i)]: { ...(h[String(i)] ?? { open: false, start: "09:00", end: "18:00" }), ...p } }));

  return (
    <div className="space-y-5">
      <PageTitle title="Configurações" />

      <section className="space-y-3 border-t border-border pt-4">
        <h2 className="text-lg font-semibold">Funcionamento</h2>
        {WEEKDAYS.map((d, i) => {
          const h = hours[String(i)] ?? { open: false, start: "09:00", end: "18:00" };
          return (
            <div key={d} className="flex flex-wrap items-center gap-2">
              <Label className="flex w-32 items-center gap-2"><Switch checked={h.open} onCheckedChange={(v) => upd(i, { open: v })} aria-label={`Aberto ${d}`} />{d}</Label>
              {h.open ? (
                <div className="flex items-center gap-1">
                  <Input type="time" className="w-28" aria-label={`Abre ${d}`} value={h.start} onChange={(e) => upd(i, { start: e.target.value })} />
                  <span className="text-muted-foreground">às</span>
                  <Input type="time" className="w-28" aria-label={`Fecha ${d}`} value={h.end} onChange={(e) => upd(i, { end: e.target.value })} />
                </div>
              ) : <span className="text-sm text-muted-foreground">Fechado</span>}
            </div>
          );
        })}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="st-buffer">Intervalo entre atendimentos (min)</Label><Input id="st-buffer" type="number" min={0} step={5} value={buffer} onChange={(e) => setBuffer(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="st-wa">Seu WhatsApp (resumo do dia)</Label><Input id="st-wa" inputMode="tel" value={wa} onChange={(e) => setWa(maskPhone(e.target.value))} /></div>
        </div>
        <Button variant="hero" onClick={save}>Salvar configurações</Button>
      </section>

      <section className="space-y-3 border-t border-border pt-4">
        <h2 className="text-lg font-semibold">Folgas e bloqueios</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="bl-date">Data</Label><Input id="bl-date" type="date" value={b.date} onChange={(e) => setB({ ...b, date: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="bl-reason">Motivo</Label><Input id="bl-reason" placeholder="Ex.: Feriado" value={b.reason} onChange={(e) => setB({ ...b, reason: e.target.value })} /></div>
        </div>
        <Label className="flex items-center gap-2"><Switch checked={b.allDay} onCheckedChange={(v) => setB({ ...b, allDay: v })} /> Dia inteiro</Label>
        {!b.allDay && (
          <div className="flex items-center gap-1">
            <Input type="time" className="w-28" aria-label="Início do bloqueio" value={b.start} onChange={(e) => setB({ ...b, start: e.target.value })} />
            <span className="text-muted-foreground">às</span>
            <Input type="time" className="w-28" aria-label="Fim do bloqueio" value={b.end} onChange={(e) => setB({ ...b, end: e.target.value })} />
          </div>
        )}
        <Button variant="soft" onClick={addBlock}><Plus /> Bloquear</Button>
        <div className="space-y-2">
          {blocks.map((x) => (
            <div key={x.id} className="flex items-center justify-between rounded-md border border-border p-2 text-sm">
              <span><strong>{fmtDateShort(x.date)}</strong> · {x.start_time && x.end_time ? `${hhmm(x.start_time)}–${hhmm(x.end_time)}` : "Dia inteiro"}{x.reason && ` · ${x.reason}`}</span>
              <Button size="sm" variant="ghost" onClick={() => removeBlock(x.id)}>Reabrir</Button>
            </div>
          ))}
        </div>
      </section>

      <BackupPanel />
      <section className="space-y-2 border-t border-destructive/30 pt-4">
        <h2 className="text-lg font-semibold text-destructive">Zona de limpeza</h2>
        <p className="text-sm text-muted-foreground">Apague agendamentos antigos com backup. Clientes e serviços são mantidos.</p>
        <ClearAgendaButton />
      </section>
    </div>
  );
}
