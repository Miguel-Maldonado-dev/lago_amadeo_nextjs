import { describe, expect, it } from 'vitest'
import { callsOf, fakeQuery, fakeSupabase } from '@/test/fake-query'
import {
  listMovimientosFiltrados,
  listMovimientosPagina,
  listUltimosMovimientos,
  resumenMovimientos,
} from './queries'

const sin = { q: '', anio: null, mes: null, tipo: null }

describe('consultas de movimientos', () => {
  it('página ordenada por importe asc con desempate', async () => {
    const q = fakeQuery({ data: [], count: 1139 })
    const r = await listMovimientosPagina(
      fakeSupabase({ movimientos_info: q }) as never,
      sin,
      { pagina: 1, filas: 25, orden: { clave: 'importe', dir: 'asc' } },
      [],
    )
    expect(callsOf(q, 'select')[0].args).toEqual(['*', { count: 'exact' }])
    expect(callsOf(q, 'order').map((c) => c.args)).toEqual([
      ['importe', { ascending: true }],
      ['id', { ascending: false }],
    ])
    expect(callsOf(q, 'range')[0].args).toEqual([0, 24])
    expect(r.total).toBe(1139)
  })

  it('resumen separa ingresos y egresos', async () => {
    const sb = fakeSupabase({
      movimientos_info: fakeQuery({
        data: [
          { importe: 100.1, tipo_id: 1 },
          { importe: 0.2, tipo_id: 1 },
          { importe: 50, tipo_id: 2 },
          { importe: null, tipo_id: 2 },
        ],
      }),
    })
    expect(await resumenMovimientos(sb as never, sin, [])).toEqual({ ingresos: 100.3, egresos: 50, total: 4 })
  })

  it('filtrados devuelve "excede" al pasar el límite', async () => {
    const lleno = () => fakeQuery({ data: Array.from({ length: 1000 }, () => ({})) })
    const sb = fakeSupabase({ movimientos_info: [lleno(), lleno(), lleno()] })
    expect(
      await listMovimientosFiltrados(sb as never, sin, { clave: 'fecha', dir: 'desc' }, [], 2000),
    ).toBe('excede')
  })

  it('últimos movimientos pide solo n', async () => {
    const q = fakeQuery({ data: [] })
    await listUltimosMovimientos(fakeSupabase({ movimientos_info: q }) as never, 5)
    expect(callsOf(q, 'limit')[0].args).toEqual([5])
  })
})
