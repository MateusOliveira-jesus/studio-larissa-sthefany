import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  initializeRemoteBackup,
  isRemoteBackupConfigured,
  signInToBackup,
} from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type GateState = "checking" | "login" | "ready";

export function RemoteStorageGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<GateState>(isRemoteBackupConfigured ? "checking" : "ready");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isRemoteBackupConfigured) return;
    let active = true;
    const expired = () => {
      queryClient.clear();
      setError("Sua sessão terminou. Entre novamente para continuar.");
      setState("login");
    };

    window.addEventListener("backup-session-expired", expired);
    void initializeRemoteBackup().then(
      () => {
        if (active) setState("ready");
      },
      (reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : String(reason));
        setState("login");
      },
    );

    return () => {
      active = false;
      window.removeEventListener("backup-session-expired", expired);
    };
  }, [queryClient]);

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await signInToBackup(password);
      setPassword("");
      queryClient.clear();
      setState("ready");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  if (!isRemoteBackupConfigured || state === "ready") return children;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-soft">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-md bg-primary font-display font-semibold text-primary-foreground">
            LS
          </span>
          <div>
            <h1 className="font-display text-xl font-semibold text-foreground">Larissa Sthefany</h1>
            <p className="text-sm text-muted-foreground">Backup privado do studio</p>
          </div>
        </div>
        {state === "checking" ? (
          <p role="status" className="text-sm text-muted-foreground">
            Conectando ao arquivo privado base-dados.json...
          </p>
        ) : (
          <form onSubmit={login} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Entre com a senha do backup para carregar e sincronizar os dados deste studio.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="backup-password">Senha do backup</Label>
              <Input
                autoComplete="current-password"
                id="backup-password"
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button className="w-full" disabled={busy} type="submit" variant="hero">
              {busy ? "Conectando..." : "Abrir agenda"}
            </Button>
          </form>
        )}
      </section>
    </main>
  );
}
