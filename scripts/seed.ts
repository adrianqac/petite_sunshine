/**
 * Crea las dos cuentas de administrador. Con --demo agrega un empleado, dos
 * consignantes, prendas y una venta de ejemplo para ver el sistema funcionando
 * antes de cargar lo real.
 */
import { db } from "../src/db";
import { suppliers } from "../src/db/schema";
import { hashPassword } from "../src/lib/auth";
import { createItem } from "../src/lib/items";
import { registerSale } from "../src/lib/sales";

const DEMO = process.argv.includes("--demo");

async function main() {
  const existing = await db.select().from(suppliers);
  if (existing.length) {
    console.log(`Ya hay ${existing.length} cuenta(s); no se toca nada.`);
    process.exit(0);
  }

  const password = await hashPassword("cambiar123");
  const [a, b] = await db
    .insert(suppliers)
    .values([
      {
        codePrefix: "AD",
        displayName: "Adrián",
        username: "adrian",
        passwordHash: password,
        role: "owner" as const,
      },
      {
        codePrefix: "MA",
        displayName: "Socio",
        username: "socio",
        passwordHash: password,
        role: "owner" as const,
      },
    ])
    .returning();

  console.log(`Cuentas creadas: ${a.displayName} (AD) y ${b.displayName} (MA). Password: cambiar123`);

  if (!DEMO) process.exit(0);

  const [emp, lu, ro] = await db
    .insert(suppliers)
    .values([
      {
        codePrefix: "EM",
        displayName: "Empleado demo",
        username: "empleado",
        passwordHash: password,
        role: "employee" as const,
      },
      // Sin % propio: usa el general del negocio.
      { codePrefix: "LU", displayName: "Lucía (consignante)", phone: "5512345678", role: "consignor" as const },
      { codePrefix: "RO", displayName: "Rosa (consignante)", role: "consignor" as const, storeRateBps: 5000 },
    ])
    .returning();

  const demo = [
    { supplierId: lu.id, title: "Camisa de mezclilla", gender: "hombre" as const, category: "Camisa", size: "M", brand: "Levi's", listPriceCents: 32000 },
    { supplierId: lu.id, title: "Chamarra bomber negra", gender: "hombre" as const, category: "Chamarra", size: "L", listPriceCents: 45000 },
    { supplierId: ro.id, title: "Vestido floral", gender: "mujer" as const, category: "Vestido", size: "S", listPriceCents: 28000 },
    { supplierId: a.id, title: "Jeans mom fit", gender: "mujer" as const, category: "Jeans", size: "28", listPriceCents: 35000 },
  ];
  const created = [];
  for (const d of demo) created.push(await createItem(d));
  console.log("Prendas demo:", created.map((i) => `${i.code} ${i.title}`).join(", "));

  // El empleado cobra un ticket con ropa de dos consignantes y una prenda de stock propio.
  const venta = await registerSale({
    lines: [{ itemId: created[0].id }, { itemId: created[2].id }, { itemId: created[3].id }],
    soldBySupplierId: emp.id,
    channel: "presencial",
    paymentMethod: "efectivo",
    saleDiscountCents: 6000,
  });
  console.log(`Venta demo ${venta.folio}: total ${venta.sale.totalCents / 100} MXN`);
  for (const l of venta.lines) {
    console.log(
      `  ${l.itemCode} · cobrado ${l.lineTotalCents / 100} · tienda ${l.commissionCents / 100} (${l.commissionRateBps / 100} %) · consignante ${l.payoutCents / 100}`,
    );
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
