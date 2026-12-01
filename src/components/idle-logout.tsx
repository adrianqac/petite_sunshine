"use client";

import { startTransition, useEffect } from "react";
import { idleLogoutAction } from "@/app/login/actions";

/** Compartido entre pestañas: si se trabaja en una, la otra no cierra la sesión de las dos. */
const STORAGE_KEY = "petite-sunshine:last-activity";
const PING_EVERY_MS = 30_000;
const CHECK_EVERY_MS = 10_000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "mousemove", "scroll"] as const;

/**
 * Cierra la sesión tras `timeoutSeconds` sin que nadie toque la pantalla. Es la
 * mitad visible del cierre por inactividad: el servidor ya rechaza la cookie
 * vencida, pero sin esto la pantalla seguiría mostrando datos hasta el
 * siguiente clic. Y es la única que la renueva: cada vez que alguien toca la
 * pantalla avisa al servidor (a lo más cada 30 s). No basta con que la página
 * pida cosas, porque Next precarga enlaces solo y una pantalla olvidada nunca
 * caducaría.
 */
export function IdleLogout({ timeoutSeconds }: { timeoutSeconds: number }) {
  useEffect(() => {
    let lastActivity = Date.now();
    let lastPing = 0;
    let lastStored = 0;
    let loggingOut = false;

    const logout = () => {
      if (loggingOut) return;
      loggingOut = true;
      startTransition(() => idleLogoutAction());
    };

    const onActivity = () => {
      const now = Date.now();
      lastActivity = now;
      // mousemove y scroll disparan decenas de veces por segundo.
      if (now - lastStored > 5_000) {
        lastStored = now;
        try {
          localStorage.setItem(STORAGE_KEY, String(now));
        } catch {}
      }
      if (now - lastPing > PING_EVERY_MS) {
        lastPing = now;
        fetch("/api/sesion", { method: "POST" })
          .then((r) => {
            if (r.status === 401) logout();
          })
          .catch(() => {});
      }
    };

    // Por tiempo transcurrido y no con un setTimeout: un teléfono dormido
    // congela los temporizadores, y al despertar hay que revisar de inmediato.
    const check = () => {
      try {
        lastActivity = Math.max(lastActivity, Number(localStorage.getItem(STORAGE_KEY)) || 0);
      } catch {}
      if (Date.now() - lastActivity >= timeoutSeconds * 1000) logout();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    for (const e of ACTIVITY_EVENTS) window.addEventListener(e, onActivity, { passive: true });
    document.addEventListener("visibilitychange", onVisible);
    const interval = window.setInterval(check, CHECK_EVERY_MS);
    return () => {
      for (const e of ACTIVITY_EVENTS) window.removeEventListener(e, onActivity);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);
    };
  }, [timeoutSeconds]);

  return null;
}
