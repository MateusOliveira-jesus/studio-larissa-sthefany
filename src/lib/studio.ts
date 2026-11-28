import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { z } from "zod";

export type Service = Tables<"services">;
export type Client = Tables<"clients">;
export type Appointment = Tables<"appointments">;
export type Settings = Tables<"settings">;
export type Block = Tables<"blocks">;
export type Status = "pendente" | "confirmado" | "concluido" | "cancelado";
export type DayHours = { open: boolean; start: string; end: string };

export const STATUS: Record<Status, { label: string; className: string; dot: string }> = {
  pendente: { label: "Pendente", className: "bg-status-pending/15 text-status-pending border-status-pending/30", dot: "bg-status-pending" },
  confirmado: { label: "Confirmado", className: "bg-status-confirmed/15 text-status-confirmed border-status-confirmed/30", dot: "bg-status-confirmed" },
  concluido: { label: "Concluído", className: "bg-status-done/15 text-status-done border-status-done/30", dot: "bg-status-done" },
  cancelado: { label: "Cancelado", className: "bg-status-cancelled/15 text-status-cancelled border-status-cancelled/30", dot: "bg-status-cancelled" },
};
export const STATUS_LIST = Object.keys(STATUS) as Status[];
export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export const toISODate = (d: Date) => format(d, "yyyy-MM-dd");
export const fromISODate = (s: string) => parseISO(s);
export const hhmm = (t: string) => t.slice(0, 5);
export const fmtDateLong = (s: string) => format(fromISODate(s), "EEEE, d 'de' MMMM", { locale: ptBR });
export const fmtDateShort = (s: string) => format(fromISODate(s), "dd/MM/yyyy");
export const money = (v: number | null | undefined) =>
  v == null ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const toMin = (t: string) => {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return h * 60 + m;
};
export const fromMin = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
export const endTime = (a: Pick<Appointment, "start_time" | "duration_min">) => fromMin(toMin(a.start_time) + a.duration_min);

/** Remove a máscara e garante o código do Brasil (55). */
export function cleanPhone(phone: string): string {
  let d = phone.replace(/\D/g, "");
  if (!d) return "";
  d = d.replace(/^0+/, "");
  if (!d.startsWith("55") || d.length <= 11) d = "55" + d;
  return d;
}
export const waLink = (phone: string, text: string) => {
  const p = cleanPhone(phone);
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
};
export function maskPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

export function appointmentMessage(a: Appointment, kind: "confirmacao" | "lembrete" = "confirmacao", paymentLink?: string | null) {
  const first = a.client_name.split(" ")[0];
  const value = a.price != null ? `\n💰 Valor: ${money(a.price)}` : "";
  const head =
    kind === "lembrete"
      ? `Oi, ${first}! Passando para lembrar do seu horário no Studio Larissa Sthefany 💕`
      : `Oi, ${first}! Seu horário no Studio Larissa Sthefany está agendado 💕`;
  const payment = paymentLink ? `\n💳 Link para pagamento: ${paymentLink}` : "";
  return `${head}\n\n✨ Serviço: ${a.service_name}\n📅 Data: ${fmtDateShort(a.date)}\n⏰ Horário: ${hhmm(a.start_time)}${value}${payment}\n\nQualquer dúvida é só chamar!`;
}
export function daySummary(date: string, list: Appointment[]) {
  const items = list
    .filter((a) => a.date === date && a.status !== "cancelado")
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const lines = items.map((a) => `${hhmm(a.start_time)} — ${a.client_name} · ${a.service_name}${a.price != null ? ` (${money(a.price)})` : ""}`);
  const total = items.reduce((s, a) => s + Number(a.price ?? 0), 0);
  return `📋 Agenda de ${fmtDateShort(date)}\n\n${lines.length ? lines.join("\n") : "Nenhum agendamento."}\n\nTotal: ${items.length} atendimento(s)${total ? ` · ${money(total)}` : ""}`;
}

export function sortAppointments(list: Appointment[], direction: "asc" | "desc" = "asc") {
  return [...list].sort((a, b) => {
    const order = `${a.date}T${a.start_time}`.localeCompare(`${b.date}T${b.start_time}`) || a.id.localeCompare(b.id);
    return direction === "asc" ? order : -order;
  });
}

