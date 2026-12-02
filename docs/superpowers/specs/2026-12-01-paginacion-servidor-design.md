# Pagos y Movimientos con paginación en el servidor: diseño

Fecha: 2026-12-01 · Estado: pendiente de revisión

## Problema

PostgREST, la API de Supabase, devuelve como máximo 1,000 filas por consulta. `listPagos` y `listMovimientos` piden todas las filas de una vez, con `order id desc`. Al 2026-12-01 hay 1,103 pagos y 1,139 movimientos, así que **se pierden los registros más antiguos sin aviso**:

- Las métricas ("Total de pagos", "Importe recaudado", "Ingresos y egresos del conjunto") quedan por debajo del valor real.
- Los filtros por año o mes antiguo no encuentran registros que sí existen.
- La exportación de Movimientos sale incompleta.
- Inicio usa la misma consulta. Hoy solo muestra 5 filas, pero descarga 1,000.

Además, `pagos_info` se lee con `select('*')`, que incluye `file_data`: el PDF del recibo en base64. Es decir, cada visita a Pagos descarga hasta 1,000 PDFs que la pantalla nunca muestra.

## Objetivo

- La tabla muestra **solo la página visible**, con los registros más recientes primero.
- Las métricas se calculan sobre **todos** los registros que cumplen los filtros.
- La exportación incluye **todos** los registros filtrados.
- El funcionamiento no depende de cuántos registros haya.
- **Sin cambios en la base de datos.**

## Diseño

### Filtros y página en la URL

Igual que Reportes, el estado de la pantalla vive en la URL y la página (Server Component) consulta con él.

| Pantalla | Parámetros |
|---|---|
| Pagos | `q`, `anio`, `mes`, `concepto` (id de `conceptos_pago`), `pagina`, `filas` (10, 25 o 50), `orden` |
| Movimientos | `q`, `anio`, `mes`, `tipo` (1 o 2), `pagina`, `filas`, `orden` |

- **Validación:** cada pantalla valida los parámetros con un esquema Zod. Un valor inválido se ignora y se usa el valor por defecto: sin filtro, `pagina=1`, `filas=10` y `orden` en `fecha.desc`.
- **Escritura en la URL:** al cambiar un filtro, el cliente hace `router.replace` dentro de `startTransition` y vuelve a la página 1. La búsqueda mantiene el debounce de 300 ms.
- **Mientras carga:** la tabla se atenúa (`aria-busy`) hasta que llegan los datos nuevos.
- **Limpiar filtros:** deja solo la ruta base.

### Consultas (nuevas, en el `queries.ts` de cada feature)

