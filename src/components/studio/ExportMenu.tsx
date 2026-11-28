import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Download, FileJson, FileSpreadsheet, MessageCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { WhatsAppDialog } from "./WhatsAppDialog";
import { STATUS, appointmentsExport, download, fmtDateShort, hhmm, money, toCSV, toICS, toISODate, type Appointment, type Status } from "@/lib/studio";

export function ExportMenu({ list, phone = "", disabled = false }: { list: Appointment[]; phone?: string; disabled?: boolean }) {
  const [wa, setWa] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const name = `agendamentos-${toISODate(new Date())}`;
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="outline" size="sm" disabled={disabled || !list.length}><Download /> Exportar</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => setWa(true)}><MessageCircle /> WhatsApp</DropdownMenuItem>
        <DropdownMenuItem onClick={() => download(`${name}.csv`, "\uFEFF" + toCSV(list), "text/csv;charset=utf-8")}><FileSpreadsheet /> Planilha CSV</DropdownMenuItem>
        <DropdownMenuItem onClick={() => download(`${name}.json`, JSON.stringify(list, null, 2), "application/json")}><FileJson /> Backup de agendamentos JSON</DropdownMenuItem>
        <DropdownMenuItem onClick={() => download(`${name}.ics`, toICS(list), "text/calendar;charset=utf-8")}><CalendarDays /> Calendário Google / Apple (ICS)</DropdownMenuItem>
        <DropdownMenuItem onClick={() => window.print()}><Printer /> Imprimir / Salvar PDF</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <WhatsAppDialog open={wa} onOpenChange={setWa} phone={phone} message={appointmentsExport(list)} title="Exportar agendamentos" />
    {mounted && createPortal(<section id="studio-print-export">
      <h1>Studio Larissa Sthefany</h1><p>Agendamentos · {list.length} registro(s)</p>
      <table><thead><tr><th>Data / hora</th><th>Cliente</th><th>Serviço</th><th>Status</th><th>Valor</th></tr></thead>
        <tbody>{list.map((a) => <tr key={a.id}><td>{fmtDateShort(a.date)} {hhmm(a.start_time)}</td><td>{a.client_name}</td><td>{a.service_name}</td><td>{STATUS[a.status as Status]?.label ?? a.status}</td><td>{money(a.price)}</td></tr>)}</tbody>
      </table>
    </section>, document.body)}
  </>;
}