import type { Tables } from "./types";

type TableName = "appointments" | "clients" | "services" | "blocks" | "settings";
type LocalTables = {
  appointments: Tables<"appointments">[];
  clients: Tables<"clients">[];
  services: Tables<"services">[];
  blocks: Tables<"blocks">[];
  settings: Tables<"settings">[];
};
type Filter = { column: string; value: unknown; values?: unknown[] };
type QueryResult<T> = {
  data: T | null;
  error: { message: string } | null;
};
type LocalStore = LocalTables;

const STORAGE_KEY = "studio-larissa-sthefany-data-v1";
const SESSION_KEY = "studio-larissa-sthefany-backup-session";
const SYNCED_SHA_KEY = "studio-larissa-sthefany-backup-sha";
const BACKUP_API_URL = import.meta.env["VITE_BACKUP_API_URL"]?.replace(/\/+$/, "") ?? "";
const defaultHours = Object.fromEntries(
  Array.from({ length: 7 }, (_, day) => [
    String(day),
    { open: day !== 0, start: "09:00", end: "18:00" },
  ]),
);
let remoteFileSha: string | null = null;
let initialization: Promise<void> | null = null;
let writeQueue: Promise<void> = Promise.resolve();

export const isRemoteBackupConfigured = Boolean(BACKUP_API_URL);

function accessToken(): string | null {
  return typeof window === "undefined" ? null : window.sessionStorage.getItem(SESSION_KEY);
}

async function backupRequest(path: string, init: RequestInit = {}, token = accessToken()) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${BACKUP_API_URL}${path}`, { ...init, headers });
  if (response.status === 401 && typeof window !== "undefined") {
    window.sessionStorage.removeItem(SESSION_KEY);
    initialization = null;
    window.dispatchEvent(new Event("backup-session-expired"));
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Falha na sincronização do backup (${response.status}).`);
  }
  return response.json() as Promise<Record<string, unknown>>;
}

function isLocalStore(value: unknown): value is LocalStore {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<LocalStore>;
  return ["appointments", "clients", "services", "blocks", "settings"].every((key) =>
    Array.isArray(candidate[key as keyof LocalStore]),
  );
}

export async function signInToBackup(password: string): Promise<void> {
  if (!BACKUP_API_URL || typeof window === "undefined") {
    throw new Error("O backup automático ainda não está configurado.");
  }
  const result = await backupRequest(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ password }),
    },
    null,
  );
  const token = result["token"];
  if (typeof token !== "string" || !token) {
    throw new Error("O serviço de backup retornou uma sessão inválida.");
  }
  window.sessionStorage.setItem(SESSION_KEY, token);
  remoteFileSha = null;
  initialization = null;
  await initializeRemoteBackup();
}

export function signOutFromBackup() {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(SESSION_KEY);
  initialization = null;
  remoteFileSha = null;
  if (typeof window !== "undefined") window.dispatchEvent(new Event("backup-session-expired"));
}

