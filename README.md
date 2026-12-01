# Petite Sunshine

Inventario y ventas para una tienda física de ropa de segunda mano que trabaja a
**consignación**: una persona deja su ropa, la tienda la vende y, de cada prenda
vendida, la tienda se queda un % y el resto es para quien la dejó. Cada prenda
trae el prefijo de su dueño en el código, así que en cualquier momento se sabe
de quién era lo que se vendió y cuánto se le debe.

## Quién es quién

| Rol | Entra al sistema | Qué hace |
| --- | --- | --- |
| **Administrador** (`owner`) | Sí | Todo: además ve dinero, reportes, compras, da de alta al equipo y les paga a los consignantes |
| **Empleado** (`employee`) | Sí | Sueldo fijo, sin comisiones. Da de alta prendas, aparta y cobra. No ve dinero |
| **Consignante** (`consignor`) | No | Deja su ropa. Es dueño de sus prendas y tiene su propio prefijo |

## El código de etiqueta

```
AD-0042
│   └── correlativo propio de esa persona, cuatro dígitos
└────── prefijo fijo e irrepetible de la persona
```

- El prefijo **nunca cambia ni se reasigna**, aunque alguien deje el negocio: hay
  prendas etiquetadas con él dando vueltas por ahí.
- El correlativo **nunca se reutiliza**, aunque la prenda se venda o se retire.
- Por construcción es único en todo el sistema, sin contadores compartidos: cada
  alta toma el lock de la fila de su dueño (`allocateItemCode`, `src/lib/codes.ts`).
- Se teclea con la prenda en la mano, así que la pantalla de venta acepta
  `ad42`, `AD 0042`, `ad-42` o `AD-0042` y los normaliza al mismo código.
- `/etiquetas` imprime etiquetas con código de barras (Code 128) + código + precio. Si no hay
  impresora, basta con escribir el código con plumón: el código de barras es un atajo, no un
  requisito.

## Cómo se reparte el dinero

Todo se guarda en **centavos enteros** y los porcentajes en **puntos base**
(4000 bps = 40 %). No hay floats en la contabilidad.

1. De cada prenda en consignación vendida, la tienda se queda un %: el de la
   consignante si tiene uno propio (`suppliers.storeRateBps`), o si no el
   general (`businessSettings.consignmentRateBps`, 40 % por defecto). Ambos se
   configuran en `Equipo`. El resto es para el consignante.
2. Las prendas de **stock propio** (dueño = administrador, por ejemplo lo que
   sale de una compra) son 100 % de la tienda.
3. El % se congela en el momento de vender (`sale_items.commissionRateBps`):
   cambiarlo solo afecta ventas futuras.
4. Un descuento de ticket se reparte entre los renglones en proporción a lo que
   pesa cada uno (`allocateDiscount`), para que un "te lo dejo en 400" le duela
   igual a todos los dueños y no solo al que puso la prenda más cara. Los
   centavos del redondeo se asignan a los renglones más grandes: la suma cuadra exacta.
5. El pago al consignante se calcula **por resta** (`total − parte de la
   tienda`), así que nunca se pierde ni se inventa un centavo.
6. Todo el dinero entra a la tienda, cobre quien cobre. Un **corte**
   (`settlements`, `kind = owner_payout`) es el pago a un consignante: junta
   todo lo suyo vendido y sin pagar, y cada renglón se estampa con el id del
   corte, así que nada se paga dos veces. **Cerrar el corte es entregar el
   dinero**: queda registrado como pagado de una vez.

Las columnas `sellerCommission*` y los cortes `person_net` / `seller_commission`
son del modelo anterior (socios que cobraban comisión por vender prenda ajena).
Las ventas nuevas ya no los usan; se conservan para que el historial cuadre.

## Puesta en marcha

```bash
npm install

# Postgres local (o apunta DATABASE_URL a donde quieras)
podman run -d --name petite-sunshine-db \
  -e POSTGRES_PASSWORD=petite-sunshine -e POSTGRES_USER=petite-sunshine -e POSTGRES_DB=petite-sunshine \
  -p 5433:5432 docker.io/library/postgres:16-alpine

cp .env.example .env   # y pon un SESSION_SECRET de verdad
npm run db:migrate
npm run db:seed        # crea las cuentas de administrador "adrian" y "socio" (password: cambiar123)
npm run dev            # abre en http://localhost:3002 (puerto fijo en package.json)
```

`npm run db:seed -- --demo` agrega además un empleado, dos consignantes, prendas
y una venta de ejemplo para ver el sistema funcionando antes de cargar lo real.

Para dar de alta a alguien del personal desde la terminal:

