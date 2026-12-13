"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { askConfirm } from "@/components/ui-guard";
import { PhoneFields, joinPhones, phoneInputs } from "@/components/phone-fields";
import { api } from "@/lib/api-client";
import { formatRs, phonesText, prettyPhone } from "@/lib/utils";
import type { Customer } from "@/lib/types";

type Form = { name: string; phone: string; phone2: string; address: string; notes: string };

/** Edit dialog state for a customer; render `dialog` once and call `open(customer)`. */
/** `onSaved(mergedInto)`: mergedInto = id of the customer this one was joined into (this one no longer exists). */
export function useCustomerEdit(onSaved: (mergedInto?: number) => void) {
  const [edit, setEdit] = useState<(Form & { id: number }) | null>(null);
  const [saving, setSaving] = useState(false);

  const open = (c: Customer) =>
    setEdit({ id: c.id, name: c.name, ...(([phone, phone2]) => ({ phone, phone2 }))(phoneInputs(phonesText(c.phone, c.phone2))), address: c.address ?? "", notes: c.notes ?? "" });

  const save = async () => {
    if (!edit || saving) return;
    if (!edit.name.trim()) return toast.error("Naam likhein");
    setSaving(true);
    try {
      const { id, phone, phone2, ...rest } = edit;
      await api(`/api/customers/${id}`, { method: "PATCH", body: { ...rest, phone: joinPhones(phone, phone2) || null } });
      toast.success("Customer update ho gaya");
      setEdit(null);
      onSaved();
    } catch (e) {
      const m = (e as Error).message;
      if (m.startsWith("PHONE_TAKEN|")) {
        // the number is already another customer's → offer to join both into that customer
        const [, otherId, otherName, otherPhone] = m.split("|");
        const ok = await askConfirm(
          `${prettyPhone(otherPhone)} pehle se "${otherName}" ka number hai.

"${edit.name}" ka saara data (bills, gaadiyan, payments, udhaar aur hisaab) "${otherName}" mein mila dein?

"${edit.name}" ka alag record khatam ho jayega, aur us ka number "${otherName}" ke saath doosre number ke taur par rahega.`,
          { okLabel: `Haan, ${otherName} mein mila dein` },
        );
        if (ok) {
          try {
            await api(`/api/customers/${edit.id}/merge`, { body: { intoId: Number(otherId) } });
            toast.success(`Data "${otherName}" mein mil gaya`);
            setEdit(null);
            onSaved(Number(otherId));
          } catch (e2) {
            toast.error((e2 as Error).message);
          }
        }
      } else toast.error(m);
    } finally {
      setSaving(false);
    }
  };

  const dialog = (
    <Dialog open={!!edit} onOpenChange={(o) => !o && !saving && setEdit(null)}>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit Customer</DialogTitle></DialogHeader>
        {edit && (
          <div className="grid gap-3">
            <Field label="Name *"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Mobile (WhatsApp)">
              <PhoneFields phone={edit.phone} phone2={edit.phone2} onChange={(phone, phone2) => setEdit({ ...edit, phone, phone2 })} />
            </Field>
            <Field label="Address"><Input value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} /></Field>
            <Field label="Notes"><Textarea value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setEdit(null)} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return { open, dialog };
}

/** Ask, then delete a customer with their khata. Bills & vehicles stay in history. Returns true when deleted. */
export async function deleteCustomer(c: Pick<Customer, "id" | "name" | "balance">): Promise<boolean> {
  const ok = await askConfirm(
    `"${c.name}" ko delete karna hai?\n\nIs ka khata (payments, udhaar entries) bhi hat jayega${c.balance ? ` — abhi ka hisaab ${formatRs(c.balance)} hai` : ""}. Purane bills aur gaadiyan history mein rahengi.`,
    { okLabel: "Haan, delete", danger: true },
  );
  if (!ok) return false;
  try {
    await api(`/api/customers/${c.id}`, { method: "DELETE" });
    toast.success(`${c.name} delete ho gaya`);
    return true;
  } catch (e) {
    toast.error((e as Error).message);
    return false;
  }
}
