"use client";

import { CATEGORIES, CONDITIONS, GENDERS, SIZES } from "@/lib/catalog";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { formatDayKey } from "@/lib/dates";
import { inputClass, labelClass } from "./ui";

export type ItemFieldDefaults = {
  title?: string;
  category?: string;
  gender?: string;
  size?: string | null;
  brand?: string | null;
  color?: string | null;
  condition?: string;
  price?: string;
  cost?: string;
  notes?: string | null;
  purchaseId?: number | null;
};

export type PurchaseOption = { id: number; description: string; purchasedOn: string };

/**
 * Piezas idénticas bajo el mismo código. En el alta se dice cuántas entran; al
 * editar, cuántas quedan en piso (con `stock` y `quantity` actuales).
 */
export type PiecesField = { mode: "new" } | { mode: "edit"; stock: number; quantity: number };

/** Los campos de una prenda, compartidos por el alta y la edición. */
export function ItemFields({
  defaults = {},
  purchases = [],
  pieces = { mode: "new" },
}: {
  defaults?: ItemFieldDefaults;
  purchases?: PurchaseOption[];
  pieces?: PiecesField;
}) {
  const locale = useLocale();
  const t = useMessages();
  const f = t.items.fields;
  return (
    <>
      <div>
        <label className={labelClass} htmlFor="title">
          {f.what}
        </label>
        <input
          id="title"
          name="title"
          required
          maxLength={120}
          defaultValue={defaults.title}
          placeholder={f.titlePlaceholder}
          className={inputClass}
        />
      </div>

      <fieldset>
        <legend className={labelClass}>{f.gender}</legend>
        <div className="grid grid-cols-2 gap-2">
          {GENDERS.map((g) => (
            <label
              key={g.value}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-medium has-[:checked]:border-accent has-[:checked]:bg-accent-soft"
            >
              <input
                type="radio"
                name="gender"
                value={g.value}
                required
                defaultChecked={defaults.gender === g.value}
                className="accent-accent"
              />
              {t.catalog.gender[g.value]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass} htmlFor="category">
            {f.category}
          </label>
          <select
            id="category"
            name="category"
            required
            defaultValue={defaults.category}
            className={inputClass}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t.catalog.category[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="size">
            {f.size}
          </label>
          <input
            id="size"
            name="size"
            list="tallas"
            defaultValue={defaults.size ?? ""}
            className={inputClass}
          />
          <datalist id="tallas">
            {SIZES.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass} htmlFor="brand">
            {f.brand}
          </label>
          <input id="brand" name="brand" defaultValue={defaults.brand ?? ""} className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="color">
            {f.color}
          </label>
          <input id="color" name="color" defaultValue={defaults.color ?? ""} className={inputClass} />
        </div>
      </div>

      <div>
        <label className={labelClass} htmlFor="condition">
          {f.condition}
        </label>
        <select
          id="condition"
          name="condition"
          defaultValue={defaults.condition ?? "muy_bueno"}
          className={inputClass}
        >
          {CONDITIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {t.catalog.condition[c.value]}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass} htmlFor="price">
            {f.price}
          </label>
          <input
            id="price"
            name="price"
            inputMode="decimal"
            required
            defaultValue={defaults.price}
            placeholder="$250"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="cost">
            {f.cost}
          </label>
          <input
            id="cost"
            name="cost"
            inputMode="decimal"
            defaultValue={defaults.cost}
            placeholder={f.optional}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-muted">{f.onlyYou}</p>
        </div>
      </div>

      <div>
        <label className={labelClass} htmlFor="stock">
          {pieces.mode === "new" ? f.pieces : f.piecesOnFloor}
        </label>
        <input
          id="stock"
          name="stock"
          type="number"
          inputMode="numeric"
          min={pieces.mode === "new" ? 1 : 0}
          max={999}
          step={1}
          defaultValue={pieces.mode === "new" ? 1 : pieces.stock}
          className={`${inputClass} w-28`}
        />
        {pieces.mode === "edit" ? <input type="hidden" name="stockWas" value={pieces.stock} /> : null}
        <p className="mt-1 text-xs text-muted">
          {pieces.mode === "new"
            ? f.piecesHint
            : f.piecesEditHint(pieces.quantity, pieces.quantity - pieces.stock)}
        </p>
      </div>

      {purchases.length > 0 ? (
        <div>
          <label className={labelClass} htmlFor="purchaseId">
            {f.purchase}
          </label>
          <select
            id="purchaseId"
            name="purchaseId"
            defaultValue={defaults.purchaseId ?? ""}
            className={inputClass}
          >
            <option value="">{f.noPurchase}</option>
            {purchases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.description} · {formatDayKey(p.purchasedOn, locale)}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-muted">
            {f.purchaseHint}
          </p>
        </div>
      ) : null}

      <div>
        <label className={labelClass} htmlFor="notes">
          {f.notes}
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          defaultValue={defaults.notes ?? ""}
          placeholder={f.notesPlaceholder}
          className={inputClass}
        />
      </div>
    </>
  );
}
