import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarPlus, MessageCircle, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/studio/AppShell";
import { StatusBadge } from "@/components/studio/AppointmentCard";
import { AppointmentDialog } from "@/components/studio/AppointmentDialog";
import { WhatsAppDialog } from "@/components/studio/WhatsAppDialog";
import { appointmentMessage, fmtDateShort, friendlyError, hhmm, maskPhone, toISODate, useAppointments, useClients, useRefresh, type Client } from "@/lib/studio";

export const Route = createFileRoute("/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes · Studio Larissa Sthefany" },
      { name: "description", content: "Cadastro e histórico das clientes." },
      { property: "og:title", content: "Clientes" },
      { property: "og:description", content: "Cadastro e histórico das clientes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClientsPage,
});

function ClientsPage() {
  const { data: clients = [] } = useClients();
  const { data: appts = [] } = useAppointments();
  const refresh = useRefresh();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Client | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [f, setF] = useState({ name: "", phone: "", email: "", notes: "" });
  const [del, setDel] = useState<Client | null>(null);
  const [delMode, setDelMode] = useState<"cadastro" | "tudo">("cadastro");
  const [wa, setWa] = useState(false);
  const [apOpen, setApOpen] = useState(false);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const d = q.replace(/\D/g, "");
    return clients.filter((c) => !t || c.name.toLowerCase().includes(t) || (d && c.phone.replace(/\D/g, "").includes(d)));
  }, [clients, q]);

  const history = sel ? appts.filter((a) => a.client_id === sel.id).sort((a, b) => (b.date + b.start_time).localeCompare(a.date + a.start_time)) : [];
  const next = history.filter((a) => a.date >= toISODate(new Date()) && a.status !== "cancelado").at(-1);

  const openForm = (c: Client | null) => {
    setEditing(c);
    setF(c ? { name: c.name, phone: c.phone, email: c.email ?? "", notes: c.notes ?? "" } : { name: "", phone: "", email: "", notes: "" });
    setFormOpen(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const row = { name: f.name.trim(), phone: f.phone, email: f.email || null, notes: f.notes || null };
    const res = editing ? await supabase.from("clients").update(row).eq("id", editing.id).select().single() : await supabase.from("clients").insert(row).select().single();
    if (res.error) return void toast.error(friendlyError(res.error));
    if (editing) await supabase.from("appointments").update({ client_name: row.name, client_phone: row.phone }).eq("client_id", editing.id);
    await refresh("clients", "appointments");
    if (sel && editing && sel.id === editing.id) setSel(res.data);
    toast.success("Cliente salva");
    setFormOpen(false);
  };
  const remove = async () => {
    if (!del) return;
    if (delMode === "tudo") {
      const { error } = await supabase.from("appointments").delete().eq("client_id", del.id);
      if (error) return void toast.error(friendlyError(error));
    }
    const { error } = await supabase.from("clients").delete().eq("id", del.id);
    if (error) return void toast.error(friendlyError(error));
    await refresh("clients", "appointments");
    toast.success("Cliente excluída com sucesso");
    setDel(null); setSel(null);
  };

  const first = sel?.name.split(" ")[0] ?? "";
  const templates = sel ? [
    ...(next ? [{ label: "Confirmação", text: appointmentMessage(next) }, { label: "Lembrete", text: appointmentMessage(next, "lembrete") }] : []),
    { label: "Mensagem livre", text: `Oi, ${first}! Tudo bem? Aqui é a Larissa, do Studio Larissa Sthefany 💕` },
  ] : [];

  return (
    <div>
      <PageTitle title="Clientes"><Button variant="hero" onClick={() => openForm(null)}><Plus /> Nova cliente</Button></PageTitle>
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input className="bg-card pl-9" placeholder="Buscar por nome ou telefone" aria-label="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {list.map((c) => (
          <button key={c.id} onClick={() => setSel(c)} className="flex items-center gap-3 rounded-md border border-border bg-card p-3 text-left transition hover:border-primary">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-lg font-semibold text-secondary-foreground">{c.name[0]}</span>
            <span className="min-w-0">
              <span className="block truncate font-medium">{c.name}</span>
              <span className="block text-sm text-muted-foreground">{c.phone || "Sem telefone"}</span>
            </span>
          </button>
        ))}
        {list.length === 0 && <p className="text-muted-foreground">Nenhuma cliente encontrada.</p>}
      </div>

      <Sheet open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {sel && (
            <>
              <SheetHeader>
                <SheetTitle className="font-display text-3xl">{sel.name}</SheetTitle>
                <SheetDescription>{sel.phone}{sel.email && ` · ${sel.email}`}</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-6">
                {sel.notes && <p className="rounded-md bg-muted p-3 text-sm">{sel.notes}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="whatsapp" onClick={() => setWa(true)}><MessageCircle /> WhatsApp</Button>
                  <Button variant="soft" onClick={() => setApOpen(true)}><CalendarPlus /> Agendar</Button>
                  <Button variant="outline" onClick={() => openForm(sel)}><Pencil /> Editar</Button>
                  <Button variant="danger-soft" onClick={() => { setDelMode("cadastro"); setDel(sel); }}><Trash2 /> Excluir</Button>
                </div>
                <div>
                  <h2 className="mb-2 text-xl font-semibold">Histórico ({history.length})</h2>
                  <div className="space-y-2">
                    {history.length === 0 && <p className="text-sm text-muted-foreground">Nenhum agendamento ainda.</p>}
                    {history.map((a) => (
                      <div key={a.id} className="flex items-center justify-between rounded-md border border-border p-2 text-sm">
                        <span><strong>{fmtDateShort(a.date)}</strong> {hhmm(a.start_time)} · {a.service_name}</span>
                        <StatusBadge status={a.status} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="font-display text-2xl">{editing ? "Editar cliente" : "Nova cliente"}</DialogTitle><DialogDescription>Dados de contato.</DialogDescription></DialogHeader>
          <form onSubmit={save} className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="cl-name">Nome</Label><Input id="cl-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
            <div className="space-y-1.5"><Label htmlFor="cl-phone">WhatsApp</Label><Input id="cl-phone" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: maskPhone(e.target.value) })} /></div>
            <div className="space-y-1.5"><Label htmlFor="cl-email">E-mail (opcional)</Label><Input id="cl-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="cl-notes">Observações</Label><Textarea id="cl-notes" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
            <Button type="submit" variant="hero" className="w-full">Salvar</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl text-destructive">Excluir {del?.name}?</DialogTitle>
            <DialogDescription>Escolha o que acontece com os agendamentos dela. Esta ação não pode ser desfeita.</DialogDescription>
          </DialogHeader>
          <RadioGroup value={delMode} onValueChange={(v) => setDelMode(v as "cadastro" | "tudo")} className="gap-2">
            <Label className="flex cursor-pointer gap-3 rounded-md border border-border p-3 has-[[data-state=checked]]:border-primary">
              <RadioGroupItem value="cadastro" className="mt-0.5" />
              <span><strong className="block">Excluir só o cadastro</strong><span className="font-normal text-muted-foreground">Os agendamentos antigos continuam na agenda e no resumo, com o nome dela.</span></span>
            </Label>
            <Label className="flex cursor-pointer gap-3 rounded-md border border-border p-3 has-[[data-state=checked]]:border-destructive">
              <RadioGroupItem value="tudo" className="mt-0.5" />
              <span><strong className="block">Excluir a cliente e todos os agendamentos</strong><span className="font-normal text-muted-foreground">Apaga também {del ? appts.filter((a) => a.client_id === del.id).length : 0} agendamento(s) e libera os horários.</span></span>
            </Label>
          </RadioGroup>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setDel(null)}>Voltar</Button>
            <Button variant="destructive" className="flex-1" onClick={remove}>Excluir</Button>
          </div>
        </DialogContent>
      </Dialog>

      {sel && <WhatsAppDialog open={wa} onOpenChange={setWa} phone={sel.phone} message={templates[0]?.text ?? ""} templates={templates} />}
      <AppointmentDialog open={apOpen} onOpenChange={setApOpen} defaultClientId={sel?.id} />
    </div>
  );
}
