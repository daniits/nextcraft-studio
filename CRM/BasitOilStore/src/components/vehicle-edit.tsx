"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { askConfirm } from "@/components/ui-guard";
import { api } from "@/lib/api-client";
import { cn, toDateInput } from "@/lib/utils";
import { Car, ChevronDown, Gauge, X } from "lucide-react";
import { DatePicker } from "@/components/date-picker";
import type { Vehicle } from "@/lib/types";

type Form = { id: number; title: string; number: string; model: string; lastKm: string; nextKm: string; nextServiceDate: string };

/** Edit dialog for a gaadi (number, model, KM, reminder date); render `dialog` once and call `open(vehicle)`. */
export function useVehicleEdit(onSaved: () => void) {
  const [edit, setEdit] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  /** KM / reminder section opened */
  const [more, setMore] = useState(false);

  const open = (v: Vehicle) => {
    setMore(false);
    setEdit({
      id: v.id,
      title: v.number,
      number: v.number,
      model: v.model ?? "",
      lastKm: v.lastKm != null ? String(v.lastKm) : "",
      nextKm: v.nextKm != null ? String(v.nextKm) : "",
      nextServiceDate: v.nextServiceDate ? toDateInput(new Date(v.nextServiceDate)) : "",
    });
  };

  const save = async () => {
    if (!edit || saving) return;
    if (!edit.number.trim()) return toast.error("Gaadi ka number likhein");
    setSaving(true);
    try {
      await api(`/api/vehicles/${edit.id}`, {
        method: "PATCH",
        body: {
          number: edit.number,
          model: edit.model.trim() || null,
          lastKm: edit.lastKm ? Number(edit.lastKm) : null,
          nextKm: edit.nextKm ? Number(edit.nextKm) : null,
          nextServiceDate: edit.nextServiceDate || null,
        },
      });
      toast.success("Gaadi update ho gayi");
      setEdit(null);
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const dialog = (
    <Dialog open={!!edit} onOpenChange={(o) => !o && !saving && setEdit(null)}>
      {/* overflow-visible: the calendar may hang outside the window */}
      <DialogContent className="max-w-xl overflow-visible">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600"><Car className="h-5 w-5" /></div>
            <div>
              <DialogTitle>Edit Gaadi</DialogTitle>
              <DialogDescription>Number badlenge to is gaadi ke purane bills par bhi naya number aa jayega.</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {edit && (
          <div className="space-y-3" onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); void save(); } }}>
            <div className="flex flex-wrap items-end gap-4 rounded-xl border bg-muted/30 p-4">
              <Field label="Gaadi Number *">
                <Input
                  autoFocus
                  className="h-12 w-52 rounded-lg border-2 border-foreground/70 bg-white text-center font-mono text-xl font-black uppercase tracking-widest text-black"
                  value={edit.number}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setEdit({ ...edit, number: e.target.value })}
                />
              </Field>
              <Field label="Model" className="min-w-40 flex-1">
                <Input className="h-12" placeholder="City 2016" value={edit.model} onChange={(e) => setEdit({ ...edit, model: e.target.value })} />
              </Field>
              {edit.number.trim() && edit.number.trim().toUpperCase() !== edit.title.toUpperCase() && (
                <div className="w-full text-xs text-muted-foreground">
                  <span className="font-mono line-through">{edit.title}</span> → <b className="font-mono text-foreground">{edit.number.trim().toUpperCase()}</b>
                </div>
              )}
            </div>

            {/* KM & reminder: only when needed */}
            <div className="rounded-xl border">
              <button type="button" onClick={() => setMore(!more)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold hover:bg-accent/50">
                <Gauge className="h-4 w-4 text-primary" /> KM aur agla oil change
                <span className="font-normal text-muted-foreground">(optional)</span>
                <span className="ml-auto text-xs font-normal text-muted-foreground">
                  {!more && [edit.nextKm && `Agla ${edit.nextKm} KM`, edit.nextServiceDate && edit.nextServiceDate.split("-").reverse().join("/")].filter(Boolean).join(" · ")}
                </span>
                <ChevronDown className={cn("h-4 w-4 transition-transform", more && "rotate-180")} />
              </button>
              {more && (
                <div className="grid grid-cols-2 gap-3 border-t p-4">
                  <Field label="Pichla KM"><Input type="number" min="0" value={edit.lastKm} onChange={(e) => setEdit({ ...edit, lastKm: e.target.value })} /></Field>
                  <Field label="Agla oil change KM"><Input type="number" min="0" value={edit.nextKm} onChange={(e) => setEdit({ ...edit, nextKm: e.target.value })} /></Field>
                  <Field label="Agle oil change ki date (reminder)" className="col-span-2">
                    <div className="flex items-center gap-2">
                      <DatePicker className="flex-1" value={edit.nextServiceDate} onChange={(v) => setEdit({ ...edit, nextServiceDate: v })} />
                      {edit.nextServiceDate && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setEdit({ ...edit, nextServiceDate: "" })}><X /> Hatayein</Button>
                      )}
                    </div>
                  </Field>
                </div>
              )}
            </div>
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

/** Ask, then delete a gaadi record. Its bills stay in sales & history. Returns true when deleted. */
export async function deleteVehicle(v: Pick<Vehicle, "id" | "number">, bills: number): Promise<boolean> {
  const ok = await askConfirm(
    `Gaadi ${v.number} delete karni hai?\n\n${bills ? `Is ke ${bills} bill sale aur history mein rahenge (gaadi number ke saath). ` : ""}Sirf gaadi ka record aur reminder hatega.`,
    { okLabel: "Haan, delete", danger: true },
  );
  if (!ok) return false;
  try {
    await api(`/api/vehicles/${v.id}`, { method: "DELETE" });
    toast.success(`${v.number} delete ho gayi`);
    return true;
  } catch (e) {
    toast.error((e as Error).message);
    return false;
  }
}
