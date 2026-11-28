import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, MessageCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { cleanPhone, maskPhone, waLink } from "@/lib/studio";

export function WhatsAppDialog({
  open, onOpenChange, phone, message, title = "Enviar no WhatsApp", templates,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  phone: string;
  message: string;
  title?: string;
  templates?: { label: string; text: string }[];
}) {
  const [text, setText] = useState(message);
  const [to, setTo] = useState(phone);
  useEffect(() => {
    if (open) { setText(message); setTo(phone); }
  }, [open, message, phone]);

  const send = () => {
    if (!cleanPhone(to)) return void toast.error("Informe um número de WhatsApp.");
    window.open(waLink(to, text), "_blank", "noopener");
    toast.success("Link do WhatsApp gerado");
    onOpenChange(false);
  };
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    toast.success("Texto copiado");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Revise e edite a mensagem antes de enviar.</DialogDescription>
        </DialogHeader>
        {templates && (
          <div className="flex flex-wrap gap-2">
            {templates.map((t) => (
              <Button key={t.label} size="sm" variant="soft" onClick={() => setText(t.text)}>{t.label}</Button>
            ))}
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="wa-phone">WhatsApp</Label>
          <Input id="wa-phone" value={to} inputMode="tel" onChange={(e) => setTo(maskPhone(e.target.value))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wa-msg">Mensagem</Label>
          <Textarea id="wa-msg" rows={9} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={copy}><Copy /> Copiar</Button>
          <Button variant="whatsapp" className="flex-1" onClick={send}><MessageCircle /> Abrir WhatsApp</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
