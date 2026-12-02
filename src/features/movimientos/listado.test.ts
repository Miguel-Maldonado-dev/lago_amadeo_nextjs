import { describe, expect, it } from 'vitest'
import { callsOf, fakeQuery } from '@/test/fake-query'
import { aplicarFiltrosMovimientos, parseFiltrosMovimientos } from './listado'
import type { Filtrable } from '@/lib/listado'
import type { FakeQuery } from '@/test/fake-query'

const fq = () => fakeQuery() as FakeQuery & Filtrable

const base = { q: '', anio: null, mes: null, tipo: null }

describe('aplicarFiltrosMovimientos', () => {
  it('búsqueda, tipo y mes', () => {
    const q = fq()
    aplicarFiltrosMovimientos(q, { ...base, q: 'luz', tipo: 2, anio: 2026, mes: 3 }, [])
    expect(callsOf(q, 'or')[0].args).toEqual(['referencia.ilike.%luz%,descripcion.ilike.%luz%'])
    expect(q.calls).toContainEqual({ method: 'eq', args: ['tipo_id', 2] })
    expect(q.calls).toContainEqual({ method: 'gte', args: ['fecha_movimiento', '2026-03-01'] })
  })
})

describe('parseFiltrosMovimientos', () => {
  it('solo acepta tipo 1 o 2', () => {
    expect(parseFiltrosMovimientos({ tipo: '3' }).tipo).toBeNull()
    expect(parseFiltrosMovimientos({ tipo: '2' }).tipo).toBe(2)
  })
})
