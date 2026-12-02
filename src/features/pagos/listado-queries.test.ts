import { describe, expect, it } from 'vitest'
import { callsOf, fakeQuery, fakeSupabase } from '@/test/fake-query'
import { COLUMNAS_PAGOS, listPagosPagina, resumenPagos } from './queries'

const sin = { q: '', anio: null, mes: null, concepto: null }
const pag = { pagina: 3, filas: 10, orden: { clave: 'fecha', dir: 'desc' as const } }

describe('listPagosPagina', () => {
  it('pide la página con conteo, sin file_data y con desempate por id', async () => {
    const q = fakeQuery({ data: [{ id: 1 }], count: 1103 })
    const r = await listPagosPagina(fakeSupabase({ pagos_info: q }) as never, sin, pag, [])
    expect(COLUMNAS_PAGOS).not.toContain('file_data')
    expect(callsOf(q, 'select')[0].args).toEqual([COLUMNAS_PAGOS, { count: 'exact' }])
    expect(callsOf(q, 'order').map((c) => c.args)).toEqual([
      ['fecha_pago', { ascending: false }],
      ['id', { ascending: false }],
    ])
    expect(callsOf(q, 'range')[0].args).toEqual([20, 29])
    expect(r).toEqual({ rows: [{ id: 1 }], total: 1103 })
  })

  it('lanza el error de lectura', async () => {
    const q = fakeQuery({ error: { message: 'x' } })
    await expect(listPagosPagina(fakeSupabase({ pagos_info: q }) as never, sin, pag, [])).rejects.toThrow(
      'No se pudieron leer los pagos: x',
    )
  })
})

describe('resumenPagos', () => {
  it('suma en centavos sobre todos los bloques', async () => {
    const bloque = (n: number) =>
      fakeQuery({ data: Array.from({ length: n }, (_, i) => ({ importe: 0.1, tipo_pago_id: i % 2 ? 2 : 1 })) })
    const b1 = bloque(1000)
    const sb = fakeSupabase({ pagos_info: [b1, bloque(1000), bloque(500)] })
    expect(await resumenPagos(sb as never, sin, [])).toEqual({ total: 2500, importe: 250, extras: 1250 })
    expect(callsOf(b1, 'select')[0].args).toEqual(['importe, tipo_pago_id'])
  })

  it('importe nulo cuenta como 0', async () => {
    const sb = fakeSupabase({ pagos_info: fakeQuery({ data: [{ importe: null, tipo_pago_id: 1 }, { importe: 5, tipo_pago_id: 1 }] }) })
    expect(await resumenPagos(sb as never, sin, [])).toEqual({ total: 2, importe: 5, extras: 0 })
  })
})