export function appointmentsExport(list: Appointment[]) {
  const lines = list.map((a) => `${fmtDateShort(a.date)} · ${hhmm(a.start_time)} — ${a.client_name}\n${a.service_name} · ${STATUS[a.status as Status]?.label ?? a.status}${a.price != null ? ` · ${money(a.price)}` : ""}`);
  const total = list.filter((a) => a.status !== "cancelado").reduce((sum, a) => sum + Number(a.price ?? 0), 0);
  return `Studio Larissa Sthefany\nAgendamentos\n\n${lines.join("\n\n") || "Nenhum agendamento."}\n\nAgendamentos: ${list.length}\nValor previsto (sem cancelados): ${money(total)}`;
}

export function appointmentStats(list: Appointment[]) {
  const active = list.filter((a) => a.status !== "cancelado");
  const completed = active.filter((a) => a.status === "concluido");
  const revenue = completed.reduce((sum, a) => sum + Number(a.price ?? 0), 0);
  const expected = active.reduce((sum, a) => sum + Number(a.price ?? 0), 0);
  const clients = new Set(active.map((a) => a.client_id || a.client_phone || a.client_name)).size;
  const services = Object.entries(active.reduce<Record<string, number>>((counts, a) => {
    counts[a.service_name] = (counts[a.service_name] ?? 0) + 1;
    return counts;
  }, {})).sort((a, b) => b[1] - a[1]);
  return {
    total: list.length, active: active.length, completed: completed.length,
    pending: list.filter((a) => a.status === "pendente").length,
    confirmed: list.filter((a) => a.status === "confirmado").length,
    cancelled: list.length - active.length, clients, revenue, expected,
    ticket: completed.length ? revenue / completed.length : 0, services,
  };
}

export function monthlyStats(list: Appointment[], year: string) {
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    return { month, ...appointmentStats(list.filter((a) => a.date.startsWith(month + "-"))) };
  });
}

/** Verifica conflito de horário (considera o intervalo entre atendimentos). */
export function findConflict(
  list: Appointment[],
  cand: { id?: string | undefined; date: string; start_time: string; duration_min: number },
  bufferMin = 0,
): Appointment | undefined {
  const s = toMin(cand.start_time);
  const e = s + cand.duration_min;
  return list.find((a) => {
    if (a.id === cand.id || a.date !== cand.date || a.status === "cancelado") return false;
    const as = toMin(a.start_time);
    const ae = as + a.duration_min;
    return s < ae + bufferMin && as < e + bufferMin;
  });
}
export function findBlock(blocks: Block[], cand: { date: string; start_time: string; duration_min: number }) {
  const s = toMin(cand.start_time);
  const e = s + cand.duration_min;
  return blocks.find((b) => {
    if (b.date !== cand.date) return false;
    if (!b.start_time || !b.end_time) return true;
    return s < toMin(b.end_time) && toMin(b.start_time) < e;
  });
}

export function bookingCheck(list: Appointment[], blocks: Block[], cand: { id?: string | undefined; date: string; start_time: string; duration_min: number }, status: Status, buffer = 0) {
  if (status === "cancelado") return { warning: undefined, blocked: undefined };
  return { warning: findConflict(list, cand, buffer), blocked: findBlock(blocks, cand) };
}

export function availableAppointmentSlots(
  appointments: Appointment[],
  blocks: Block[],
  date: string,
  hours: DayHours | undefined,
  durationMin: number,
  bufferMin = 0,
  excludeId?: string,
  stepMin = 15,
): string[] {
  if (
    !hours?.open ||
    !Number.isFinite(durationMin) ||
    durationMin <= 0 ||
    !Number.isFinite(stepMin) ||
    stepMin <= 0
  ) {
    return [];
  }

  const start = toMin(hours.start);
  const end = toMin(hours.end);
  const dayIsBlocked = blocks.some(
    (block) => block.date === date && (!block.start_time || !block.end_time),
  );
  if (end <= start || dayIsBlocked) return [];

  const candidates: string[] = [];
  for (let minute = start; minute + durationMin <= end; minute += stepMin) {
    const startTime = fromMin(minute);
    const candidate = { id: excludeId, date, start_time: startTime, duration_min: durationMin };
    if (!findConflict(appointments, candidate, bufferMin) && !findBlock(blocks, candidate)) {
      candidates.push(startTime);
    }
  }
  return candidates;
}

