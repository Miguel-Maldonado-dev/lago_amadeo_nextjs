'use client'

import { useMemo } from 'react'
import { Calendar, CreditCard, DollarSign, FileText, Tag } from 'lucide-react'
import { FilterBar } from '@/components/filter-bar'
import { LabeledSelect } from '@/components/labeled-select'
import type { MetricCardProps } from '@/components/metric-card'
import { MetricGroup } from '@/components/metric-group'
import { SearchInput } from '@/components/search-input'
import { Card } from '@/components/ui/card'
import { formatMoney } from '@/lib/format'
import type { Paginacion } from '@/lib/listado'
import { MESES } from '@/lib/months'
import { useBusquedaUrl, useListadoUrl } from '@/lib/use-listado-url'
import type { FiltrosPagos } from '../listado'
import type { PagoListado } from '../queries'
import { PagosTable } from './pagos-table'

const MES_OPTIONS = MESES.map((n, i) => ({ value: String(i + 1), label: n }))
const texto = (n: number | null) => (n === null ? null : String(n))

export function PagosView({
  rows,
  total,
  resumen,
  anios,
  conceptos,
  filtros,
  paginacion,
}: {
  rows: PagoListado[]
  total: number
  resumen: { total: number; importe: number; extras: number }
  anios: number[]
  conceptos: { id: number; nombre: string }[]
  filtros: FiltrosPagos
  paginacion: Paginacion
}) {
  const { actualizar, limpiar, cargando } = useListadoUrl()
  const [query, setQuery] = useBusquedaUrl(filtros.q, actualizar)

  const anioOptions = useMemo(() => anios.map((a) => ({ value: String(a), label: String(a) })), [anios])
  const conceptoOptions = useMemo(
    () => conceptos.map((c) => ({ value: String(c.id), label: c.nombre })),
    [conceptos],
  )

  const helper = 'del conjunto filtrado'
  const items: MetricCardProps[] = [
    { label: 'Total de pagos', value: String(resumen.total), icon: CreditCard, tone: 'primary', helper },
    { label: 'Importe recaudado', value: formatMoney(resumen.importe), icon: DollarSign, tone: 'success', helper },
    { label: 'Pagos extra', value: String(resumen.extras), icon: FileText, tone: 'info', helper },
  ]

  return (
    <div className="space-y-6">
      <MetricGroup items={items} />
      <FilterBar
        onClear={() => {
          setQuery('')
          limpiar()
        }}
      >
        <SearchInput
          id="pagos-q"
          value={query}
          onChange={setQuery}
          placeholder="Buscar por referencia, concepto o domicilio..."
        />
        <LabeledSelect
          id="pagos-anio"
          label="Año"
          icon={Calendar}
          allLabel="Todos"
          value={texto(filtros.anio)}
          onChange={(v) => actualizar({ anio: v })}
          options={anioOptions}
        />
        <LabeledSelect
          id="pagos-mes"
          label="Mes"
          icon={Calendar}
          allLabel="Todos"
          value={texto(filtros.mes)}
          onChange={(v) => actualizar({ mes: v })}
          options={MES_OPTIONS}
        />
        <LabeledSelect
          id="pagos-concepto"
          label="Concepto"
          icon={Tag}
          allLabel="Todos los conceptos"
          value={texto(filtros.concepto)}
          onChange={(v) => actualizar({ concepto: v })}
          options={conceptoOptions}
        />
      </FilterBar>
      <Card className="p-0">
        <PagosTable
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
