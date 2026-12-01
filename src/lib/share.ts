import { MESSAGES } from "./i18n/messages";

/** Lo lee la clienta: va en inglés sin importar el idioma de la interfaz. */
const customer = MESSAGES.en.catalog;

/** Texto listo para pegar en WhatsApp o en la descripción de una publicación. */
export function shareText(item: {
  code: string;
  title: string;
  category: string;
  gender: string;
  size: string | null;
  brand: string | null;
  condition: string;
  listPriceCents: number;
}, price: string): string {
  const size = item.size ? customer.size[item.size] ?? item.size : null;
  const detail = [customer.gender[item.gender], item.brand, size ? `size ${size}` : null, customer.condition[item.condition]]
    .filter(Boolean)
    .join(" · ");
  return `${item.title}\n${detail}\n${price}\nCode: ${item.code}`;
}

/** Estado de cuenta para mandarle a un consignante por WhatsApp. También sale de la tienda: en inglés. */
export function consignorStatement(p: {
  name: string;
  inStore: number;
  unpaidItems: number;
  unpaidGross: string;
  consignorRate: string;
  owed: string;
}): string {
  return [
    `Hi ${p.name}, here's your Petite Sunshine statement:`,
    `• In store: ${p.inStore} item(s)`,
    `• Sold, not yet paid: ${p.unpaidItems} for ${p.unpaidGross}`,
    `• Your share (${p.consignorRate}): ${p.owed}`,
  ].join("\n");
}

/**
 * Enlace de WhatsApp con el mensaje ya escrito. Con `phone` abre el chat de esa
 * persona; un número de 10 dígitos se toma como de México (+52).
 */
export function whatsappUrl(text: string, phone?: string | null): string {
  let digits = phone?.replace(/\D/g, "") ?? "";
  if (digits.length === 10) digits = `52${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