/** Floating local times: calendar applications preserve the studio's wall-clock time. */
export function toICS(rows: Appointment[]) {
  const escape = (v: string) => v.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  const stamp = (d: Date) => format(d, "yyyyMMdd'T'HHmmss");
  const fold = (line: string) => {
    let result = "", part = "";
    for (const char of line) {
      if (new TextEncoder().encode(part + char).length > 73) { result += part + "\r\n "; part = ""; }
      part += char;
    }
    return result + part;
  };
  const events = rows.filter((a) => a.status !== "cancelado").flatMap((a) => {
    const start = parseISO(`${a.date}T${hhmm(a.start_time)}:00`);
    const end = new Date(start.getTime() + a.duration_min * 60000);
    return ["BEGIN:VEVENT", `UID:${a.id}@studio-larissa`, "DTSTAMP:20260101T000000Z", `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${escape(`${a.client_name} · ${a.service_name}`)}`, `DESCRIPTION:${escape(`${STATUS[a.status as Status]?.label ?? a.status}${a.notes ? `\n${a.notes}` : ""}`)}`, "END:VEVENT"];
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Studio Larissa Sthefany//Agenda//PT-BR", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}

const backupAppointment = z.object({
  id: z.uuid(), client_id: z.uuid().nullable(), service_id: z.uuid().nullable(),
  client_name: z.string().trim().min(1), client_phone: z.string(), service_name: z.string().min(1),
  date: z.iso.date(), start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/),
  duration_min: z.number().int().positive().max(1440), price: z.number().nonnegative().nullable(),
  status: z.enum(["pendente", "confirmado", "concluido", "cancelado"]), notes: z.string().nullable(),
});
export function parseAppointmentBackup(text: string) {
  const value: unknown = JSON.parse(text);
  const rows = typeof value === "object" && value !== null && "appointments" in value ? value.appointments : value;
  const parsed = z.array(backupAppointment).min(1).max(10000).parse(rows);
  if (new Set(parsed.map((a) => a.id)).size !== parsed.length) throw new Error("IDs duplicados no arquivo.");
  return parsed;
}

export function fullBackup(data: { appointments: Appointment[]; clients: Client[]; services: Service[]; blocks: Block[]; settings: Settings | null }) {
  return JSON.stringify({ format: "studio-backup", version: 1, exported_at: new Date().toISOString(), ...data }, null, 2);
}

export function toCSV(rows: Appointment[]) {
  const cols: (keyof Appointment)[] = ["date", "start_time", "client_name", "client_phone", "service_name", "duration_min", "price", "status", "notes"];
  const esc = (v: unknown) => {
    const text = String(v ?? "");
    return `"${(/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------- data ----------
async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}
export const useAppointments = () =>
  useQuery({
    queryKey: ["appointments"],
    queryFn: () => must(supabase.from("appointments").select("*").order("date").order("start_time")),
  });
export const useServices = () =>
  useQuery({ queryKey: ["services"], queryFn: () => must(supabase.from("services").select("*").order("name")) });
export const useClients = () =>
  useQuery({ queryKey: ["clients"], queryFn: () => must(supabase.from("clients").select("*").order("name")) });
export const useBlocks = () =>
  useQuery({ queryKey: ["blocks"], queryFn: () => must(supabase.from("blocks").select("*").order("date")) });
export const useSettings = () =>
  useQuery({
    queryKey: ["settings"],
    queryFn: async (): Promise<Settings | null> => {
      const { data, error } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
export function useRefresh() {
  const qc = useQueryClient();
  return (...keys: string[]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] })));
}
export function friendlyError(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  if (m.includes("appointments_no_overlap")) return "Já existe um agendamento nesse horário.";
  return "Algo deu errado. Tente novamente.";
}
