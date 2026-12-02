import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { BLOQUE } from './listado'

type Lectura<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/**
 * Lee todas las filas en bloques de 1000 (el máximo que devuelve PostgREST) hasta un bloque
 * incompleto. Con `limite`, deja de leer en cuanto lo supera y devuelve lo leído hasta ahí.
 */
export async function leerEnBloques<T>(consulta: (desde: number, hasta: number) => Lectura<T>, limite?: number) {
  const rows: T[] = []
  for (let desde = 0; ; desde += BLOQUE) {
    const { data, error } = await consulta(desde, desde + BLOQUE - 1)
    if (error) throw new Error(error.message)
    const bloque = data ?? []
    rows.push(...bloque)
    if (bloque.length < BLOQUE || (limite !== undefined && rows.length > limite)) return rows
  }
}

/** Años con registros, de mayor a menor, a partir de la fecha más antigua y la más reciente. */
export async function aniosConRegistros(
  supabase: SupabaseClient<Database>,
  vista: 'pagos_info' | 'movimientos_info',
  columna: 'fecha_pago' | 'fecha_movimiento',
): Promise<number[]> {
  const extremo = async (ascending: boolean) => {
    const { data, error } = await supabase
      .from(vista)
      .select(columna)
      .not(columna, 'is', null)
      .order(columna, { ascending })
      .limit(1)
    if (error) throw new Error(`No se pudieron leer los años: ${error.message}`)
    const fecha = (data?.[0] as unknown as Record<string, string | null> | undefined)?.[columna]
    return fecha ? Number(fecha.slice(0, 4)) : null
  }
  const [min, max] = await Promise.all([extremo(true), extremo(false)])
  if (min === null || max === null) return []
  return Array.from({ length: max - min + 1 }, (_, i) => max - i)
}

/** Suma en centavos enteros para evitar errores de redondeo de punto flotante. */
export const centavos = (importe: number | null | undefined) => Math.round((importe ?? 0) * 100)
