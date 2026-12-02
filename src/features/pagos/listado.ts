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

export type FiltrosPagos = { q: string; anio: number | null; mes: number | null; concepto: number | null }

export const ORDEN_PAGOS = { fecha: 'fecha_pago', importe: 'importe', referencia: 'referencia', concepto: 'concepto' }

export function parseFiltrosPagos(sp: Params): FiltrosPagos {
  const c = primero(sp.concepto)
  return {
    q: parseBusqueda(sp),
    anio: parseAnio(sp),
    mes: parseMes(sp),
    concepto: c && /^\d+$/.test(c) ? Number(c) : null,
  }
}

export function aplicarFiltrosPagos<Q extends Filtrable>(q: Q, f: FiltrosPagos, anios: number[]): Q {
  let r = aplicarBusqueda(q, ['referencia', 'concepto', 'direccion'], f.q)
  r = aplicarIgual(r, 'concepto_id', f.concepto)
  return aplicarRangos(r, 'fecha_pago', rangoFechas(f.anio, f.mes, anios))
}
