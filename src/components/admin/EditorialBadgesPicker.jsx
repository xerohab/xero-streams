import React from "react";
import { EDITORIAL_BADGES } from "@/lib/catalogBadges";
export default function EditorialBadgesPicker({ value = [], onChange }) {
  const selected = EDITORIAL_BADGES.filter(label => Array.isArray(value) && value.includes(label));
  return <fieldset className="rounded-lg border border-border p-3 space-y-2"><legend className="px-1 text-sm font-semibold">Additional content labels</legend><p className="text-xs text-muted-foreground">Choose up to two labels that accurately describe this title.</p><div className="flex flex-wrap gap-2">{EDITORIAL_BADGES.map(label => <label key={label} className="flex items-center gap-2 rounded-md border border-border px-2 py-1 text-xs"><input type="checkbox" checked={selected.includes(label)} disabled={!selected.includes(label) && selected.length >= 2} onChange={e => onChange(e.target.checked ? [...selected,label] : selected.filter(v => v !== label))}/>{label}</label>)}</div></fieldset>;
}
