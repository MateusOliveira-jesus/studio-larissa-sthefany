import { beforeEach, describe, expect, it } from "vitest";
import { supabase } from "./client";

const STORAGE_KEY = "studio-larissa-sthefany-data-v1";

describe("browser data storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("persists clients and appointments between queries", async () => {
    const clientResult = await supabase
      .from("clients")
      .insert({ name: "Aline", phone: "11999999999" })
      .select()
      .single();

    expect(clientResult.error).toBeNull();
    expect(clientResult.data.name).toBe("Aline");
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}").clients).toHaveLength(1);

    const appointmentResult = await supabase.from("appointments").insert({
      client_id: clientResult.data.id,
      client_name: "Aline",
      client_phone: "11999999999",
      service_name: "Progressiva",
      date: "2026-11-28",
      start_time: "08:00",
      duration_min: 120,
    });

    expect(appointmentResult.error).toBeNull();
    const appointments = await supabase
      .from("appointments")
      .select("*")
      .eq("client_id", clientResult.data.id)
      .order("date")
      .order("start_time");

    expect(appointments.data).toHaveLength(1);
    expect(appointments.data?.[0]?.status).toBe("pendente");
  });

  it("updates, upserts and deletes rows using the existing query API", async () => {
    await supabase.from("services").insert({ id: "service-1", name: "Escova", price: 80, payment_link: "https://mpago.la/example" });
    const savedService = await supabase.from("services").select("*").eq("id", "service-1").single();
    expect(savedService.data.payment_link).toBe("https://mpago.la/example");

    const update = await supabase.from("services").update({ price: 95 }).eq("id", "service-1");
    expect(update.error).toBeNull();

    await supabase.from("settings").upsert({ id: 1, owner_whatsapp: "5511999999999" });
    const settings = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
    expect(settings.data?.owner_whatsapp).toBe("5511999999999");

    await supabase.from("services").delete().in("id", ["service-1"]);
    const services = await supabase.from("services").select("*");
    expect(services.data).toEqual([]);
  });
});
