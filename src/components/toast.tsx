"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useMessages } from "@/lib/i18n/client";

type Tone = "success" | "error";
type Toast = { id: number; tone: Tone; title: string; detail?: string };
type Notify = (toast: Omit<Toast, "id">) => void;

const ToastContext = createContext<Notify>(() => {});

/** Avisos cortos que no bloquean: aparecen abajo, sobre el menú, y se van solos. */
export function useToast(): Notify {
  return useContext(ToastContext);
}

const DURATION_MS = 4500;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const notify = useCallback<Notify>((toast) => {
    setToasts((all) => [...all.slice(-2), { ...toast, id: Date.now() + Math.random() }]);
  }, []);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, DURATION_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  const t = useMessages();
  const Icon = toast.tone === "success" ? CircleCheck : CircleAlert;
  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      className="toast-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-lg"
    >
      <Icon
        size={20}
        className={clsx("mt-0.5 shrink-0", toast.tone === "success" ? "text-ok" : "text-danger")}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{toast.title}</p>
        {toast.detail ? <p className="mt-0.5 text-sm text-muted">{toast.detail}</p> : null}
      </div>
      <button type="button" onClick={onDismiss} aria-label={t.common.closeNotice} className="-mr-1 rounded-lg p-1 text-muted">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
