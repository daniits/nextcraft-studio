/** Replace {placeholders} in a message template. Unknown keys are left as-is. */
export function renderTemplate(tpl: string, vars: Record<string, string | number | null | undefined>) {
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
}

/** Shop name for messages: name + tagline, e.g. "BASIT OIL STORE" (tagline skipped if the name already has it). */
export function shopTitle(settings: { shopName?: string | null; shopTagline?: string | null }): string {
  const name = (settings.shopName ?? "").trim();
  const tag = (settings.shopTagline ?? "").trim();
  if (!tag || name.toLowerCase().includes(tag.toLowerCase())) return name;
  return [name, tag].filter(Boolean).join(" ");
}
