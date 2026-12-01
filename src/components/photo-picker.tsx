"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { useMessages } from "@/lib/i18n/client";

const MAX_SIDE = 1400;
const QUALITY = 0.82;

/**
 * Redimensiona la foto en el propio teléfono antes de subirla. Una foto de
 * cámara pesa 4 MB y el inventario no necesita esa resolución: bajarla aquí
 * hace que subir funcione con datos móviles flojos y ahorra disco.
 */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 900_000) return file;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((res) =>
    canvas.toBlob(res, "image/jpeg", QUALITY),
  );
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

export function PhotoPicker({ name = "fotos", max = 4 }: { name?: string; max?: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const t = useMessages().items.photos;

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  // El input es la fuente de verdad para el envío del formulario, así que se
  // reescribe cada vez que cambia la lista.
  useEffect(() => {
    if (!inputRef.current) return;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    inputRef.current.files = dt.files;
  }, [files]);

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []);
    if (picked.length === 0) return;
    setBusy(true);
    try {
      const shrunk = await Promise.all(picked.map(shrink));
      setFiles((prev) => [...prev, ...shrunk].slice(0, max));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <input ref={inputRef} type="file" name={name} accept="image/*" multiple hidden />
      <div className="flex flex-wrap gap-2">
        {previews.map((url, i) => (
          <div key={url} className="relative h-24 w-20 overflow-hidden rounded-xl border border-border">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={t.photoN(i + 1)} className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
              aria-label={t.removePhotoN(i + 1)}
              className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
            >
              <X size={12} aria-hidden />
            </button>
          </div>
        ))}
        {files.length < max ? (
          <label className="flex h-24 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-xs text-muted active:bg-surface-2">
            <Camera size={20} aria-hidden />
            {busy ? "…" : t.photo}
            <input type="file" accept="image/*" multiple className="sr-only" onChange={onPick} />
          </label>
        ) : null}
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {t.hint(max)}
      </p>
    </div>
  );
}
