"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Plus, Trash2, Check, Printer } from "lucide-react";
import {
  checkoutAction,
  lookupItemAction,
  type CartLine,
  type CheckoutState,
} from "@/app/(app)/vender/actions";
import { useMessages } from "@/lib/i18n/client";
import { formatMoney, formatRate, parsePriceToCents, salesTax, SALES_TAX_RATE_BPS } from "@/lib/money";
import { ScanButton } from "./scan-button";
import {
  Card,
  Code,
  EmptyState,
  FormError,
  Money,
  inputClass,
  labelClass,
  primaryButton,
  secondaryButton,
} from "./ui";

export function SellScreen({ initialCode }: { initialCode?: string }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [lookupError, setLookupError] = useState<string>();
  const [discount, setDiscount] = useState("");
  const [channel, setChannel] = useState("presencial");
  const [payment, setPayment] = useState("efectivo");
  const [customerName, setCustomerName] = useState("");
  const [pendingLookup, startLookup] = useTransition();
  const codeRef = useRef<HTMLInputElement>(null);
  const [state, action, submitting] = useActionState<CheckoutState, FormData>(checkoutAction, {});
  const t = useMessages();
  const m = t.sell;

  function add(rawCode: string) {
    const code = rawCode.trim();
    if (!code) return;
    setLookupError(undefined);
    startLookup(async () => {
      const result = await lookupItemAction(code);
      if (!result.ok) {
        setLookupError(result.error);
        return;
      }
      setLines((prev) =>
        prev.some((l) => l.itemId === result.line.itemId) ? prev : [...prev, result.line],
      );
      if (codeRef.current) {
        codeRef.current.value = "";
        codeRef.current.focus();
      }
    });
  }

  // Si se llegó aquí desde la ficha de una prenda, ya viene en el ticket.
  const loaded = useRef(false);
  useEffect(() => {
    if (initialCode && !loaded.current) {
      loaded.current = true;
      add(initialCode);
    }
  }, [initialCode]);

  const subtotal = lines.reduce((a, l) => a + l.priceCents, 0);
  const discountCents = Math.min(parsePriceToCents(discount) ?? 0, subtotal);
  const taxCents = salesTax(subtotal - discountCents);
  const total = subtotal - discountCents + taxCents;

  if (state.receipt) {
    return (
      <div className="space-y-4 px-4 pt-4">
        <Card className="bg-ok-soft">
          <p className="flex items-center gap-2 font-semibold text-ok">
            <Check size={18} aria-hidden /> {m.done(state.receipt.folio)}
          </p>
          <p className="mt-2 text-3xl font-semibold">
            <Money cents={state.receipt.totalCents} />
          </p>
          <ul className="mt-3 space-y-1 text-sm text-ok">
            {state.receipt.lines.map((l) => (
              <li key={l.code} className="flex justify-between gap-2">
                <span className="truncate">
                  {l.code} · {l.supplierName}
                </span>
                <span>{formatMoney(l.totalCents)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <div className="flex flex-wrap gap-2">
          <Link href={`/ventas/${state.receipt.saleId}/ticket`} className={primaryButton}>
            <Printer size={16} aria-hidden /> {m.printReceipt}
          </Link>
          <Link href="/vender" className={secondaryButton}>
            {m.another}
          </Link>
          <Link href="/ventas" className={secondaryButton}>
            {m.seeSales}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 px-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add(codeRef.current?.value ?? "");
        }}
        className="flex gap-2"
      >
        <input
          ref={codeRef}
          defaultValue=""
          autoFocus
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder={m.codePlaceholder}
          aria-label={m.codeLabel}
          className={`${inputClass} code`}
        />
        <ScanButton onScan={add} />
        <button type="submit" disabled={pendingLookup} className={primaryButton}>
          <Plus size={18} aria-hidden />
          <span className="sr-only">{m.add}</span>
        </button>
      </form>
      <FormError>{lookupError}</FormError>

      {lines.length === 0 ? (
        <EmptyState
          title={m.emptyTitle}
          hint={m.emptyHint}
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {lines.map((line) => (
            <li key={line.itemId} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Code value={line.code} />
                  <span className="truncate text-sm font-medium">{line.title}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted">{line.supplierName}</p>
              </div>
              <input
                inputMode="decimal"
                aria-label={m.priceOf(line.code)}
                defaultValue={(line.priceCents / 100).toFixed(2)}
                onBlur={(e) => {
                  const cents = parsePriceToCents(e.target.value);
                  if (cents === null) {
                    e.target.value = (line.priceCents / 100).toFixed(2);
                    return;
                  }
                  setLines((prev) =>
                    prev.map((l) => (l.itemId === line.itemId ? { ...l, priceCents: cents } : l)),
                  );
                }}
                className="w-20 rounded-lg border border-border bg-surface px-2 py-1.5 text-right num"
              />
              <button
                type="button"
                aria-label={m.remove(line.code)}
                onClick={() => setLines((prev) => prev.filter((l) => l.itemId !== line.itemId))}
                className="text-muted"
              >
                <Trash2 size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form action={action} className="space-y-4">
        {/* El ticket viaja como un solo campo: así el servidor recibe exactamente
            lo que se ve en pantalla, precios editados incluidos. */}
        <input
          type="hidden"
          name="payload"
          value={JSON.stringify({
            lines: lines.map((l) => ({ itemId: l.itemId, priceCents: l.priceCents })),
            discountCents,
            channel,
            paymentMethod: payment,
            customerName: customerName.trim() || undefined,
          })}
          readOnly
        />

        <Card className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="channel">
                {m.channel}
              </label>
              <select
                id="channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className={inputClass}
              >
                {Object.entries(t.catalog.channel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="paymentMethod">
                {m.payment}
              </label>
              <select
                id="paymentMethod"
                value={payment}
                onChange={(e) => setPayment(e.target.value)}
                className={inputClass}
              >
                {Object.entries(t.catalog.payment).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="discount">
              {m.discount}
            </label>
            <input
              id="discount"
              inputMode="decimal"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              placeholder="$0"
              className={inputClass}
            />
            {discountCents > 0 && lines.length > 1 ? (
              <p className="mt-1 text-xs text-muted">
                {m.discountHint}
              </p>
            ) : null}
          </div>

          <div>
            <label className={labelClass} htmlFor="customerName">
              {m.customer}
            </label>
            <input
              id="customerName"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={m.customerPlaceholder}
              className={inputClass}
            />
          </div>
        </Card>

        <Card className="space-y-2">
          <div className="flex justify-between text-sm text-muted">
            <span>{m.subtotal}</span>
            <span>
              <Money cents={subtotal} />
            </span>
          </div>
          {discountCents > 0 ? (
            <div className="flex justify-between text-sm text-muted">
              <span>{m.discountLine}</span>
              <span>
                − <Money cents={discountCents} />
              </span>
            </div>
          ) : null}
          <div className="flex justify-between text-sm text-muted">
            <span>{m.taxLine(formatRate(SALES_TAX_RATE_BPS))}</span>
            <span>
              <Money cents={taxCents} />
            </span>
          </div>
          <div className="flex items-baseline justify-between border-t border-border pt-2">
            <span className="font-medium">{m.total}</span>
            <span className="text-2xl font-semibold">
              <Money cents={total} />
            </span>
          </div>
        </Card>

        <FormError>{state.error}</FormError>

        <button
          type="submit"
          disabled={submitting || lines.length === 0}
          className={`${primaryButton} w-full py-3.5 text-base`}
        >
          {submitting ? m.submitting : m.charge(formatMoney(total))}
        </button>
      </form>
    </div>
  );
}
