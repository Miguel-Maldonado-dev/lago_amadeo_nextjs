import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { TIPO_PAGO } from '@/lib/constants'
import type { Tables, Views } from '@/lib/supabase/types'
import type { Paginacion } from '@/lib/listado'
import { centavos, leerEnBloques } from '@/lib/listado-queries'
import { aplicarFiltrosPagos, ORDEN_PAGOS, type FiltrosPagos } from './listado'

export async function getPagoRecibo(
  supabase: SupabaseClient<Database>,
  pagoId: number,
): Promise<{ referencia: string; file_data: string | null } | null> {
  const { data, error } = await supabase
    .from('pagos')
    .select('referencia, file_data')
    .eq('id', pagoId)
    .maybeSingle()
  if (error) throw new Error(`No se pudo leer el recibo: ${error.message}`)
  return data
}

export async function getPagoIdPorCuota(
  supabase: SupabaseClient<Database>,
  cuotaId: number,
): Promise<number | null> {
  const { data, error } = await supabase
    .from('pagos')
    .select('id')
    .eq('cuota_id', cuotaId)
    .order('id', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`No se pudo leer el pago: ${error.message}`)
  return data?.id ?? null
}

export async function listMetodosPago(supabase: SupabaseClient<Database>): Promise<Tables<'metodos_pago'>[]> {
  const { data, error } = await supabase.from('metodos_pago').select('*').order('id', { ascending: true })
  if (error) throw new Error(`No se pudieron leer los métodos de pago: ${error.message}`)
  return data ?? []
}

export type PagoInfo = Views<'pagos_info'>

export async function listPagosExtraDomicilio(
  supabase: SupabaseClient<Database>,
  domicilioId: number,
): Promise<PagoInfo[]> {
  const { data, error } = await supabase
    .from('pagos_info')
    .select('*')
    .eq('domicilio_id', domicilioId)
    .eq('tipo_pago_id', TIPO_PAGO.EXTRA)
    .order('id', { ascending: false })
  if (error) throw new Error(`No se pudieron leer los pagos extra: ${error.message}`)
  return data ?? []
}

export async function listConceptosExtra(supabase: SupabaseClient<Database>): Promise<Tables<'conceptos_pago'>[]> {
  const { data, error } = await supabase
    .from('conceptos_pago')
    .select('*')
    .eq('tipo_pago_id', TIPO_PAGO.EXTRA)
    .order('id', { ascending: true })
  if (error) throw new Error(`No se pudieron leer los conceptos extra: ${error.message}`)
  return data ?? []
}

export async function getConceptoPago(
  supabase: SupabaseClient<Database>,
  id: number,
): Promise<Tables<'conceptos_pago'> | null> {
  const { data, error } = await supabase.from('conceptos_pago').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(`No se pudo leer el concepto: ${error.message}`)
  return data
}

/** Columnas de la tabla de Pagos: nunca `file_data` (el PDF del recibo en base64). */
export const COLUMNAS_PAGOS =
  'id, referencia, concepto, concepto_id, direccion, domicilio_id, importe, fecha_pago, metodo_pago, tipo_pago_id, anio, mes'

export type PagoListado = Omit<PagoInfo, 'file_data' | 'created_at' | 'cuota_id' | 'metodo_pago_id' | 'user_id'>

export async function listPagosPagina(
  supabase: SupabaseClient<Database>,
  f: FiltrosPagos,
  p: Paginacion,
  anios: number[],
): Promise<{ rows: PagoListado[]; total: number }> {
  const columna = ORDEN_PAGOS[p.orden.clave as keyof typeof ORDEN_PAGOS] ?? ORDEN_PAGOS.fecha
  const desde = (p.pagina - 1) * p.filas
  const { data, error, count } = await aplicarFiltrosPagos(
    supabase.from('pagos_info').select(COLUMNAS_PAGOS, { count: 'exact' }),
    f,
    anios,
  )
    .order(columna, { ascending: p.orden.dir === 'asc' })
    .order('id', { ascending: false })
    .range(desde, desde + p.filas - 1)
  if (error) throw new Error(`No se pudieron leer los pagos: ${error.message}`)
  return { rows: (data ?? []) as PagoListado[], total: count ?? 0 }
}

export async function resumenPagos(
  supabase: SupabaseClient<Database>,
  f: FiltrosPagos,
  anios: number[],
): Promise<{ total: number; importe: number; extras: number }> {
  const rows = await leerEnBloques((desde, hasta) =>
    aplicarFiltrosPagos(supabase.from('pagos_info').select('importe, tipo_pago_id'), f, anios)
      .order('id', { ascending: false })
      .range(desde, hasta),
  )
  let suma = 0
  let extras = 0
  for (const r of rows) {
    suma += centavos(r.importe)
    if (r.tipo_pago_id === TIPO_PAGO.EXTRA) extras++
  }
  return { total: rows.length, importe: suma / 100, extras }
}
