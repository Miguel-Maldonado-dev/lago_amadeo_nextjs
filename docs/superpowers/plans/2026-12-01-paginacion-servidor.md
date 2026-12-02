# Paginación en el servidor para Pagos y Movimientos: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pagos y Movimientos muestran solo la página visible, con los registros más recientes primero, mientras sus métricas y la exportación cubren todos los registros filtrados, sin importar el límite de 1,000 filas de PostgREST.

**Architecture:** Los filtros, la página y el orden viven en la URL. La página (un Server Component) consulta una página con `count: 'exact'` y `.range`, más un resumen que lee importe y tipo en bloques de 1,000, ambos con la misma función de filtros. `DataTable` gana un modo servidor controlado.

**Tech Stack:** Next.js 16 App Router, React 19 (`useTransition`), Supabase / PostgREST, Zod 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-paginacion-servidor-design.md`

## Global Constraints

- Sin commits y sin levantar el servidor. Validar con `npm test`, `npx tsc --noEmit`, `npm run lint` y `npm run build`.
- Sin cambios de base de datos: ni esquema, ni funciones SQL, ni configuración de PostgREST.
- Tamaño de bloque: 1,000. Valores de `filas`: 10, 25 o 50, con 10 por defecto. `orden` por defecto: `fecha.desc`. Límite de exportación: 20,000 filas.
- Las consultas de lista de Pagos **nunca** seleccionan `file_data`.
- Todo orden lleva `id desc` como desempate.
- Las sumas se hacen en centavos enteros (`Math.round(importe * 100)`).
- Texto que se muestra al superar el límite de exportación: "Hay demasiados movimientos para exportar; aplica un filtro de año o mes."

## Review Focus

1. **Página fuera de rango** (`?pagina=999`, o filtrar estando en la página 5): la vista muestra la última página válida, no una tabla vacía. Prueba en la tarea 5.
2. **Búsqueda con `,`, `(`, `)`, `%`, `_`, `*` o `\`:** no rompe el `.or` ni cambia el sentido de la consulta. Prueba en la tarea 1.
3. **Exactamente 1,000 o 2,000 filas:** el resumen hace una lectura más, que devuelve vacío, y no cae en un ciclo infinito. Prueba en la tarea 2.
4. **Filtro de solo mes sin años en la base:** la tabla queda vacía y la consulta no falla. Prueba en la tarea 1.
5. **Un movimiento con `importe` nulo:** suma 0 y no se convierte en `NaN`. Prueba en la tarea 2.

---

### Task 1: Parámetros y filtros compartidos

**Files:**
- Create: `src/lib/listado.ts` (parámetros comunes, escape y rangos de fecha) y `src/lib/listado.test.ts`
- Create: `src/features/pagos/listado.ts`, `src/features/movimientos/listado.ts` y sus `.test.ts`

**Interfaces:**
- Produces, en `src/lib/listado.ts`:
  - `FILAS = [10, 25, 50] as const`, `BLOQUE = 1000`
  - `type Paginacion = { pagina: number; filas: number; orden: { clave: string; dir: 'asc' | 'desc' } }`
  - `parsePaginacion(sp: Record<string, string | string[] | undefined>, claves: readonly string[]): Paginacion`, que tolera valores inválidos y usa por defecto `{ pagina: 1, filas: 10, orden: { clave: 'fecha', dir: 'desc' } }`
  - `escaparOr(texto: string): string`, que antepone `\` a `% _ * \` y elimina `, ( )`
  - `rangoFechas(anio: number | null, mes: number | null, anios: number[]): { desde: string; hasta: string }[] | null`
    - Devuelve `null` si no hay filtro de fecha.
    - Con año, o con año y mes, devuelve un rango `[desde, hasta)`.
    - Con solo mes, devuelve un rango por cada año de `anios`, y `[]` si no hay años.
  - `aplicarRangos<Q>(q: Q, columna: string, rangos): Q`
    - Sin rangos, devuelve la consulta igual.
    - Con un rango, aplica `gte` y `lt`.
    - Con varios, usa `.or('and(col.gte.x,col.lt.y),…')`.
    - Con `[]`, aplica `.eq('id', -1)` para no devolver filas.
- Produces, en `src/features/pagos/listado.ts`:
  - `type FiltrosPagos = { q: string; anio: number | null; mes: number | null; concepto: number | null }`
  - `parseFiltrosPagos(sp): FiltrosPagos`
  - `ORDEN_PAGOS = { fecha: 'fecha_pago', importe: 'importe', referencia: 'referencia', concepto: 'concepto' }`
  - `aplicarFiltrosPagos<Q>(q: Q, f: FiltrosPagos, anios: number[]): Q`, que busca sobre `referencia`, `concepto` y `direccion`
- Produces, en `src/features/movimientos/listado.ts`:
  - `FiltrosMovimientos = { q; anio; mes; tipo: number | null }`
  - `parseFiltrosMovimientos`
  - `ORDEN_MOVIMIENTOS = { fecha: 'fecha_movimiento', importe: 'importe', descripcion: 'descripcion' }`
  - `aplicarFiltrosMovimientos`, que busca sobre `referencia` y `descripcion`

- [ ] **Step 1: Write the failing tests.**
  - **`rangoFechas`:**
    - `(2026, null, [])` da `[{ desde: '2026-01-01', hasta: '2027-01-01' }]`.
    - `(2026, 12, [])` da `[{ desde: '2026-12-01', hasta: '2027-01-01' }]`.
    - `(null, 3, [2026, 2025])` da dos rangos, uno de marzo de cada año.
    - `(null, 3, [])` da `[]`.
    - `(null, null, …)` da `null`.
  - **`escaparOr`:** `'a,b(c)%_*\\'` da `'abc\\%\\_\\*\\\\'`.
  - **`parsePaginacion`:**
    - `{ pagina: 'x', filas: '7', orden: 'hack.up' }` da los valores por defecto.
    - `{ pagina: '3', filas: '25', orden: 'importe.asc' }` da `{ pagina: 3, filas: 25, orden: { clave: 'importe', dir: 'asc' } }`.
  - **`aplicarFiltrosPagos`** sobre un `fakeQuery`:
    - Con `q = 'ag,ua'` produce `or('referencia.ilike.%agua%,concepto.ilike.%agua%,direccion.ilike.%agua%')`.
    - `concepto: 3` produce `eq('concepto_id', 3)`.
    - `anio: 2026` produce `gte('fecha_pago', '2026-01-01')` y `lt('fecha_pago', '2027-01-01')`.
    - `mes: 3` sin años produce `eq('id', -1)` (Review Focus 4).
  - **`aplicarFiltrosMovimientos`:** las mismas pruebas, con `tipo: 2` produciendo `eq('tipo_id', 2)`.
- [ ] **Step 2: Run** `npx vitest run src/lib/listado.test.ts src/features/pagos/listado.test.ts src/features/movimientos/listado.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** los tres módulos.
- [ ] **Step 4: Run** el mismo comando. Expected: PASS.

