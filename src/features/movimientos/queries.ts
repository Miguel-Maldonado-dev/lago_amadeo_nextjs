import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { TIPO_MOVIMIENTO } from '@/lib/constants'
import type { Orden, Paginacion } from '@/lib/listado'
import { centavos, leerEnBloques } from '@/lib/listado-queries'
import type { Tables, Views } from '@/lib/supabase/types'
import { aplicarFiltrosMovimientos, ORDEN_MOVIMIENTOS, type FiltrosMovimientos } from './listado'

export async function listTiposMovimiento(
  supabase: SupabaseClient<Database>,
): Promise<Tables<'tipos_movimientos'>[]> {
  const { data, error } = await supabase.from('tipos_movimientos').select('*').order('id', { ascending: true })
  if (error) throw new Error(`No se pudieron leer los tipos de movimiento: ${error.message}`)
  return data ?? []
}

type Movimiento = Views<'movimientos_info'>

const columnaOrden = (o: Orden) => ORDEN_MOVIMIENTOS[o.clave as keyof typeof ORDEN_MOVIMIENTOS] ?? ORDEN_MOVIMIENTOS.fecha

export async function listMovimientosPagina(
  supabase: SupabaseClient<Database>,
  f: FiltrosMovimientos,
  p: Paginacion,
  anios: number[],
): Promise<{ rows: Movimiento[]; total: number }> {
  const desde = (p.pagina - 1) * p.filas
  const { data, error, count } = await aplicarFiltrosMovimientos(
    supabase.from('movimientos_info').select('*', { count: 'exact' }),
    f,
    anios,
  )
    .order(columnaOrden(p.orden), { ascending: p.orden.dir === 'asc' })
    .order('id', { ascending: false })
    .range(desde, desde + p.filas - 1)
  if (error) throw new Error(`No se pudieron leer los movimientos: ${error.message}`)
  return { rows: data ?? [], total: count ?? 0 }
}

export async function resumenMovimientos(
  supabase: SupabaseClient<Database>,
  f: FiltrosMovimientos,
  anios: number[],
): Promise<{ ingresos: number; egresos: number; total: number }> {
  const rows = await leerEnBloques((desde, hasta) =>
    aplicarFiltrosMovimientos(supabase.from('movimientos_info').select('importe, tipo_id'), f, anios)
      .order('id', { ascending: false })
      .range(desde, hasta),
  )
  let ingresos = 0
  let egresos = 0
  for (const r of rows) {
    if (r.tipo_id === TIPO_MOVIMIENTO.INGRESO) ingresos += centavos(r.importe)
    else if (r.tipo_id === TIPO_MOVIMIENTO.EGRESO) egresos += centavos(r.importe)
  }
  return { ingresos: ingresos / 100, egresos: egresos / 100, total: rows.length }
}

/** Todas las filas filtradas en el orden pedido, o `'excede'` si pasan de `limite`. */
export async function listMovimientosFiltrados(
  supabase: SupabaseClient<Database>,
  f: FiltrosMovimientos,
  orden: Orden,
  anios: number[],
  limite: number,
): Promise<Movimiento[] | 'excede'> {
  const rows = await leerEnBloques(
    (desde, hasta) =>
      aplicarFiltrosMovimientos(supabase.from('movimientos_info').select('*'), f, anios)
        .order(columnaOrden(orden), { ascending: orden.dir === 'asc' })
        .order('id', { ascending: false })
        .range(desde, hasta),
    limite,
  )
  return rows.length > limite ? 'excede' : rows
}

export async function listUltimosMovimientos(supabase: SupabaseClient<Database>, n: number): Promise<Movimiento[]> {
  const { data, error } = await supabase
    .from('movimientos_info')
    .select('*')
    .order('fecha_movimiento', { ascending: false })
    .order('id', { ascending: false })
    .limit(n)
  if (error) throw new Error(`No se pudieron leer los movimientos: ${error.message}`)
  return data ?? []
}