- **`aplicarFiltrosPagos(query, filtros)`** y **`aplicarFiltrosMovimientos(query, filtros)`**: aplican los mismos filtros a cualquier consulta de su vista.
  - **Año y mes:** rango de fechas sobre `fecha_pago` o `fecha_movimiento`. Solo año da del 1 de enero al 1 de enero siguiente; año y mes, del día 1 al día 1 del mes siguiente; solo mes, ese mes de cualquier año, con `.or` sobre los años disponibles.
  - **Búsqueda:** `.or('referencia.ilike.%q%,concepto.ilike.%q%,direccion.ilike.%q%')` en Pagos, y `referencia,descripcion` en Movimientos. El texto se escapa: `%`, `_`, `\`, `,`, `(`, `)` y `*`.
  - **Concepto y tipo:** `eq`.
- **`listPagosPagina(supabase, filtros, { pagina, filas, orden })`:**
  - Selecciona las columnas de la tabla, **sin `file_data`**.
  - Usa `{ count: 'exact' }`, `.order` según `orden` (con desempate por `id desc`) y `.range`.
  - Devuelve `{ rows, total }`. Hay un equivalente para Movimientos.
- **`resumenPagos(supabase, filtros)` / `resumenMovimientos(supabase, filtros)`:**
  - Leen solo `importe` y `tipo_pago_id`, o `importe` y `tipo_id`, en bloques de 1,000 con `.range`, hasta que un bloque llega incompleto.
  - Devuelven `{ total, importe, extras }` o `{ ingresos, egresos, total }`.
  - Las sumas se hacen en centavos enteros, para evitar errores de redondeo.
  - Las agregaciones de PostgREST (`sum()`) están desactivadas por defecto, y activarlas o crear una función SQL implica tocar la base. Leer dos columnas numéricas es barato incluso con decenas de miles de filas, y la función SQL queda como mejora futura.
- **`aniosConRegistros(supabase, vista, columnaFecha)`:** usa dos consultas `limit 1`, la más antigua y la más reciente, y devuelve el rango de años, de mayor a menor. Reemplaza al `aniosDisponibles` actual, que solo veía las filas descargadas.
- **Conceptos:** las opciones de Pagos salen del catálogo `conceptos_pago` (todos los tipos), no de las filas descargadas.
- **Inicio:** `listUltimosMovimientos(supabase, 5)` reemplaza a `listMovimientos(...).slice(0, 5)`.
- **Paralelismo:** las tres lecturas de cada página (página, resumen y años) van en `Promise.all`.

### Tabla

- **Modo servidor en `DataTable`:** recibe `pagination={{ pagina, filas, total }}`, `sort={{ clave, dir }}` y `onPaginationChange`/`onSortChange`.
  - En este modo no ordena ni corta filas: muestra las que recibe y avisa los cambios.
  - El modo actual, en el cliente, se mantiene intacto para las demás tablas.
  - El texto "Mostrando X a Y de Z" usa `total`.
- **Orden:** las columnas ordenables en el servidor son Fecha, Importe, Referencia o Descripción, y Concepto. Se mapean a columnas reales de la vista. El orden por defecto es fecha descendente.

### Exportación de Movimientos

- **Nueva Server Action `obtenerMovimientosParaExportar(filtros)`:**
  - Usa `runAction(null, …)`, así que exige sesión, como la pantalla.
  - Lee **todas** las filas filtradas en bloques de 1,000, con las columnas de la tabla y en el orden actual.
  - El botón Exportar la llama y luego genera el archivo como hoy. El consolidado del PDF usa `resumenMovimientos`.
- **Límite:** 20,000 filas. Si se excede, muestra "Hay demasiados movimientos para exportar; aplica un filtro de año o mes."
- **Botón deshabilitado:** cuando `total === 0`.

## Fuera de alcance

- Cambios de esquema, funciones SQL o configuración de PostgREST.
- Búsqueda que ignore acentos. Hoy la búsqueda en el navegador ignora acentos (`normalize`) y `ilike` no lo hace, así que "jardineria" ya no encontrará "Jardinería". Igualarlo requiere `unaccent` en la base; se anota como mejora.
- Otras pantallas. Domicilios (cerca de 100), Residentes y Cuotas siguen en el cliente por ahora. Las cuotas también crecerán, pero eso va en otro cambio.

## Riesgos y mitigación

- **Diferencias entre los filtros de la tabla y los del resumen:** los dos usan la misma función `aplicarFiltros*`. Una prueba verifica que ambas consultas reciben las mismas llamadas de filtro.
- **Inyección en `.or`:** escape probado con `,()%_*\`.
- **Paginación inestable cuando hay fechas iguales:** el orden siempre agrega `id desc` como desempate.

## Pruebas

- **Esquemas de parámetros:** valores por defecto y valores inválidos.
- **`aplicarFiltros*`:**
  - Rangos de fecha de año, de año y mes, de solo mes, y de diciembre a enero.
  - El escape de la búsqueda.
- **Consultas de página:** el `range` correcto para `pagina`/`filas`, `count: 'exact'`, que no se lea `file_data`, y el desempate.
- **Resúmenes:**
  - Leen varios bloques hasta uno incompleto.
  - Suman en centavos.
  - Con 2,500 filas simuladas dan el total exacto.
- **`DataTable` en modo servidor:** no reordena, avisa los cambios de página, tamaño y orden, y muestra el total.
- **Vistas:** cambiar un filtro reemplaza la URL con `pagina=1`, y "Limpiar" limpia la URL.
- **Exportación:** llama a la acción con los filtros actuales y respeta el límite.
- **Inicio:** pide solo 5 movimientos.
