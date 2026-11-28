import { useState } from "react";
import { toast } from "sonner";
import { Check, CheckCheck, MessageCircle, MoreVertical, Pencil, Trash2, X, CalendarClock, Copy, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { STATUS, appointmentMessage, endTime, fmtDateShort, friendlyError, hhmm, money, findConflict, useAppointments, useServices, useSettings, useRefresh, type Appointment, type Status } from "@/lib/studio";
import { WhatsAppDialog } from "./WhatsAppDialog";

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status as Status];
  return <span className={cn("inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium", s.className)}>{s.label}</span>;
}

export function AppointmentCard({ a, onEdit, onDuplicate, showDate }: { a: Appointment; onEdit: (a: Appointment) => void; onDuplicate?: (a: Appointment) => void; showDate?: boolean }) {
  const refresh = useRefresh();
  const [wa, setWa] = useState(false);
  const [del, setDel] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: appts = [] } = useAppointments();
  const { data: services = [] } = useServices();
  const { data: settings } = useSettings();
  const service = services.find((item) => item.id === a.service_id) ?? services.find((item) => item.name === a.service_name);
  const confirmationMessage = appointmentMessage(a, "confirmacao", service?.payment_link);
  const reminderMessage = appointmentMessage(a, "lembrete", service?.payment_link);
  const overlap = a.status !== "cancelado" && findConflict(appts, a, settings?.buffer_min ?? 0);
  const setStatus = async (status: Status) => {
    if (busy) return;
    setBusy(true);
    const { error } = await supabase.from("appointments").update({ status }).eq("id", a.id);
    setBusy(false);
    if (error) return void toast.error(friendlyError(error));
    await refresh("appointments");
    toast.success(`Marcado como ${STATUS[status].label.toLowerCase()}`);
  };
  const remove = async () => {
    const { error } = await supabase.from("appointments").delete().eq("id", a.id);
    if (error) return void toast.error(friendlyError(error));
    await refresh("appointments");
    toast.success("Agendamento excluído com sucesso");
  };
  const s = STATUS[a.status as Status];

  return (
    <div className={cn("flex gap-3 rounded-md border border-border bg-card p-4", a.status === "cancelado" && "opacity-70")}>
      <div className={cn("w-1.5 shrink-0 rounded-full", s.dot)} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold tabular-nums text-primary">
              {showDate && `${fmtDateShort(a.date)} · `}{hhmm(a.start_time)}–{endTime(a)}
            </p>
            <p className="break-words font-medium">{a.client_name}</p>
            <p className="break-words text-sm text-muted-foreground">{a.service_name}{a.price != null && ` · ${money(a.price)}`}</p>
            {a.notes && <p className="mt-1 text-xs text-muted-foreground">“{a.notes}”</p>}
          </div>
          <StatusBadge status={a.status} />
        </div>
        {overlap && <p className="mt-2 flex items-center gap-1 text-xs text-status-pending"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Horário sobreposto</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {a.status === "pendente" && <Button size="sm" variant="soft" disabled={busy} onClick={() => setStatus("confirmado")}><Check /> Confirmar</Button>}
          {(a.status === "pendente" || a.status === "confirmado") && <Button size="sm" variant="soft" disabled={busy} onClick={() => setStatus("concluido")}><CheckCheck /> Concluir</Button>}
          <Button size="sm" variant="whatsapp" onClick={() => setWa(true)} aria-label="Enviar no WhatsApp"><MessageCircle /> WhatsApp</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="sm" variant="ghost" aria-label="Mais ações"><MoreVertical /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit(a)}><Pencil /> Editar</DropdownMenuItem>
              <DropdownMenuItem onClick={() => onEdit(a)}><CalendarClock /> Reagendar</DropdownMenuItem>
              {onDuplicate && <DropdownMenuItem onClick={() => onDuplicate(a)}><Copy /> Duplicar</DropdownMenuItem>}
              {a.status !== "cancelado" && <DropdownMenuItem onClick={() => setCancel(true)}><X /> Cancelar</DropdownMenuItem>}
              {a.status === "cancelado" && <DropdownMenuItem onClick={() => setStatus("pendente")}><Check /> Reativar</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onClick={() => setDel(true)}><Trash2 /> Excluir</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <WhatsAppDialog
        open={wa} onOpenChange={setWa} phone={a.client_phone} message={confirmationMessage}
        templates={[{ label: "Confirmação", text: confirmationMessage }, { label: "Lembrete", text: reminderMessage }]}
      />
      <AlertDialog open={del} onOpenChange={setDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir agendamento?</AlertDialogTitle>
            <AlertDialogDescription>Tem certeza? Esta ação não pode ser desfeita. O horário de {a.client_name} ficará livre.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={remove}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={cancel} onOpenChange={setCancel}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Cancelar agendamento?</AlertDialogTitle><AlertDialogDescription>O atendimento de {a.client_name} será marcado como cancelado e o horário ficará livre. Você poderá reativá-lo depois.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction onClick={() => setStatus("cancelado")}>Confirmar cancelamento</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>
  );
}
