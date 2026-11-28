import { useRef, useState } from "react";
import { toast } from "sonner";
import { Download, Upload, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  isRemoteBackupConfigured,
  signOutFromBackup,
  supabase,
} from "@/integrations/supabase/client";
import {
  download,
  fullBackup,
  parseAppointmentBackup,
  toISODate,
  useAppointments,
  useBlocks,
  useClients,
  useServices,
  useSettings,
  useRefresh,
} from "@/lib/studio";

export function BackupPanel() {
  const appts = useAppointments(),
    clients = useClients(),
    services = useServices(),
    blocks = useBlocks(),
    settings = useSettings();
  const refresh = useRefresh();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof parseAppointmentBackup> | null>(null);
  const [busy, setBusy] = useState(false);
  const unavailable = [appts, clients, services, blocks, settings].some(
    (q) => q.isLoading || q.isError,
  );
  const saveBackup = async () => {
    const results = await Promise.all([
      appts.refetch(),
      clients.refetch(),
      services.refetch(),
      blocks.refetch(),
      settings.refetch(),
    ]);
    if (results.some((q) => q.isError)) throw new Error("Não foi possível carregar o backup.");
    const [a, c, s, b, st] = results;
    if (!a?.data || !c?.data || !s?.data || !b?.data) throw new Error("Backup incompleto.");
    download(
      `backup-completo-${toISODate(new Date())}.json`,
      fullBackup({
        appointments: a.data,
        clients: c.data,
        services: s.data,
        blocks: b.data,
        settings: st?.data ?? null,
      }),
      "application/json",
    );
  };
  const backup = async () => {
    setBusy(true);
    try {
      await saveBackup();
      toast.success("Backup completo baixado");
    } catch {
      toast.error("Não foi possível baixar o backup. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };
  const loadFile = async (file?: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return void toast.error("O arquivo deve ter até 10 MB.");
    try {
      setPending(parseAppointmentBackup(await file.text()));
    } catch {
      toast.error("Arquivo inválido. Escolha um backup JSON de agendamentos desta agenda.");
    }
  };
  const restore = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await saveBackup();
      const rows = pending.map((a) => ({
        ...a,
        client_id: clients.data?.some((c) => c.id === a.client_id) ? a.client_id : null,
        service_id: services.data?.some((s) => s.id === a.service_id) ? a.service_id : null,
      }));
      const { error } = await supabase.from("appointments").upsert(rows, { onConflict: "id" });
      if (error) throw error;
      await refresh("appointments");
      toast.success(`${rows.length} agendamento(s) importado(s)`);
      setPending(null);
    } catch {
      toast.error("Não foi possível importar. Nenhum lote parcial foi salvo.");
    } finally {
      setBusy(false);
    }
  };
  const replaced =
    pending?.filter((a) => appts.data?.some((current) => current.id === a.id)).length ?? 0;
  return (
    <section className="space-y-3 border-t border-border pt-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <ShieldCheck className="h-5 w-5 text-primary" /> Exportação e backup
      </h2>
      {isRemoteBackupConfigured && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/20 bg-primary/5 p-3 text-sm">
          <span>
            Sincronização automática ativa: cada alteração é salva no arquivo privado{" "}
            <strong>base-dados.json</strong>.
          </span>
          <Button variant="outline" size="sm" onClick={signOutFromBackup}>
            Sair do backup
          </Button>
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Backup completo: agendamentos, clientes, serviços, bloqueios e configurações.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={unavailable || busy} onClick={backup}>
          <Download /> {busy ? "Aguarde..." : "Baixar backup completo"}
        </Button>
        <Button
          variant="soft"
          disabled={unavailable || busy}
          onClick={() => input.current?.click()}
        >
          <Upload /> Importar agendamentos
        </Button>
      </div>
      <input
        ref={input}
        className="hidden"
        type="file"
        accept=".json,application/json"
        aria-label="Arquivo de backup"
        onChange={(e) => {
          void loadFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {unavailable && (
        <p className="text-sm text-muted-foreground">
          Aguarde os dados carregarem. Se houver falha, atualize a página.
        </p>
      )}
      <AlertDialog
        open={pending !== null}
        onOpenChange={(o) => {
          if (!o && !busy) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Importar {pending?.length} agendamento(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              {replaced} registro(s) existente(s) serão atualizados; os demais serão adicionados.
              Nenhum agendamento será apagado. Clientes, serviços, bloqueios e configurações não
              serão alterados. Um backup atual será baixado antes da importação.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void restore();
              }}
            >
              {busy ? "Importando..." : "Confirmar importação"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
