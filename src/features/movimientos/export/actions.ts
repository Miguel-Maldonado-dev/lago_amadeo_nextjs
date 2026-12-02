'use server'

import { fail, ok, type ActionResult } from '@/lib/action-result'
import { runAction } from '@/lib/auth/run-action'
import { parsePaginacion, type Orden } from '@/lib/listado'
import { aniosConRegistros } from '@/lib/listado-queries'
import { createClient } from '@/lib/supabase/server'
import type { Views } from '@/lib/supabase/types'
import { ORDEN_MOVIMIENTOS, parseFiltrosMovimientos, type FiltrosMovimientos } from '../listado'
import { listMovimientosFiltrados } from '../queries'
import { resumenExport } from './datos'

const LIMITE_EXPORTACION = 20000
const MSG_DEMASIADOS = 'Hay demasiados movimientos para exportar; aplica un filtro de año o mes.'

const texto = (v: unknown) => (v === null || v === undefined ? undefined : String(v))

/** Todas las filas filtradas para exportar (no solo la página visible), con sus totales. */
export async function obtenerMovimientosParaExportar(
  filtros: FiltrosMovimientos,
  orden: Orden,
): Promise<ActionResult<{ rows: Views<'movimientos_info'>[]; totales: { ingresos: number; egresos: number } }>> {
  return runAction(null, async () => {
    // Los argumentos llegan del cliente: se validan igual que los parámetros de la URL.
    const f = parseFiltrosMovimientos({
      q: texto(filtros?.q),
      anio: texto(filtros?.anio),
      mes: texto(filtros?.mes),
      tipo: texto(filtros?.tipo),
    })
    const o = parsePaginacion({ orden: `${orden?.clave}.${orden?.dir}` }, Object.keys(ORDEN_MOVIMIENTOS)).orden

    const supabase = await createClient()
    const anios = await aniosConRegistros(supabase, 'movimientos_info', 'fecha_movimiento')
    const rows = await listMovimientosFiltrados(supabase, f, o, anios, LIMITE_EXPORTACION)
    if (rows === 'excede') return fail(MSG_DEMASIADOS)
    return ok({ rows, totales: resumenExport(rows) })
  })
}