export function initializeRemoteBackup(): Promise<void> {
  if (!BACKUP_API_URL || typeof window === "undefined") return Promise.resolve();
  if (initialization) return initialization;

  initialization = (async () => {
    const token = accessToken();
    if (!token) throw new Error("Entre com a senha para acessar o backup.");
    const result = await backupRequest("/api/data", { method: "GET" }, token);
    const remoteData: unknown = result["data"];
    remoteFileSha = typeof result["sha"] === "string" ? result["sha"] : null;

    const localStore = readStore();
    const localHasData =
      localStore.appointments.length > 0 ||
      localStore.clients.length > 0 ||
      localStore.services.length > 0 ||
      localStore.blocks.length > 0 ||
      JSON.stringify(localStore.settings) !== JSON.stringify(emptyStore().settings);
    const remoteIsEmpty =
      remoteData == null ||
      (isLocalStore(remoteData) &&
        remoteData.appointments.length === 0 &&
        remoteData.clients.length === 0 &&
        remoteData.services.length === 0 &&
        remoteData.blocks.length === 0);

    if (remoteIsEmpty && localHasData && !window.localStorage.getItem(SYNCED_SHA_KEY)) {
      await persistStore(localStore, token);
      return;
    }
    if (remoteData == null) {
      await persistStore(localStore, token);
      return;
    }
    if (!isLocalStore(remoteData)) {
      throw new Error("O arquivo base-dados.json contém dados inválidos.");
    }
    const defaults = emptyStore();
    const normalized: LocalStore = {
      appointments: remoteData.appointments,
      clients: remoteData.clients,
      services: remoteData.services,
      blocks: remoteData.blocks,
      settings: remoteData.settings.length
        ? remoteData.settings.map((item) => ({
            ...defaults.settings[0],
            ...item,
            hours: {
              ...defaultHours,
              ...(typeof item.hours === "object" && item.hours !== null ? item.hours : {}),
            },
          }))
        : defaults.settings,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    if (remoteFileSha) window.localStorage.setItem(SYNCED_SHA_KEY, remoteFileSha);
  })().catch((error: unknown) => {
    initialization = null;
    throw error;
  });
  return initialization;
}

async function persistStore(store: LocalStore, token = accessToken()) {
  if (typeof window === "undefined") {
    throw new Error("Os dados só podem ser alterados no navegador.");
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Não foi possível salvar neste navegador: ${message}`);
  }

  if (BACKUP_API_URL) {
    if (!token) throw new Error("Entre novamente para salvar o backup.");
    const write = writeQueue.then(async () => {
      const result = await backupRequest(
        "/api/data",
        {
          method: "PUT",
          body: JSON.stringify({ data: store, sha: remoteFileSha }),
        },
        token,
      );
      remoteFileSha = typeof result["sha"] === "string" ? result["sha"] : null;
      if (remoteFileSha) window.localStorage.setItem(SYNCED_SHA_KEY, remoteFileSha);
    });
    writeQueue = write.then(
      () => undefined,
      () => undefined,
    );
    await write;
  }
  window.dispatchEvent(new Event("studio-data-updated"));
}

function emptyStore(): LocalStore {
  return {
    appointments: [],
    clients: [],
    services: [],
    blocks: [],
    settings: [
      {
        id: 1,
        hours: defaultHours,
        owner_whatsapp: "",
        buffer_min: 0,
      },
    ],
  };
}

function readStore(): LocalStore {
  if (typeof window === "undefined") return emptyStore();
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return emptyStore();

  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Os dados salvos localmente estão inválidos.");
  }
  const saved = parsed as Partial<LocalStore>;
  const defaults = emptyStore();
  const storedSettings: unknown = saved.settings;
  const settings: Tables<"settings">[] = Array.isArray(storedSettings)
    ? (storedSettings as Tables<"settings">[])
    : storedSettings && typeof storedSettings === "object"
      ? [{ ...defaults.settings[0], ...storedSettings } as Tables<"settings">]
      : defaults.settings;

  return {
    appointments: Array.isArray(saved.appointments) ? saved.appointments : [],
    clients: Array.isArray(saved.clients) ? saved.clients : [],
    services: Array.isArray(saved.services) ? saved.services : [],
    blocks: Array.isArray(saved.blocks) ? saved.blocks : [],
    settings: settings.map((item) => ({
      ...defaults.settings[0],
      ...item,
      hours: {
        ...defaultHours,
        ...(typeof item.hours === "object" && item.hours !== null ? item.hours : {}),
      },
    })),
  };
}

function createId() {
  return (
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
  );
}

function rowValue(row: object, column: string): unknown {
  return (row as Record<string, unknown>)[column];
}

function matches(row: object, filters: Filter[]) {
  return filters.every(({ column, value, values }) => {
    const actual = rowValue(row, column);
    if (values) return values.includes(actual);
    return actual === value;
  });
}

class LocalQuery<T extends object> implements PromiseLike<QueryResult<T[]>> {
  private operation: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private filters: Filter[] = [];
  private orders: { column: string; ascending: boolean }[] = [];
  private payload: Partial<T> | Partial<T>[] = {};
  private returning = false;

  constructor(private readonly table: TableName) {}

  select(_columns = "*"): this {
    this.returning = true;
    return this;
  }

  insert(values: Partial<T> | Partial<T>[]): this {
    this.operation = "insert";
    this.payload = values;
    return this;
  }

  update(values: Partial<T>): this {
    this.operation = "update";
    this.payload = values;
    return this;
  }

  upsert(values: Partial<T> | Partial<T>[], _options?: { onConflict?: string }): this {
    this.operation = "upsert";
    this.payload = values;
    return this;
  }

  delete(): this {
    this.operation = "delete";
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, value });
    return this;
  }

  in(column: string, values: unknown[]): this {
    this.filters.push({ column, value: undefined, values });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.orders.push({ column, ascending: options?.ascending ?? true });
    return this;
  }

  async single(): Promise<{ data: T; error: { message: string } | null }> {
    const result = await this.execute();
    return { data: result.data?.[0] as T, error: result.error };
  }

  async maybeSingle(): Promise<QueryResult<T>> {
    return this.single();
  }

  then<TResult1 = QueryResult<T[]>, TResult2 = never>(
    onfulfilled?: ((value: QueryResult<T[]>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled ?? undefined, onrejected ?? undefined);
  }

  private async execute(): Promise<QueryResult<T[]>> {
    try {
      await initializeRemoteBackup();
      const store = readStore();
      const rows = store[this.table] as T[];
      let result: T[];

      if (this.operation === "select") {
        result = rows.filter((row) => matches(row, this.filters));
      } else if (this.operation === "insert") {
        const values = Array.isArray(this.payload) ? this.payload : [this.payload];
        const inserted = values.map((value) => this.withDefaults(value));
        rows.push(...inserted);
        result = inserted;
        await persistStore(store);
      } else if (this.operation === "update") {
        result = rows.filter((row) => matches(row, this.filters));
        for (const row of result) Object.assign(row, this.payload);
        await persistStore(store);
      } else if (this.operation === "delete") {
        result = rows.filter((row) => matches(row, this.filters));
        const remaining = rows.filter((row) => !matches(row, this.filters));
        if (this.table === "appointments")
          store.appointments = remaining as LocalTables["appointments"];
        else if (this.table === "clients") store.clients = remaining as LocalTables["clients"];
        else if (this.table === "services") store.services = remaining as LocalTables["services"];
        else if (this.table === "blocks") store.blocks = remaining as LocalTables["blocks"];
        else store.settings = remaining as LocalTables["settings"];
        await persistStore(store);
      } else {
        const values = Array.isArray(this.payload) ? this.payload : [this.payload];
        result = values.map((value) => {
          const record = this.withDefaults(value);
          const conflictColumn = this.table === "settings" ? "id" : "id";
          const index = rows.findIndex(
            (row) => rowValue(row, conflictColumn) === rowValue(record, conflictColumn),
          );
          if (index >= 0) {
            rows[index] = { ...rows[index], ...record };
            return rows[index];
          }
          rows.push(record);
          return record;
        });
        await persistStore(store);
      }

      for (const { column, ascending } of [...this.orders].reverse()) {
        result.sort((left, right) => {
          const a = String(rowValue(left, column) ?? "");
          const b = String(rowValue(right, column) ?? "");
          return (ascending ? 1 : -1) * a.localeCompare(b);
        });
      }

      return { data: this.returning || this.operation === "select" ? result : null, error: null };
    } catch (error) {
      return {
        data: null,
        error: { message: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  private withDefaults(values: Partial<T>): T {
    const now = new Date().toISOString();
    const defaults: Record<TableName, Record<string, unknown>> = {
      appointments: {
        id: createId(),
        created_at: now,
        client_phone: "",
        duration_min: 60,
        price: null,
        status: "pendente",
        notes: null,
        client_id: null,
        service_id: null,
      },
      clients: { id: createId(), created_at: now, phone: "", email: null, notes: null },
      services: { id: createId(), created_at: now, active: true, duration_min: 60, price: null },
      blocks: { id: createId(), created_at: now, start_time: null, end_time: null, reason: null },
      settings: { id: 1, buffer_min: 0, hours: defaultHours, owner_whatsapp: "" },
    };
    return { ...defaults[this.table], ...values } as T;
  }
}

export const supabase = {
  from<Table extends TableName>(table: Table) {
    return new LocalQuery<LocalTables[Table][number]>(table);
  },
};
