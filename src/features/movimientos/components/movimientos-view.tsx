'use client'

import { useMemo } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Calendar, FileText, Landmark } from 'lucide-react'
import { FilterBar } from '@/components/filter-bar'
import { LabeledSelect } from '@/components/labeled-select'
import { MetricStrip } from '@/components/metric-strip'
import { SearchInput } from '@/components/search-input'
import { Card } from '@/components/ui/card'
import { TIPO_MOVIMIENTO } from '@/lib/constants'
import { formatMoney } from '@/lib/format'
import type { Paginacion } from '@/lib/listado'
import { MESES } from '@/lib/months'
import type { Views } from '@/lib/supabase/types'
import { useBusquedaUrl, useListadoUrl } from '@/lib/use-listado-url'
import type { FiltrosMovimientos } from '../listado'
import { ExportarMovimientos } from './exportar-movimientos'
import { MovimientosTable } from './movimientos-table'

const MES_OPTIONS = MESES.map((n, i) => ({ value: String(i + 1), label: n }))
const TIPO_OPTIONS = [
  { value: String(TIPO_MOVIMIENTO.INGRESO), label: 'Ingreso' },
  { value: String(TIPO_MOVIMIENTO.EGRESO), label: 'Egreso' },
]
const texto = (n: number | null) => (n === null ? null : String(n))

export function MovimientosView({
  rows,
  total,
  resumen,
  saldo,
  anios,
  filtros,
  paginacion,
}: {
  rows: Views<'movimientos_info'>[]
  total: number
  resumen: { ingresos: number; egresos: number; total: number }
  saldo: number | null
  anios: number[]
  filtros: FiltrosMovimientos
  paginacion: Paginacion
}) {
  const { actualizar, limpiar, cargando } = useListadoUrl()
  const [query, setQuery] = useBusquedaUrl(filtros.q, actualizar)
  const anioOptions = useMemo(() => anios.map((a) => ({ value: String(a), label: String(a) })), [anios])

  return (
    <div className="space-y-6">
      <MetricStrip
        featured={{ label: 'Saldo actual', value: formatMoney(saldo), icon: Landmark, tone: 'primary' }}
        items={[
          { label: 'Ingresos del conjunto', value: formatMoney(resumen.ingresos), icon: ArrowUp, tone: 'success' },
          { label: 'Egresos del conjunto', value: formatMoney(resumen.egresos), icon: ArrowDown, tone: 'danger' },
          { label: 'Total de movimientos', value: String(resumen.total), icon: FileText, tone: 'neutral' },
        ]}
      />
      <FilterBar
        actions={<ExportarMovimientos filtros={filtros} orden={paginacion.orden} total={total} />}
        onClear={() => {
          setQuery('')
          limpiar()
        }}
      >
        <SearchInput
          id="mov-q"
          value={query}
          onChange={setQuery}
          placeholder="Buscar por referencia o descripción..."
        />
        <LabeledSelect
          id="mov-anio"
          label="Año"
          icon={Calendar}
          allLabel="Todos"
          value={texto(filtros.anio)}
          onChange={(v) => actualizar({ anio: v })}
          options={anioOptions}
        />
        <LabeledSelect
          id="mov-mes"
          label="Mes"
          icon={Calendar}
          allLabel="Todos"
          value={texto(filtros.mes)}
          onChange={(v) => actualizar({ mes: v })}
          options={MES_OPTIONS}
        />
        <LabeledSelect
          id="mov-tipo"
          label="Tipo"
          icon={ArrowUpDown}
          allLabel="Todos"
          value={texto(filtros.tipo)}
          onChange={(v) => actualizar({ tipo: v })}
          options={TIPO_OPTIONS}
        />
      </FilterBar>
      <Card className="p-0">
        <MovimientosTable
          rows={rows}
          server={{
            pagina: paginacion.pagina,
            filas: paginacion.filas,
            total,
            orden: paginacion.orden,
            cargando,
            onPagina: (p) => actualizar({ pagina: p }, { mantenerPagina: true }),
            onFilas: (f) => actualizar({ filas: f }),
            onOrden: (o) => actualizar({ orden: `${o.clave}.${o.dir}` }),
          }}
        />
      </Card>
    </div>
  )
}
