import { describe, it, expect } from "vitest";
import { cleanPhone, findConflict, bookingCheck, availableAppointmentSlots, parseAppointmentBackup, toICS, toCSV, fullBackup, sortAppointments, appointmentStats, monthlyStats, appointmentMessage, type Appointment, type Block } from "./studio";

const a = (p: Partial<Appointment>): Appointment =>
  ({ id: "x", date: "2026-11-24", start_time: "10:00:00", duration_min: 60, status: "confirmado", ...p }) as Appointment;
const block = (p: Partial<Block>): Block =>
  ({ id: "b", created_at: "2026-11-01T00:00:00.000Z", date: "2026-11-24", start_time: null, end_time: null, reason: null, ...p }) as Block;

describe("cleanPhone", () => {
  it("removes mask and prefixes 55", () => expect(cleanPhone("(11) 98765-4321")).toBe("5511987654321"));
  it("keeps existing 55", () => expect(cleanPhone("+55 11 98765-4321")).toBe("5511987654321"));
});
describe("appointment messages", () => {
  it("includes the selected service payment link when configured", () => {
    const message = appointmentMessage(a({ client_name: "Ana", service_name: "Corte" }), "lembrete", "https://mpago.la/example");
    expect(message).toContain("💳 Link para pagamento: https://mpago.la/example");
  });
  it("omits a payment link when the service has none", () => {
    expect(appointmentMessage(a({ client_name: "Ana" }))).not.toContain("Link para pagamento");
  });
});
describe("findConflict", () => {
  it("detects overlapping time", () =>
    expect(findConflict([a({})], { date: "2026-11-24", start_time: "10:30", duration_min: 30 })).toBeDefined());
  it("allows right after", () =>
    expect(findConflict([a({})], { date: "2026-11-24", start_time: "11:00", duration_min: 30 })).toBeUndefined());
  it("ignores cancelled", () =>
    expect(findConflict([a({ status: "cancelado" })], { date: "2026-11-24", start_time: "10:00", duration_min: 30 })).toBeUndefined());
});

describe("overlapping appointments are advisory", () => {
  it("warns about 10:30 overlapping 10:00–11:00 without blocking the booking", () => {
    const result = bookingCheck([a({ id: "occupied" })], [], { date: "2026-11-24", start_time: "10:30", duration_min: 30 }, "confirmado");
    expect(result.warning?.id).toBe("occupied");
    expect(result.blocked).toBeUndefined();
  });
  it("warns inside the configured buffer without blocking", () => {
    const result = bookingCheck([a({ id: "occupied" })], [], { date: "2026-11-24", start_time: "11:05", duration_min: 30 }, "pendente", 10);
    expect(result.warning?.id).toBe("occupied");
    expect(result.blocked).toBeUndefined();
  });
  it("does not warn for a cancelled candidate", () => {
    expect(bookingCheck([a({})], [], { date: "2026-11-24", start_time: "10:00", duration_min: 30 }, "cancelado").warning).toBeUndefined();
  });
});

describe("available appointment slots", () => {
  const hours = { open: true, start: "09:00", end: "12:00" };
  it("suggests slots within business hours at 15-minute intervals", () => {
    expect(availableAppointmentSlots([], [], "2026-11-24", hours, 60)).toEqual([
      "09:00", "09:15", "09:30", "09:45", "10:00", "10:15", "10:30", "10:45", "11:00",
    ]);
  });
  it("removes appointments, configured buffers, and blocked times", () => {
    const result = availableAppointmentSlots(
      [a({ id: "busy", start_time: "10:00:00" }), a({ id: "cancelled", start_time: "09:00:00", status: "cancelado" })],
      [block({ start_time: "11:00", end_time: "11:30" })],
      "2026-11-24",
      hours,
      30,
      15,
    );
    expect(result).not.toContain("09:45");
    expect(result).not.toContain("10:00");
    expect(result).not.toContain("10:45");
    expect(result).not.toContain("11:00");
    expect(result).toContain("09:00");
  });
  it("excludes the appointment being edited but not when duplicating it", () => {
    const current = a({ id: "current", start_time: "09:00:00" });
    expect(availableAppointmentSlots([current], [], "2026-11-24", hours, 60, 0, "current")[0]).toBe("09:00");
    expect(availableAppointmentSlots([current], [], "2026-11-24", hours, 60, 0).slice(0, 4)).toEqual([
      "10:00", "10:15", "10:30", "10:45",
    ]);
  });
  it("returns no suggestions for closed days, all-day blocks, or invalid durations", () => {
    expect(availableAppointmentSlots([], [], "2026-11-24", { ...hours, open: false }, 60)).toEqual([]);
    expect(availableAppointmentSlots([], [block({})], "2026-11-24", hours, 60)).toEqual([]);
    expect(availableAppointmentSlots([], [], "2026-11-24", hours, 0)).toEqual([]);
    expect(availableAppointmentSlots([], [], "2026-11-24", hours, Number.NaN)).toEqual([]);
  });
});