### Task 2: Consultas de página, resumen y años

**Files:**
- Modify: `src/features/pagos/queries.ts` y `src/features/movimientos/queries.ts` (agregar funciones; las existentes se quedan hasta la tarea 6)
- Test: `src/features/pagos/listado-queries.test.ts` y `src/features/movimientos/listado-queries.test.ts`

**Interfaces:**
- Consumes: todo lo de la tarea 1.
- Produces:
  - `aniosConRegistros(supabase, vista: 'pagos_info' | 'movimientos_info', columna: 'fecha_pago' | 'fecha_movimiento'): Promise<number[]>`, en `src/lib/listado-queries.ts`, junto con `leerEnBloques<T>(consulta: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]>`.
  - `COLUMNAS_PAGOS = 'id, referencia, concepto, concepto_id, direccion, domicilio_id, importe, fecha_pago, metodo_pago, tipo_pago_id, anio, mes'`.
  - `listPagosPagina(supabase, f: FiltrosPagos, p: Paginacion, anios: number[]): Promise<{ rows: PagoListado[]; total: number }>`, con `type PagoListado` igual a las columnas anteriores.
  - `resumenPagos(supabase, f, anios): Promise<{ total: number; importe: number; extras: number }>`.
  - `listMovimientosPagina(...)`: `{ rows: Views<'movimientos_info'>[]; total }`.
  - `resumenMovimientos(...)`: `{ ingresos; egresos; total }`.
  - `listMovimientosFiltrados(supabase, f, orden, anios, limite: number): Promise<Views<'movimientos_info'>[] | 'excede'>`.
  - `listUltimosMovimientos(supabase, n: number)`.

