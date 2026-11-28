import { useEffect, useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import {
  STATUS, STATUS_LIST, availableAppointmentSlots, bookingCheck, friendlyError, hhmm, maskPhone, toISODate, toMin,
  useAppointments, useBlocks, useClients, useRefresh, useServices, useSettings,
  type Appointment, type DayHours, type Status,
} from "@/lib/studio";

type Form = {
  client_name: string; client_phone: string; service_id: string; date: string; start_time: string;
  duration_min: string; price: string; status: Status; notes: string;
};
const empty = (date: string): Form => ({
  client_name: "", client_phone: "", service_id: "", date, start_time: "09:00",
  duration_min: "60", price: "", status: "pendente", notes: "",
});

export function AppointmentDialog({
  open, onOpenChange, appointment, defaultDate, defaultClientId, duplicate = false,
}: {
  open: boolean; onOpenChange: (o: boolean) => void; appointment?: Appointment | null;
  defaultDate?: string | undefined; defaultClientId?: string | undefined;
  duplicate?: boolean;
}) {
  const { data: services = [] } = useServices();
  const { data: clients = [] } = useClients();
  const { data: appts = [] } = useAppointments();
  const { data: blocks = [] } = useBlocks();
  const { data: settings } = useSettings();
  const refresh = useRefresh();
  const [f, setF] = useState<Form>(empty(defaultDate ?? toISODate(new Date())));
  const [saving, setSaving] = useState(false);
  const [showAvailableSlots, setShowAvailableSlots] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShowAvailableSlots(false);
    if (appointment) {
      setF({
        client_name: appointment.client_name, client_phone: appointment.client_phone,
        service_id: appointment.service_id ?? "", date: appointment.date, start_time: hhmm(appointment.start_time),
        duration_min: String(appointment.duration_min), price: appointment.price != null ? String(appointment.price) : "",
        status: duplicate ? "pendente" : appointment.status as Status, notes: appointment.notes ?? "",
      });
    } else {
      const base = empty(defaultDate ?? toISODate(new Date()));
      const c = clients.find((x) => x.id === defaultClientId);
      if (c) { base.client_name = c.name; base.client_phone = c.phone; }
      setF(base);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, appointment, defaultDate, defaultClientId, duplicate]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const pickService = (id: string) => {
    const s = services.find((x) => x.id === id);
    setF((p) => ({ ...p, service_id: id, duration_min: s ? String(s.duration_min) : p.duration_min, price: s?.price != null ? String(s.price) : p.price }));
  };
  const onName = (v: string) => {
    const c = clients.find((x) => x.name.toLowerCase() === v.trim().toLowerCase());
    setF((p) => ({ ...p, client_name: v, client_phone: c && !p.client_phone ? c.phone : p.client_phone }));
  };
  const candidate = { id: duplicate ? undefined : appointment?.id, date: f.date, start_time: f.start_time, duration_min: Number(f.duration_min) };
  const warning = bookingCheck(appts, blocks, candidate, f.status, settings?.buffer_min ?? 0).warning;
  const dayHours = (settings?.hours as Record<string, DayHours> | undefined)?.[String(new Date(f.date + "T12:00").getDay())];
  const availableSlots = availableAppointmentSlots(appts, blocks, f.date, dayHours, Number(f.duration_min), settings?.buffer_min ?? 0, duplicate ? undefined : appointment?.id);
  const blocked = bookingCheck(appts, blocks, candidate, f.status, settings?.buffer_min ?? 0).blocked;
  const outsideHours = dayHours?.open && (toMin(f.start_time) < toMin(dayHours.start) || toMin(f.start_time) + Number(f.duration_min) > toMin(dayHours.end));
  const availabilityWarning =
    f.status === "cancelado"
      ? null
      : settings && !dayHours?.open
        ? "O studio está fechado neste dia. Você pode salvar mesmo assim."
        : blocked
          ? `Este horário está bloqueado${blocked.reason ? `: ${blocked.reason}` : ""}. Você pode salvar mesmo assim.`
          : outsideHours
            ? `Este horário fica fora do expediente (${dayHours.start}–${dayHours.end}). Você pode salvar mesmo assim.`
            : warning
              ? `Horário ocupado por ${warning.client_name}, às ${hhmm(warning.start_time)} (inclui o intervalo entre atendimentos). Você pode salvar mesmo assim.`
              : settings && availableSlots.length === 0
                ? "Não há horários livres para esta duração. Você pode salvar mesmo assim."
                : null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const service = services.find((s) => s.id === f.service_id) ?? services.find((s) => s.name === appointment?.service_name);
    if (!f.client_name.trim()) return void toast.error("Informe o nome da cliente.");
    if (!service && !appointment) return void toast.error("Escolha um serviço.");
    const duration = Number(f.duration_min);
    if (!duration || duration <= 0) return void toast.error("Informe a duração.");

    setSaving(true);
    try {
      let client = clients.find((x) => x.name.toLowerCase() === f.client_name.trim().toLowerCase());
      if (!client) {
        const { data, error } = await supabase.from("clients").insert({ name: f.client_name.trim(), phone: f.client_phone }).select().single();
        if (error) throw error;
        client = data;
      }
      const row = {
        client_id: client.id, client_name: f.client_name.trim(), client_phone: f.client_phone,
        service_id: service?.id ?? appointment?.service_id ?? null, service_name: service?.name ?? appointment?.service_name ?? "",
        date: f.date, start_time: f.start_time, duration_min: duration,
        price: f.price === "" ? null : Number(f.price.replace(",", ".")), status: f.status, notes: f.notes || null,
      };
      const { error } = appointment && !duplicate
        ? await supabase.from("appointments").update(row).eq("id", appointment.id)
        : await supabase.from("appointments").insert(row);
      if (error) throw error;
      await refresh("appointments", "clients");
      toast.success("Agendamento salvo");
      onOpenChange(false);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{duplicate ? "Duplicar agendamento" : appointment ? "Editar agendamento" : "Novo agendamento"}</DialogTitle>
          <DialogDescription>Cliente, serviço e horário.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="ap-name">Nome da cliente</Label>
            <Input id="ap-name" list="clients-list" value={f.client_name} onChange={(e) => onName(e.target.value)} autoComplete="off" required />
            <datalist id="clients-list">{clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ap-phone">WhatsApp</Label>
            <Input id="ap-phone" inputMode="tel" placeholder="(11) 90000-0000" value={f.client_phone} onChange={(e) => set("client_phone", maskPhone(e.target.value))} />
          </div>
          <div className="space-y-1.5">
            <Label>Serviço</Label>
            <Select value={f.service_id} onValueChange={pickService}>
              <SelectTrigger><SelectValue placeholder={appointment?.service_name ?? "Escolha o serviço"} /></SelectTrigger>
              <SelectContent>
                {services.filter((s) => s.active).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="ap-date">Data</Label><Input id="ap-date" type="date" value={f.date} onChange={(e) => set("date", e.target.value)} required /></div>
            <div className="space-y-1.5"><Label htmlFor="ap-time">Horário</Label><Input id="ap-time" type="time" step={300} value={f.start_time} onChange={(e) => set("start_time", e.target.value)} required /></div>
            <div className="space-y-1.5"><Label htmlFor="ap-dur">Duração (min)</Label><Input id="ap-dur" type="number" min={5} step={5} value={f.duration_min} onChange={(e) => set("duration_min", e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="ap-price">Valor (R$)</Label><Input id="ap-price" inputMode="decimal" placeholder="Opcional" value={f.price} onChange={(e) => set("price", e.target.value)} /></div>
          </div>
          <div>
            <Button type="button" variant="soft" size="sm" aria-expanded={showAvailableSlots} aria-controls="available-appointment-slots" onClick={() => setShowAvailableSlots((visible) => !visible)}>
              <Clock /> {showAvailableSlots ? "Ocultar horários livres" : "Sugerir horários livres"}
            </Button>
            {showAvailableSlots && (
              <div id="available-appointment-slots" className="mt-2 space-y-2" aria-live="polite">
                {!dayHours?.open ? (
                  <p className="text-sm text-muted-foreground">O studio está fechado neste dia.</p>
                ) : availableSlots.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Não há horários livres para esta duração.</p>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">Toque em um horário disponível:</p>
                    <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto">
                      {availableSlots.map((slot) => (
                        <Button key={slot} type="button" variant={slot === f.start_time ? "hero" : "outline"} size="sm" onClick={() => set("start_time", slot)}>
                          {slot}
                        </Button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
          {availabilityWarning && <div role="alert" className="flex gap-2 rounded-md border border-status-pending/40 bg-status-pending/10 p-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-pending" /><p>{availabilityWarning}</p></div>}
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={f.status} onValueChange={(v) => set("status", v as Status)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUS_LIST.map((s) => <SelectItem key={s} value={s}>{STATUS[s].label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ap-notes">Observações</Label><Textarea id="ap-notes" rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></div>
          <Button type="submit" variant="hero" size="lg" className="w-full" disabled={saving}>{saving ? "Salvando..." : "Salvar agendamento"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
