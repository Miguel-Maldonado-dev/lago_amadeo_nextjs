import { describe, expect, it } from 'vitest'
import { callsOf, fakeQuery } from '@/test/fake-query'
import { aplicarFiltrosPagos, parseFiltrosPagos } from './listado'
import type { Filtrable } from '@/lib/listado'
import type { FakeQuery } from '@/test/fake-query'

const fq = () => fakeQuery() as FakeQuery & Filtrable

const base = { q: '', anio: null, mes: null, concepto: null }

describe('aplicarFiltrosPagos', () => {
  it('búsqueda escapada sobre referencia, concepto y dirección', () => {
    const q = fq()
    aplicarFiltrosPagos(q, { ...base, q: 'ag,ua' }, [])
    expect(callsOf(q, 'or')[0].args).toEqual([
      'referencia.ilike.%agua%,concepto.ilike.%agua%,direccion.ilike.%agua%',
    ])
  })
  it('concepto y año', () => {
    const q = fq()
    aplicarFiltrosPagos(q, { ...base, concepto: 3, anio: 2026 }, [])
    expect(q.calls).toContainEqual({ method: 'eq', args: ['concepto_id', 3] })
    expect(q.calls).toContainEqual({ method: 'gte', args: ['fecha_pago', '2026-01-01'] })
    expect(q.calls).toContainEqual({ method: 'lt', args: ['fecha_pago', '2027-01-01'] })
  })
  it('solo mes sin años no devuelve filas', () => {
    const q = fq()
    aplicarFiltrosPagos(q, { ...base, mes: 3 }, [])
    expect(q.calls).toEqual([{ method: 'eq', args: ['id', -1] }])
  })
  it('sin filtros no agrega llamadas', () => {
    const q = fq()
    aplicarFiltrosPagos(q, base, [2026])
    expect(q.calls).toHaveLength(0)
  })
})

describe('parseFiltrosPagos', () => {
  it('lee y valida parámetros', () => {
    expect(parseFiltrosPagos({ q: ' agua ', anio: '2026', mes: '13', concepto: 'x' })).toEqual({
      q: 'agua',
      anio: 2026,
      mes: null,
      concepto: null,
    })
  })
})
