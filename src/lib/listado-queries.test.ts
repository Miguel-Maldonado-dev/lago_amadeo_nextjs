import { describe, expect, it } from 'vitest'
import { callsOf, fakeQuery, fakeSupabase } from '@/test/fake-query'
import { aniosConRegistros, leerEnBloques } from './listado-queries'

describe('leerEnBloques', () => {
  it('lee bloques hasta uno incompleto', async () => {
    const rangos: [number, number][] = []
    const tam = [1000, 1000, 500]
    const rows = await leerEnBloques((desde, hasta) => {
      rangos.push([desde, hasta])
      const n = tam[rangos.length - 1] ?? 0
      return Promise.resolve({ data: Array.from({ length: n }, () => ({})), error: null })
    })
    expect(rows).toHaveLength(2500)
    expect(rangos).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ])
  })

  it('con exactamente 1000 filas hace una lectura más y termina', async () => {
    let llamadas = 0
    const rows = await leerEnBloques(() => {
      llamadas++
      return Promise.resolve({ data: llamadas === 1 ? Array.from({ length: 1000 }, () => ({})) : [], error: null })
    })
    expect(rows).toHaveLength(1000)
    expect(llamadas).toBe(2)
  })

  it('propaga errores', async () => {
    await expect(leerEnBloques(() => Promise.resolve({ data: null, error: { message: 'boom' } }))).rejects.toThrow('boom')
  })
})

describe('aniosConRegistros', () => {
  it('rango de años de mayor a menor', async () => {
    const antigua = fakeQuery({ data: [{ fecha_pago: '2024-05-01' }] })
    const reciente = fakeQuery({ data: [{ fecha_pago: '2026-11-30' }] })
    const sb = fakeSupabase({ pagos_info: [antigua, reciente] })
    expect(await aniosConRegistros(sb as never, 'pagos_info', 'fecha_pago')).toEqual([2026, 2025, 2024])
    expect(callsOf(antigua, 'order')[0].args).toEqual(['fecha_pago', { ascending: true }])
    expect(callsOf(reciente, 'order')[0].args).toEqual(['fecha_pago', { ascending: false }])
  })
  it('sin registros devuelve []', async () => {
    const sb = fakeSupabase({ pagos_info: fakeQuery({ data: [] }) })
    expect(await aniosConRegistros(sb as never, 'pagos_info', 'fecha_pago')).toEqual([])
  })
})