- [ ] **Step 1: Write the failing tests**, con `fakeSupabase` en secuencia.
  - **`listPagosPagina`:**
    - `select` recibe `COLUMNAS_PAGOS` (sin `file_data`) con `{ count: 'exact' }`.
    - `order('fecha_pago', { ascending: false })` y después `order('id', { ascending: false })`.
    - `range(20, 29)` para `pagina: 3, filas: 10`.
    - Devuelve `{ rows, total: 1103 }` desde `count`.
  - **`resumenPagos`:**
    - Con bloques de 1,000, 1,000 y 500 filas (`importe: 0.1`, la mitad `tipo_pago_id: 2`) da `total: 2500`, `importe: 250` exacto y `extras: 1250`.
    - Hace `range(0,999)`, `range(1000,1999)` y `range(2000,2999)`.
  - **Review Focus 3:** con exactamente 1,000 filas y luego `[]`, hace 2 lecturas y termina.
  - **Review Focus 5:** `importe: null` cuenta como 0.
  - **`resumenMovimientos`:** suma por `tipo_id` (1 ingresos, 2 egresos).
  - **`listMovimientosFiltrados`:** con `limite` en 2,000 y 3 bloques llenos devuelve `'excede'`.
  - **`aniosConRegistros`:**
    - Con la fila más antigua `2024-05-01` y la más reciente `2026-11-30` da `[2026, 2025, 2024]`.
    - Sin filas da `[]`.
  - **`listUltimosMovimientos(sb, 5)`:** produce `limit(5)`.
  - Un `error` en cualquier consulta lanza `Error` con el prefijo que ya usa cada archivo.
- [ ] **Step 2: Run** `npx vitest run src/lib src/features/pagos src/features/movimientos`. Expected: FAIL en las pruebas nuevas.
- [ ] **Step 3: Implement.** Cada consulta se construye como `aplicarFiltros*(supabase.from(v).select(...), f, anios)`.
- [ ] **Step 4: Run** el mismo comando. Expected: PASS.

### Task 3: `DataTable` en modo servidor

**Files:**
- Modify: `src/components/data-table.tsx`
- Test: `src/components/data-table.test.tsx`

**Interfaces:**
- Produces: la prop opcional `server?: { pagina: number; filas: number; total: number; orden: { clave: string; dir: 'asc' | 'desc' } | null; onPagina(p: number): void; onFilas(f: number): void; onOrden(o: { clave: string; dir: 'asc' | 'desc' }): void; cargando?: boolean }`.
  - Con `server`, `rows` ya es la página: no se ordena ni se corta.
  - El estado de la tabla (página, tamaño y orden) viene de `server`.
  - El clic en un encabezado ordenable alterna `desc` y `asc` en `onOrden`.
  - `cargando` agrega `aria-busy="true"` y `opacity-60` al contenedor.

- [ ] **Step 1: Write the failing tests:**
  - En modo servidor, 10 filas con `total: 1103` muestran "Mostrando 21 a 30 de 1103" en la página 3.
  - "Página siguiente" llama a `onPagina(4)`.
  - Cambiar las filas por página a 25 llama a `onFilas(25)`.
  - El clic en un encabezado ordenable llama a `onOrden({ clave, dir: 'desc' })`, y si ya estaba en `desc`, a `{ dir: 'asc' }`.
  - Las filas se muestran en el orden recibido, sin reordenar.
  - `cargando` agrega `aria-busy`.
  - Las pruebas existentes no cambian.