```bash
npm run db:add-supplier -- --nombre "María López" --usuario maria \
  --prefijo MA --password unaClaveLarga --rol employee   # o --rol owner
```

Desde la app, un administrador hace lo mismo en **Equipo → Agregar personal**, y
registra a los consignantes en **Equipo → Nuevo consignante**.

## Cómo está organizado

| Ruta | Para qué |
| --- | --- |
| `/` | Tablero: inventario de la tienda, últimas ventas y, para administradores, lo del mes y lo que se debe a consignantes |
| `/inventario` | Búsqueda por código, marca o prenda; filtros por estado, sexo (niña o niño), categoría y dueño |
| `/inventario/importar` | Carga masiva desde Excel (.xlsx): plantilla descargable, vista previa con errores por fila y confirmación. Obligatorias: Título, Categoría, *Sexo* (Niña o Niño) y Precio. La columna opcional *Consignante* (prefijo o nombre) dice de quién es cada fila; vacía, se usa el elegido en el formulario, así que un archivo puede traer ropa de varios consignantes. Todo o nada; máximo 500 prendas por archivo |
| `/inventario/nueva` | Alta en tanda: se elige de quién es la ropa, guarda, muestra el código a escribir en la etiqueta y deja el formulario listo para la siguiente (con el mismo dueño) |
| `/prenda/[code]` | Ficha: fotos, precio, apartados, cómo se vendió y texto listo para WhatsApp |
| `/vender` | Ticket: se teclean códigos, se ajustan precios, se aplica descuento y se cobra |
| `/ventas` | Historial de tickets |
| `/compras` | Compras de stock propio: monto, a quién se compró, quién puso el dinero, marca de inversión inicial. Las prendas se pueden ligar a una compra (solo administradores) |
| `/reportes` | Ventas por día, lo más vendido (tipo y marca), ventas por cliente, lo que le queda a la tienda, inversión y recuperación, descarga en CSV. Filtro hoy / semana / mes / todo (solo administradores) |
| `/cuentas` | Lo vendido del mes, lo que se le debe a cada consignante y los pagos hechos (solo administradores) |
| `/consignantes/[id]` | Estado de cuenta de un consignante: prendas en piso, vendido sin pagar, botón de pagar, historial y envío por WhatsApp (solo administradores) |
| `/equipo` | Consignantes y su %, el % general, y cuentas del personal (solo administradores) |
| `/etiquetas` | Etiquetas con código de barras para imprimir |
| `/perfil` | Tu rol y tu contraseña |

**Cómo se calcula la ganancia** (`src/lib/reports.ts`): es de caja, sin prorratear
compras a prendas. *Invertido* = compras registradas + costo de las prendas sueltas
(una prenda ligada a una compra ya cuenta dentro de ella, no se suma dos veces).
*Recuperado* = lo que le queda a la tienda: el stock propio completo más su parte
de cada prenda en consignación. Lo que le toca a cada consignante es suyo.
*Ganancia* = recuperado − invertido.

Código de dominio en `src/lib`: `codes.ts` (etiquetas), `sales.ts` (ticket y
reparto), `settlements.ts` (cortes), `money.ts` (centavos y comisiones), `reports.ts` (reportes y ganancia), `purchases.ts` (compras), `import-items.ts` / `import-sheet.ts` (carga desde Excel), `settings.ts` (configuración del negocio, incluido el % general de consignación).

## Quién ve qué

- Administradores y empleados **dan de alta, editan, apartan y venden**
  cualquier prenda. Los consignantes no entran al sistema: su estado de cuenta
  se consulta en `/consignantes/[id]` y se les puede mandar por WhatsApp.
- El **dinero** (reparto, reportes, compras, cuentas, costo de las prendas) solo
  lo ven los administradores. El personal es de sueldo fijo.
- Las fotos no son públicas: se sirven únicamente con sesión iniciada.

## Pruebas

```bash
npm test
```

Cubren lo que cuesta dinero si se rompe: normalización de códigos, redondeo del
reparto tienda/consignante y reparto de descuentos entre varios dueños.

## Antes de ponerlo en producción

- **Cambia los secretos**: pon un `SESSION_SECRET` largo y propio, y cambia las
  contraseñas que dejó el seed (`cambiar123`).
- **Las fotos se guardan en disco** (`UPLOAD_DIR`). Eso funciona en un VPS o en
  una máquina propia, pero **no en un hosting sin disco persistente** como
  Vercel: ahí las fotos desaparecerían en cada despliegue. Si se va por ese
  camino, hay que mover `savePhoto`/`/api/foto` a un bucket (S3, R2) — es el
  único punto del sistema que toca el sistema de archivos.
- **Respaldos de la base**: es donde vive el dinero. `pg_dump` diario y listo.
