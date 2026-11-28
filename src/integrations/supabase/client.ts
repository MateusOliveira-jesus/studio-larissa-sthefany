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
const defaultHours = Object.fromEntries(
  Array.from({ length: 7 }, (_, day) => [
    String(day),
    { open: day !== 0, start: "09:00", end: "18:00" },
  ]),
);

async function persistStore(store: LocalStore) {
  if (typeof window === "undefined") {
    throw new Error("Os dados só podem ser alterados no navegador.");
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Não foi possível salvar neste navegador: ${message}`);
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
    services: Array.isArray(saved.services)
      ? saved.services.map((service) => ({ ...service, payment_link: service.payment_link ?? null }))
      : [],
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
      services: { id: createId(), created_at: now, active: true, duration_min: 60, price: null, payment_link: null },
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
