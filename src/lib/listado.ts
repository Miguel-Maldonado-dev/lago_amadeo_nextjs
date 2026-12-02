/** Utilidades compartidas por los listados paginados en el servidor (Pagos y Movimientos). */

export const FILAS = [10, 25, 50] as const
export const BLOQUE = 1000

export type Orden = { clave: string; dir: 'asc' | 'desc' }
export type Paginacion = { pagina: number; filas: number; orden: Orden }
export type Params = Record<string, string | string[] | undefined>
export type Rango = { desde: string; hasta: string }

/*
 * Forma mínima de un query builder de PostgREST que aceptan los filtros. Los parámetros `never[]`
 * permiten pasar el builder tipado de Supabase (sus columnas son literales) sin `any`.
 */
export type Filtrable = {
  eq: (...args: never[]) => Filtrable
  gte: (...args: never[]) => Filtrable
  lt: (...args: never[]) => Filtrable
  or: (...args: never[]) => Filtrable
}
type Llamable = { [K in keyof Filtrable]: (...args: unknown[]) => unknown }

export const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

function entero(v: string | undefined, min: number, max: number): number | null {
  if (!v || !/^\d+$/.test(v)) return null
  const n = Number(v)
  return n >= min && n <= max ? n : null
}

export const parseAnio = (sp: Params) => entero(primero(sp.anio), 2000, 2100)
export const parseMes = (sp: Params) => entero(primero(sp.mes), 1, 12)
export const parseBusqueda = (sp: Params) => (primero(sp.q) ?? '').trim()

export function parsePaginacion(sp: Params, claves: readonly string[]): Paginacion {
  const pagina = entero(primero(sp.pagina), 1, 1_000_000) ?? 1
  const f = entero(primero(sp.filas), 1, 1000)
  const filas = f !== null && (FILAS as readonly number[]).includes(f) ? f : 10
  const [clave, dir] = (primero(sp.orden) ?? '').split('.')
  const orden: Orden =
    claves.includes(clave) && (dir === 'asc' || dir === 'desc') ? { clave, dir } : { clave: 'fecha', dir: 'desc' }
  return { pagina, filas, orden }
}

/** Texto seguro dentro de `.or(...)`: quita separadores y escapa los comodines de `ilike`. */
export function escaparOr(texto: string): string {
  return texto.replace(/[,()]/g, '').replace(/[\\%_*]/g, (c) => `\\${c}`)
}

const iso = (anio: number, mes: number) => `${anio}-${String(mes).padStart(2, '0')}-01`
const siguiente = (anio: number, mes: number) => (mes === 12 ? iso(anio + 1, 1) : iso(anio, mes + 1))

/** Rangos `[desde, hasta)`; `null` si no hay filtro de fecha. Solo mes: un rango por cada año con registros. */
export function rangoFechas(anio: number | null, mes: number | null, anios: number[]): Rango[] | null {
  if (anio === null && mes === null) return null
  if (anio !== null && mes === null) return [{ desde: iso(anio, 1), hasta: iso(anio + 1, 1) }]
  const años = anio !== null ? [anio] : anios
  return años.map((a) => ({ desde: iso(a, mes!), hasta: siguiente(a, mes!) }))
}

export function aplicarRangos<Q extends Filtrable>(q: Q, columna: string, rangos: Rango[] | null): Q {
  const b = q as unknown as Llamable
  if (rangos === null) return q
  // Sin años con registros, un filtro de solo mes no puede coincidir con nada.
  if (rangos.length === 0) return b.eq('id', -1) as Q
  if (rangos.length === 1) {
    return (b.gte(columna, rangos[0].desde) as Llamable).lt(columna, rangos[0].hasta) as Q
  }
  return b.or(rangos.map((r) => `and(${columna}.gte.${r.desde},${columna}.lt.${r.hasta})`).join(',')) as Q
}

export function aplicarBusqueda<Q extends Filtrable>(q: Q, columnas: string[], texto: string): Q {
  const t = escaparOr(texto)
  if (!t) return q
  return (q as unknown as Llamable).or(columnas.map((c) => `${c}.ilike.%${t}%`).join(',')) as Q
}

export function aplicarIgual<Q extends Filtrable>(q: Q, columna: string, valor: number | null): Q {
  return valor === null ? q : ((q as unknown as Llamable).eq(columna, valor) as Q)
}

/** Última página válida para `total` filas (al menos 1). */
export function paginaValida(p: Paginacion, total: number): number {
  return Math.min(p.pagina, Math.max(1, Math.ceil(total / p.filas)))
}
