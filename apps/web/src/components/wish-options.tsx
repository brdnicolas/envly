"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_WISH_OPTIONS, OPTION_PRESETS, wishOptions, type WishOption } from "@/lib/wish-options";

/** Values shown on a card before "+N": the grid stays one line per wish, whatever the count. */
const CARD_VALUES = 2;
/** Rows shown in a detail view before "Voir les N autres". */
const DETAIL_ROWS = 4;

/**
 * Card overlay: dark pills on the photo's bottom-left ("Taille M", "Couleur Noir", "+2"), like the owner chip
 * of the friends feed. The label is dimmed so the value reads first; one row; hover shows every detail.
 */
export function WishOptionsPills({ options }: { options: unknown }) {
  const list = wishOptions(options);
  if (!list.length) return null;
  const rest = list.length - CARD_VALUES;
  const pills: { label?: string; value: string }[] = [...list.slice(0, CARD_VALUES), ...(rest > 0 ? [{ value: `+${rest}` }] : [])];
  return (
    <div
      className="absolute left-2 right-2 bottom-2 flex gap-1 overflow-hidden"
      title={list.map((o) => `${o.label} : ${o.value}`).join("\n")}
    >
      {pills.map((p, i) => (
        <span
          key={i}
          className={`truncate rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold leading-none text-white backdrop-blur-sm ${i === CARD_VALUES ? "shrink-0" : "min-w-0"}`}
        >
          {p.label && <span className="font-normal text-white/60">{p.label} </span>}
          {p.value}
        </span>
      ))}
    </div>
  );
}

/** Detail view: "Taille ……… M" rows, the first 4 then "Voir les N autres". */
export function WishOptionsList({ options, className = "" }: { options: unknown; className?: string }) {
  const [all, setAll] = useState(false);
  const list = wishOptions(options);
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, DETAIL_ROWS);
  return (
    <div className={`rounded-xl bg-muted/50 px-3 py-2 text-xs ${className}`}>
      <dl className="divide-y divide-border/60">
        {shown.map((o, i) => (
          <div key={i} className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="text-muted-foreground shrink-0">{o.label}</dt>
            <dd className="font-medium text-right break-words min-w-0">{o.value}</dd>
          </div>
        ))}
      </dl>
      {list.length > DETAIL_ROWS && (
        <button type="button" className="pt-1 text-muted-foreground hover:text-foreground" onClick={() => setAll(!all)}>
          {all ? "Voir moins" : `Voir ${list.length - DETAIL_ROWS > 1 ? `les ${list.length - DETAIL_ROWS} autres` : "l’autre"}`}
        </button>
      )}
    </div>
  );
}

/** Form field: quick-add Taille / Pointure / Couleur / Autre, then one row per detail. */
export function WishOptionsEditor({ value, onChange }: { value: WishOption[]; onChange: (v: WishOption[]) => void }) {
  const used = new Set(value.map((o) => o.label.trim().toLowerCase()));
  const full = value.length >= MAX_WISH_OPTIONS;
  const add = (label: string) => onChange([...value, { label, value: "" }]);
  const set = (i: number, patch: Partial<WishOption>) => onChange(value.map((o, j) => (j === i ? { ...o, ...patch } : o)));

  return (
    <div className="space-y-1.5">
      <Label>Précisions (optionnel)</Label>
      {value.map((o, i) => (
        <div key={i} className="flex gap-2">
          <Input
            value={o.label}
            onChange={(e) => set(i, { label: e.target.value })}
            placeholder="Matière"
            maxLength={24}
            className="w-28 shrink-0"
            aria-label="Nom de la précision"
          />
          <Input
            value={o.value}
            onChange={(e) => set(i, { value: e.target.value })}
            placeholder={o.label === "Taille" ? "M" : o.label === "Pointure" ? "42" : o.label === "Couleur" ? "Noir" : "Laine"}
            maxLength={60}
            autoFocus={!o.value && i === value.length - 1}
            aria-label={o.label || "Valeur"}
          />
          <button
            type="button"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            className="h-9 w-9 shrink-0 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted"
            aria-label="Retirer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      {!full && (
        <div className="flex flex-wrap gap-1.5">
          {[...OPTION_PRESETS.filter((p) => !used.has(p.toLowerCase())), "Autre"].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => add(p === "Autre" ? "" : p)}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-border text-xs hover:bg-muted transition-colors"
            >
              <Plus className="h-3 w-3" /> {p}
            </button>
          ))}
        </div>
      )}
      {value.length === 0 && (
        <p className="text-[11px] text-muted-foreground">Ce qui évite une erreur à celui qui offre.</p>
      )}
    </div>
  );
}

/** Editor rows → API payload (empty rows dropped by the API too). */
export function cleanOptions(v: WishOption[]): WishOption[] {
  return v.map((o) => ({ label: o.label.trim(), value: o.value.trim() })).filter((o) => o.label && o.value);
}
