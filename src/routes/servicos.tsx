import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/studio/AppShell";
import { friendlyError, money, useAppointments, useRefresh, useServices, type Service } from "@/lib/studio";

export const Route = createFileRoute("/servicos")({
  head: () => ({
    meta: [
      { title: "Serviços · Studio Larissa Sthefany" },
      { name: "description", content: "Cadastro de serviços, preços e durações." },
      { property: "og:title", content: "Serviços" },
      { property: "og:description", content: "Cadastro de serviços, preços e durações." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ServicesPage,
});

function ServicesPage() {
  const { data: services = [] } = useServices();
  const { data: appts = [] } = useAppointments();
  const refresh = useRefresh();
  const [editing, setEditing] = useState<Service | null>(null);
  const [open, setOpen] = useState(false);
  const [del, setDel] = useState<Service | null>(null);
  const [f, setF] = useState({ name: "", price: "", duration_min: "60", payment_link: "" });

  const openForm = (s: Service | null) => {
    setEditing(s);
    setF(s ? { name: s.name, price: s.price != null ? String(s.price) : "", duration_min: String(s.duration_min), payment_link: s.payment_link ?? "" } : { name: "", price: "", duration_min: "60", payment_link: "" });
    setOpen(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const paymentLink = f.payment_link.trim();
    if (paymentLink) {
      try {
        if (new URL(paymentLink).protocol !== "https:") throw new Error();
      } catch {
        return void toast.error("Informe um link de pagamento válido iniciado por https://.");
      }
    }
    const row = { name: f.name.trim(), price: f.price === "" ? null : Number(f.price.replace(",", ".")), duration_min: Number(f.duration_min) || 60, payment_link: paymentLink || null };
    if (!row.name) return void toast.error("Informe o nome do serviço.");
    const { error } = editing ? await supabase.from("services").update(row).eq("id", editing.id) : await supabase.from("services").insert(row);
    if (error) return void toast.error(friendlyError(error));
    await refresh("services");
    toast.success("Serviço salvo");
    setOpen(false);
  };
  const usage = (s: Service) => appts.filter((a) => a.service_id === s.id).length;
  const remove = async () => {
    if (!del) return;
    const { error } = await supabase.from("services").delete().eq("id", del.id);
    if (error) return void toast.error(friendlyError(error));
    await refresh("services", "appointments");
    toast.success("Serviço excluído com sucesso");
    setDel(null);
  };

  return (
    <div>
      <PageTitle title="Serviços"><Button variant="hero" onClick={() => openForm(null)}><Plus /> Novo serviço</Button></PageTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        {services.map((s) => (
          <div key={s.id} className="flex items-center justify-between rounded-md border border-border bg-card p-4">
            <div>
              <p className="font-display text-xl font-semibold">{s.name}</p>
              <p className="text-sm text-muted-foreground">{s.price != null ? money(s.price) : "Sem valor"} · {s.duration_min} min</p>
              {s.payment_link && <a href={s.payment_link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"><Link2 className="h-3.5 w-3.5" /> Link de pagamento</a>}
            </div>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" aria-label={`Editar ${s.name}`} onClick={() => openForm(s)}><Pencil /></Button>
              <Button size="icon" variant="danger-soft" aria-label={`Excluir ${s.name}`} onClick={() => setDel(s)}><Trash2 /></Button>
            </div>
          </div>
        ))}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="font-display text-2xl">{editing ? "Editar serviço" : "Novo serviço"}</DialogTitle><DialogDescription>Nome, preço, duração e link opcional para pagamento.</DialogDescription></DialogHeader>
          <form onSubmit={save} className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="sv-name">Nome</Label><Input id="sv-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="sv-price">Preço (R$)</Label><Input id="sv-price" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="sv-dur">Duração (min)</Label><Input id="sv-dur" type="number" min={5} step={5} value={f.duration_min} onChange={(e) => setF({ ...f, duration_min: e.target.value })} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="sv-payment-link">Link de pagamento (opcional)</Label><Input id="sv-payment-link" type="url" inputMode="url" placeholder="https://..." value={f.payment_link} onChange={(e) => setF({ ...f, payment_link: e.target.value })} /><p className="text-xs text-muted-foreground">O link será incluído nas mensagens de confirmação e lembrete.</p></div>
            <Button type="submit" variant="hero" className="w-full">Salvar</Button>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{del?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {del && usage(del) > 0
                ? `Este serviço aparece em ${usage(del)} agendamento(s). Eles serão mantidos no histórico com o nome do serviço. `
                : ""}
              Tem certeza? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={remove}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
