import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Download, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { STATUS, download, friendlyError, toCSV, toISODate, useAppointments, useRefresh, type Status } from "@/lib/studio";

type Mode = "dia" | "periodo" | "status" | "tudo";

export function ClearAgendaButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger-soft" className={className} onClick={() => setOpen(true)}><Trash2 /> Limpar Agenda</Button>
      <ClearAgendaDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export function ClearAgendaDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: appts = [] } = useAppointments();
  const refresh = useRefresh();
  const today = toISODate(new Date());
  const [mode, setMode] = useState<Mode>("dia");
  const [day, setDay] = useState(today);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [status, setStatus] = useState<Status>("cancelado");
  const [typed, setTyped] = useState("");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);

  const targets = useMemo(() => appts.filter((a) => {
    if (mode === "dia") return a.date === day;
    if (mode === "periodo") return a.date >= from && a.date <= to;
    if (mode === "status") return a.status === status;
    return true;
  }), [appts, mode, day, from, to, status]);

  const confirmed = typed.trim().toUpperCase() === "CONFIRMAR" || ack;

  const backup = (kind: "json" | "csv") => {
    const stamp = toISODate(new Date());
    if (kind === "json") download(`backup-agenda-${stamp}.json`, JSON.stringify(targets, null, 2), "application/json");
    else download(`backup-agenda-${stamp}.csv`, toCSV(targets), "text/csv");
  };

  const run = async () => {
    if (!targets.length) return undefined;
    setBusy(true);
    const ids = targets.map((t) => t.id);
    let error = null;
    for (let i = 0; i < ids.length && !error; i += 200) {
      ({ error } = await supabase.from("appointments").delete().in("id", ids.slice(i, i + 200)));
    }
    setBusy(false);
    if (error) return void toast.error(friendlyError(error));
    await refresh("appointments");
    toast.success(`Agenda limpa com sucesso — ${ids.length} agendamentos removidos`);
    setTyped(""); setAck(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-destructive">Limpar agenda</DialogTitle>
          <DialogDescription>Clientes e serviços não são apagados. A exclusão é permanente.</DialogDescription>
        </DialogHeader>
        <RadioGroup value={mode} onValueChange={(v) => setMode(v as Mode)} className="gap-2">
          {([["dia", "Um dia específico"], ["periodo", "Um período"], ["status", "Por status"], ["tudo", "Tudo"]] as const).map(([v, l]) => (
            <Label key={v} className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-3 has-[[data-state=checked]]:border-primary">
              <RadioGroupItem value={v} /> {l}
            </Label>
          ))}
        </RadioGroup>
        {mode === "dia" && <div className="space-y-1.5"><Label htmlFor="cl-day">Dia</Label><Input id="cl-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} /></div>}
        {mode === "periodo" && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="cl-from">De</Label><Input id="cl-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="cl-to">Até</Label><Input id="cl-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          </div>
        )}
        {mode === "status" && (
          <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
            <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>{(["cancelado", "concluido", "pendente"] as Status[]).map((s) => <SelectItem key={s} value={s}>Só {STATUS[s].label.toLowerCase()}s</SelectItem>)}</SelectContent>
          </Select>
        )}
        <div className="rounded-md bg-destructive-soft p-3 text-center text-destructive">
          <strong className="text-2xl">{targets.length}</strong> agendamento(s) serão apagados
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="flex-1" disabled={!targets.length} onClick={() => backup("json")}><Download /> Backup .json</Button>
          <Button variant="outline" size="sm" className="flex-1" disabled={!targets.length} onClick={() => backup("csv")}><Download /> Backup .csv</Button>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cl-confirm">Digite CONFIRMAR</Label>
          <Input id="cl-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </div>
        <Label className="flex items-center gap-2 text-sm font-normal">
          <Checkbox checked={ack} onCheckedChange={(v) => setAck(v === true)} /> Entendo que esta ação é permanente
        </Label>
        <Button variant="destructive" size="lg" disabled={!confirmed || !targets.length || busy} onClick={run}>
          <Trash2 /> {busy ? "Apagando..." : `Apagar ${targets.length} agendamento(s)`}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