- [ ] **Step 2: Run** `npx vitest run src/components/data-table.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS, incluidas las pruebas anteriores.

### Task 4: Hook de URL para listados

**Files:**
- Create: `src/lib/use-listado-url.ts` y su test

**Interfaces:**
- Produces: `useListadoUrl(): { actualizar(cambios: Record<string, string | number | null>, opciones?: { mantenerPagina?: boolean }): void; limpiar(): void; cargando: boolean }`
  - Lee y escribe `useSearchParams` y `router.replace` dentro de `startTransition`.
  - Elimina los valores `null`, `''` y los valores por defecto (`pagina=1`, `filas=10`, `orden=fecha.desc`).
  - Si no se pasa `mantenerPagina`, quita `pagina`, para volver a la página 1.

- [ ] **Step 1: Write the failing tests.** Simular `next/navigation`.
  - Con `?anio=2026&pagina=3`, `actualizar({ mes: 3 })` produce `replace('/pagos?anio=2026&mes=3')`.
  - `actualizar({ pagina: 4 }, { mantenerPagina: true })` produce `?anio=2026&pagina=4`.
  - `actualizar({ anio: null })` quita `anio`.
  - `limpiar()` produce `replace('/pagos')`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.

### Task 5: Pantallas de Pagos y Movimientos

**Files:**
- Modify:
  - `src/app/(app)/pagos/page.tsx`, `src/features/pagos/components/pagos-view.tsx`, `pagos-table.tsx`
  - `src/app/(app)/movimientos/page.tsx`, `src/features/movimientos/components/movimientos-view.tsx`, `movimientos-table.tsx`
- Delete when no longer used: `filterPagos`, `aniosDisponibles` y `conceptosDisponibles` de `pagos-filters.ts`, y `filterMovimientos` y `aniosDisponibles` de `movimientos-filters.ts`. `movimientosMetrics` se queda si la exportación lo sigue usando; si no, se borra.
- Test: actualizar `pagos-table.test.tsx`, `movimientos-table.test.tsx` y los tests de filtros. Crear `pagos-view.test.tsx` y `movimientos-view.test.tsx`.

**Interfaces:**
- **Pagos `page.tsx`:**
  1. Usa `searchParams` con `parseFiltrosPagos` y `parsePaginacion(sp, Object.keys(ORDEN_PAGOS))`.
  2. Lee primero `anios = await aniosConRegistros(...)`, porque el filtro de solo mes los necesita.
  3. Después lee en `Promise.all`: `listPagosPagina`, `resumenPagos`, los conceptos del catálogo (`listConceptosRecurrentes` + `listConceptosExtra`), el usuario, los domicilios y los métodos de pago.
  4. Si `pagina > max(1, ceil(total / filas))`, hace `redirect` a la URL con la última página válida (Review Focus 1).
- **`PagosView`:** recibe `{ rows, total, resumen, anios, conceptos, filtros, paginacion }`.
  - Los filtros son controlados por URL mediante `useListadoUrl`.
  - La búsqueda tiene estado local, debounce de 300 ms y `actualizar({ q })`.
  - Las métricas usan `resumen`.
  - La tabla usa `DataTable` en modo `server`.
- **Movimientos:** sigue el mismo patrón. `saldo` sigue saliendo de `getResumenFinanciero`.

- [ ] **Step 1: Write the failing tests:**
  - **Vista de Pagos:** con `resumen { total: 1103, importe: 250000, extras: 40 }`, "Total de pagos" muestra `1103` aunque `rows` tenga 10.
  - Elegir el año 2026 llama a `replace` sin `pagina`.
  - "Limpiar filtros" llama a `replace('/pagos')`.
  - Las opciones de concepto vienen de la prop `conceptos`.
  - La vista de Movimientos tiene las pruebas equivalentes, con ingresos y egresos.
  - `pagos-table` y `movimientos-table` reenvían `server` a `DataTable`.
- [ ] **Step 2: Run** `npx vitest run src/features/pagos src/features/movimientos`. Expected: FAIL.
- [ ] **Step 3: Implement**, incluido el `redirect` de la página fuera de rango.
- [ ] **Step 4: Run** el mismo comando. Expected: PASS. También `npx tsc --noEmit` sin errores.

### Task 6: Exportación de Movimientos e Inicio

**Files:**
- Create: `src/features/movimientos/export/actions.ts` (`'use server'`) y su test
- Modify: `exportar-movimientos.tsx` y su test, `src/app/(app)/page.tsx`
- Delete: `listMovimientos` y `listPagos`, si ya no tienen usos (comprobarlo con grep)

**Interfaces:**
- **`obtenerMovimientosParaExportar(filtros: FiltrosMovimientos, orden: Paginacion['orden']): Promise<ActionResult<{ rows: Views<'movimientos_info'>[]; totales: { ingresos: number; egresos: number } }>>`**
  - Usa `runAction(null, …)` y vuelve a validar los filtros con el esquema.
  - Si `listMovimientosFiltrados` devuelve `'excede'` con el límite de 20,000, responde `fail('Hay demasiados movimientos para exportar; aplica un filtro de año o mes.')`.
- **`ExportarMovimientos`:** recibe `{ filtros, orden, total }` en lugar de `rows`.
  - Al exportar llama a la acción. Con `ok: false` muestra `toast.error(error)`.
  - Construye las filas con `filasExport(rows)` y usa los totales devueltos por la acción.
  - Se deshabilita con `total === 0`.
- **Inicio:** usa `listUltimosMovimientos(supabase, 5)`.

- [ ] **Step 1: Write the failing tests:**
  - La acción con un usuario sin sesión devuelve el mensaje de sesión.
  - Con `'excede'` devuelve el texto exacto de las restricciones.
  - Con filas, devuelve las filas y los totales.
  - El botón llama a la acción con `filtros` y `orden`, y crea el Excel con lo devuelto; ajustar la prueba existente.
  - El botón queda deshabilitado con `total: 0`.
  - Con un error, muestra `toast.error`.
- [ ] **Step 2: Run** `npx vitest run src/features/movimientos src/app`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** el mismo comando. Expected: PASS.
- [ ] **Step 5: Verificación final.**
  - `npm test`, `npx tsc --noEmit`, `npm run lint` y `npm run build` en verde.
  - `grep -rn "file_data" src/features/pagos/queries.ts` solo aparece en `getPagoRecibo` y en las acciones.
