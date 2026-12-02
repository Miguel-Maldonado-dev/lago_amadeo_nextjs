import { describe, expect, it } from 'vitest'
import { fakeQuery, callsOf } from '@/test/fake-query'
import { aplicarRangos, escaparOr, paginaValida, parsePaginacion, rangoFechas } from './listado'
import type { Filtrable } from './listado'
import type { FakeQuery } from '@/test/fake-query'

const fq = () => fakeQuery() as FakeQuery & Filtrable

describe('rangoFechas', () => {
  it('año completo y diciembre cruzan al año siguiente', () => {
    expect(rangoFechas(2026, null, [])).toEqual([{ desde: '2026-01-01', hasta: '2027-01-01' }])
    expect(rangoFechas(2026, 12, [])).toEqual([{ desde: '2026-12-01', hasta: '2027-01-01' }])
    expect(rangoFechas(2026, 3, [])).toEqual([{ desde: '2026-03-01', hasta: '2026-04-01' }])
  })
  it('solo mes genera un rango por año disponible', () => {
    expect(rangoFechas(null, 3, [2026, 2025])).toEqual([
      { desde: '2026-03-01', hasta: '2026-04-01' },
      { desde: '2025-03-01', hasta: '2025-04-01' },
    ])
    expect(rangoFechas(null, 3, [])).toEqual([])
  })
  it('sin filtro de fecha devuelve null', () => {
    expect(rangoFechas(null, null, [2026])).toBeNull()
  })
})

describe('aplicarRangos', () => {
  it('uno, varios, ninguno', () => {
    const q1 = fq()
    aplicarRangos(q1, 'f', [{ desde: 'a', hasta: 'b' }])
    expect(q1.calls).toEqual([
      { method: 'gte', args: ['f', 'a'] },
      { method: 'lt', args: ['f', 'b'] },
    ])
    const q2 = fq()
    aplicarRangos(q2, 'f', [{ desde: 'a', hasta: 'b' }, { desde: 'c', hasta: 'd' }])
    expect(callsOf(q2, 'or')[0].args).toEqual(['and(f.gte.a,f.lt.b),and(f.gte.c,f.lt.d)'])
    const q3 = fq()
    aplicarRangos(q3, 'f', [])
    expect(q3.calls).toEqual([{ method: 'eq', args: ['id', -1] }])
    const q4 = fq()
    aplicarRangos(q4, 'f', null)
    expect(q4.calls).toHaveLength(0)
  })
})

describe('escaparOr', () => {
  it('quita separadores y escapa comodines', () => {
    expect(escaparOr('a,b(c)%_*\\')).toBe('abc\\%\\_\\*\\\\')
  })
})

describe('parsePaginacion', () => {
  const claves = ['fecha', 'importe']
  it('valores inválidos usan los valores por defecto', () => {
    expect(parsePaginacion({ pagina: 'x', filas: '7', orden: 'hack.up' }, claves)).toEqual({
      pagina: 1,
      filas: 10,
      orden: { clave: 'fecha', dir: 'desc' },
    })
  })
  it('lee valores válidos', () => {
    expect(parsePaginacion({ pagina: '3', filas: '25', orden: 'importe.asc' }, claves)).toEqual({
      pagina: 3,
      filas: 25,
      orden: { clave: 'importe', dir: 'asc' },
    })
  })
})

describe('paginaValida', () => {
  const p = (pagina: number) => ({ pagina, filas: 10, orden: { clave: 'fecha', dir: 'desc' as const } })
  it('ajusta páginas fuera de rango a la última', () => {
    expect(paginaValida(p(999), 1103)).toBe(111)
    expect(paginaValida(p(5), 0)).toBe(1)
    expect(paginaValida(p(3), 1103)).toBe(3)
  })
})