describe("calendar and backup exports", () => {
  const row = a({ id: "123e4567-e89b-42d3-a456-426614174000", client_id: null, service_id: null, client_name: "Ana", client_phone: "", service_name: "Corte", price: 80, notes: "Teste; um, dois\nLinha" });
  it("exports exact duration and omits cancelled calendar events", () => {
    const text = toICS([row, a({ id: "cancelled", status: "cancelado" })]);
    expect(text).toContain("DTSTART:20261124T100000\r\n");
    expect(text).toContain("DTEND:20261124T110000\r\n");
    expect(text).not.toContain("UID:cancelled");
    expect(text).toContain("Teste\\; um\\, dois\\nLinha");
  });
  it("preserves all categories in a full backup and supports importing its appointments", () => {
    const text = fullBackup({ appointments: [row], clients: [], services: [], blocks: [], settings: null });
    expect(Object.keys(JSON.parse(text))).toEqual(["format", "version", "exported_at", "appointments", "clients", "services", "blocks", "settings"]);
    expect(parseAppointmentBackup(text)[0]).toMatchObject({ id: row.id, client_name: "Ana", price: 80 });
  });
  it("supports standalone appointment backups", () => {
    expect(parseAppointmentBackup(JSON.stringify([row]))).toHaveLength(1);
  });
  it("rejects invalid dates before any import", () => {
    expect(() => parseAppointmentBackup(JSON.stringify([{ ...row, date: "2026-02-30" }]))).toThrow();
  });
  it("rejects duplicate IDs before any import", () => {
    expect(() => parseAppointmentBackup(JSON.stringify([row, row]))).toThrow();
  });
  it("neutralizes spreadsheet formulas in CSV", () => {
    expect(toCSV([{ ...row, client_name: "=1+1" }])).toContain('"\'=1+1"');
  });
});

describe("appointment ordering", () => {
  const rows = [a({ id: "later", date: "2026-12-01" }), a({ id: "afternoon", start_time: "14:00" }), a({ id: "morning", start_time: "09:00" })];
  it("orders by date and time ascending without changing the source", () => {
    expect(sortAppointments(rows).map((row) => row.id)).toEqual(["morning", "afternoon", "later"]);
    expect(rows[0]?.id).toBe("later");
  });
  it("allows newest dates first", () => {
    expect(sortAppointments(rows, "desc").map((row) => row.id)).toEqual(["later", "afternoon", "morning"]);
  });
});

describe("monthly and total summaries", () => {
  const rows = [
    a({ id: "one", client_id: "c1", service_name: "Corte", status: "concluido", price: 100 }),
    a({ id: "two", client_id: "c1", service_name: "Corte", status: "confirmado", price: 80 }),
    a({ id: "three", client_id: "c2", service_name: "Escova", status: "pendente", price: 50 }),
    a({ id: "four", client_id: "c3", service_name: "Escova", status: "cancelado", price: 500 }),
    a({ id: "five", client_id: "c2", service_name: "Corte", date: "2026-12-01", status: "concluido", price: 200 }),
    a({ id: "six", client_id: "c2", service_name: "Corte", date: "2027-01-01", status: "concluido", price: 300 }),
  ];
  it("counts completed revenue separately from non-cancelled expected value", () => {
    const stats = appointmentStats(rows);
    expect(stats.revenue).toBe(600);
    expect(stats.expected).toBe(730);
    expect(stats.ticket).toBe(200);
  });
  it("reports status totals and distinct active clients", () => {
    expect(appointmentStats(rows)).toMatchObject({ total: 6, active: 5, completed: 3, pending: 1, confirmed: 1, cancelled: 1, clients: 2 });
  });
  it("separates each month and includes twelve months of the selected year", () => {
    const months = monthlyStats(rows, "2026");
    expect(months).toHaveLength(12);
    expect(months[0]).toMatchObject({ month: "2026-01", total: 0, revenue: 0 });
    expect(months[10]).toMatchObject({ month: "2026-11", total: 4, revenue: 100, expected: 230 });
    expect(months[11]).toMatchObject({ month: "2026-12", total: 1, revenue: 200 });
    expect(months.reduce((sum, month) => sum + month.revenue, 0)).toBe(300);
  });
  it("returns zero instead of an invalid ticket for an empty period", () => {
    expect(appointmentStats([])).toMatchObject({ total: 0, revenue: 0, expected: 0, ticket: 0, clients: 0 });
  });
});
