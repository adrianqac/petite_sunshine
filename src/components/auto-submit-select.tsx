"use client";

import type { ReactNode } from "react";

/** Select que aplica el filtro en cuanto se elige, sin botón de "buscar". */
export function AutoSubmitSelect({
  name,
  defaultValue,
  className,
  "aria-label": ariaLabel,
  children,
}: {
  name: string;
  defaultValue?: string;
  className?: string;
  "aria-label"?: string;
  children: ReactNode;
}) {
  return (
    <select
      name={name}
      defaultValue={defaultValue}
      aria-label={ariaLabel}
      className={className}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
    >
      {children}
    </select>
  );
}
