"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { splitPhones } from "@/lib/utils";

/** "923001234567 - 923117654321" → ["03001234567", "03117654321"] for the edit boxes. */
export function phoneInputs(text?: string | null): [string, string] {
  const local = (n: string | null) => (n ? (n.startsWith("92") && n.length === 12 ? `0${n.slice(2)}` : n) : "");
  const [a, b] = splitPhones(text);
  return [local(a), local(b)];
}

/** Both numbers as one string for the API ("first - second"). */
export const joinPhones = (a: string, b: string) => [a, b].map((x) => x.trim()).filter(Boolean).join(" - ");

/** Mobile number with a + button for a second number (− removes it), same as POS. */
export function PhoneFields({ phone, phone2, onChange }: { phone: string; phone2: string; onChange: (phone: string, phone2: string) => void }) {
  const [open, setOpen] = useState(false);
  const shown = open || !!phone2;
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1.5">
        <Input placeholder="03001234567" value={phone} onChange={(e) => onChange(e.target.value, phone2)} />
        {!shown && (
          <Button type="button" variant="outline" className="w-10 shrink-0 text-lg" title="Doosra number add karein" onClick={() => setOpen(true)}>+</Button>
        )}
      </div>
      {shown && (
        <div className="flex gap-1.5">
          <Input placeholder="Doosra number" autoFocus={open && !phone2} value={phone2} onChange={(e) => onChange(phone, e.target.value)} />
          <Button type="button" variant="outline" className="w-10 shrink-0 text-lg" title="Doosra number hatayein" onClick={() => { setOpen(false); onChange(phone, ""); }}>−</Button>
        </div>
      )}
    </div>
  );
}
