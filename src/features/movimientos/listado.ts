import {
  aplicarBusqueda,
  aplicarIgual,
  aplicarRangos,
  parseAnio,
  parseBusqueda,
  parseMes,
  primero,
  rangoFechas,
  type Filtrable,
  type Params,
} from '@/lib/listado'
import { TIPO_MOVIMIENTO } from '@/lib/constants'

export type FiltrosMovimientos = { q: string; anio: number | null; mes: number | null; tipo: number | null }

export const ORDEN_MOVIMIENTOS = { fecha: 'fecha_movimiento', importe: 'importe', descripcion: 'descripcion' }

export function parseFiltrosMovimientos(sp: Params): FiltrosMovimientos {
  const t = Number(primero(sp.tipo))
  return {
    q: parseBusqueda(sp),
    anio: parseAnio(sp),
    mes: parseMes(sp),
    tipo: t === TIPO_MOVIMIENTO.INGRESO || t === TIPO_MOVIMIENTO.EGRESO ? t : null,
  }
}

export function aplicarFiltrosMovimientos<Q extends Filtrable>(q: Q, f: FiltrosMovimientos, anios: number[]): Q {
  let r = aplicarBusqueda(q, ['referencia', 'descripcion'], f.q)
  r = aplicarIgual(r, 'tipo_id', f.tipo)
  return aplicarRangos(r, 'fecha_movimiento', rangoFechas(f.anio, f.mes, anios))
}
