"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, X } from "lucide-react";
import { primaryButton, secondaryButton } from "./ui";
import { useMessages } from "@/lib/i18n/client";

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Lee el código de barras de la etiqueta con la cámara (y el QR de las etiquetas
 * que se imprimieron antes del cambio). Usa BarcodeDetector, que está en el
 * navegador de Android pero no en todos: si no existe, el botón no aparece y se
 * sigue tecleando el código, que es el camino principal de todos modos.
 */
export function ScanButton({ onScan }: { onScan: (code: string) => void }) {
  const [open, setOpen] = useState(false);
  // Solo se guarda que hubo error; el texto se elige al pintar, en el idioma vigente.
  const [error, setError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const t = useMessages().sell.scan;

  // En el servidor no hay cámara: se asume que no y se corrige al hidratar.
  const supported = useSyncExternalStore(
    () => () => {},
    () => "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia,
    () => false,
  );

  // El callback vive en una ref para que volver a renderizar el ticket no
  // reinicie la cámara a media lectura.
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | undefined;
    let raf = 0;
    let cancelled = false;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (cancelled) return;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();

        const Ctor = (window as unknown as { BarcodeDetector: new (o: object) => Detector })
          .BarcodeDetector;
        const detector = new Ctor({ formats: ["code_128", "qr_code"] });

        const tick = async () => {
          if (cancelled) return;
          try {
            const [hit] = await detector.detect(video);
            if (hit?.rawValue) {
              onScanRef.current(hit.rawValue);
              setOpen(false);
              return;
            }
          } catch {
            // Un cuadro ilegible no es un error: se intenta con el siguiente.
          }
          raf = requestAnimationFrame(() => void tick());
        };
        void tick();
      } catch {
        setError(true);
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open]);

  if (!supported) return null;

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={secondaryButton}>
        <Camera size={18} aria-hidden />
        <span className="sr-only">{t.open}</span>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 p-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-full bg-white/15 p-2 text-white"
          aria-label={t.close}
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      <video
        ref={videoRef}
        playsInline
        muted
        className="my-4 flex-1 rounded-2xl object-cover"
      />
      <p className="text-center text-sm text-white/80">
        {error ? t.noCamera : t.aim}
      </p>
      {error ? (
        <button type="button" onClick={() => setOpen(false)} className={`${primaryButton} mt-3`}>
          {t.typeInstead}
        </button>
      ) : null}
    </div>
  );
}
