import type {
  AnyCircuitElement,
  PcbComponent,
  SourceComponentBase,
} from "circuit-json"
import Papa from "papaparse"
import { formatSourceComponentBomRating } from "./format-source-component-bom-rating"
import { isBareMountingHole } from "./is-bare-mounting-hole"
import { resolveSupplierPartNumberColumns } from "./resolve-supplier-part-number-columns"
import { sanitizeCsvText } from "./sanitize-csv-text"
import { trimText } from "./trim-text"

type SupplierPartNumberColumn = "JLCPCB Part #"

export interface BomRow {
  /** Present only when includeSourceIds is requested. Never serialized to CSV. */
  source_component_id?: string
  designator: string
  comment: string
  value: string
  footprint: string
  supplier_part_number_columns?: Partial<
    Record<SupplierPartNumberColumn, string>
  >
  manufacturer_mpn_pairs?: Array<{
    manufacturer: string
    mpn: string
  }>
  extra_columns?: Record<string, string>
}

interface ResolvedPart {
  part_number?: string
  footprint?: string
  comment?: string
  supplier_part_number_columns?: Record<SupplierPartNumberColumn, string>
  manufacturer_mpn_pairs?: Array<{
    manufacturer: string
    mpn: string
  }>
  extra_columns?: Record<string, string>
}

// HEADERS FROM DIFFERENT bom.csv FILES
// Comment Designator Footprint "JLCPCB Part #(optional)"
// Designator Value Footprint Populate MPN Manufacturer MPN Manufacturer MPN Manufacturer MPN Manufacturer MPN Manufacturer

export const convertCircuitJsonToBomRows = async ({
  circuitJson,
  resolvePart,
  includeSourceIds = false,
}: {
  circuitJson: AnyCircuitElement[]
  includeSourceIds?: boolean
  resolvePart?: (part_info: {
    source_component: SourceComponentBase
    pcb_component: PcbComponent
  }) => Promise<ResolvedPart | null>
}): Promise<BomRow[]> => {
  const bom: BomRow[] = []
  for (const elm of circuitJson) {
    if (elm.type !== "pcb_component") continue
    if (elm.do_not_place) continue

    const source_component = circuitJson.find(
      (e) =>
        e.type === "source_component" &&
        e.source_component_id === elm.source_component_id,
    ) as any as SourceComponentBase
    const cad_component = circuitJson.find(
      (e) =>
        e.type === "cad_component" &&
        e.pcb_component_id === elm.pcb_component_id,
    ) as any

    if (!source_component) continue
    if (source_component.ftype === "simple_test_point") continue

    const part_info: Partial<ResolvedPart> =
      (await resolvePart?.({ pcb_component: elm, source_component })) ?? {}

    const hasResolvedPart = Boolean(
      trimText(part_info.part_number) ||
        trimText(part_info.comment) ||
        trimText(part_info.footprint) ||
        Object.values(part_info.supplier_part_number_columns ?? {}).some(
          (number) => trimText(number),
        ) ||
        part_info.manufacturer_mpn_pairs?.some(({ mpn }) => trimText(mpn)),
    )
    if (
      !hasResolvedPart &&
      isBareMountingHole(circuitJson, source_component, elm)
    )
      continue

    const componentBomRating = trimText(
      formatSourceComponentBomRating(source_component),
    )

    const comment =
      part_info.manufacturer_mpn_pairs
        ?.map(({ mpn }) => trimText(mpn))
        .find(Boolean) || trimText(source_component.manufacturer_part_number)

    const isDoNotPlace = Boolean(
      (elm as PcbComponent & { do_not_place?: boolean }).do_not_place,
    )

    const {
      supplierPartNumberColumns: supplier_part_number_columns,
      jlcpcbPartNumber,
    } = resolveSupplierPartNumberColumns({
      sourceSupplierPartNumbers: source_component.supplier_part_numbers,
      resolvedColumns: part_info.supplier_part_number_columns,
      isDoNotPlace,
    })
    const footprint = trimText(
      part_info.footprint || cad_component?.footprinter_string || "",
    )

    bom.push({
      ...(includeSourceIds && {
        source_component_id: source_component.source_component_id,
      }),
      // TODO, use designator from source_component when it's introduced
      designator: trimText(source_component.name ?? elm.pcb_component_id),
      comment: trimText(isDoNotPlace ? "DNP" : comment || componentBomRating),
      value: trimText(
        isDoNotPlace ? "DNP" : componentBomRating || jlcpcbPartNumber,
      ),
      footprint: trimText(footprint || jlcpcbPartNumber),
      supplier_part_number_columns,
    })
  }

  return bom
}

export { convertCircuitJsonToAssemblyBom } from "./assembly-bom"
export type { AssemblyBomNode } from "./assembly-bom"

export const convertBomRowsToCsv = (bom_rows: BomRow[]): string => {
  const csv_data = bom_rows.map((row) => {
    const supplier_part_number_columns = row.supplier_part_number_columns
    const sanitized_supplier_part_number_columns = Object.fromEntries(
      Object.entries(supplier_part_number_columns || {}).map(([key, value]) => [
        sanitizeCsvText(trimText(key)),
        sanitizeCsvText(trimText(value)),
      ]),
    )

    const jlcpcbPartNumber = trimText(
      row.supplier_part_number_columns?.["JLCPCB Part #"],
    )

    return {
      Designator: sanitizeCsvText(trimText(row.designator)),
      Comment: sanitizeCsvText(trimText(row.comment)),
      Value: sanitizeCsvText(trimText(row.value) || jlcpcbPartNumber),
      Footprint:
        sanitizeCsvText(trimText(row.footprint) || jlcpcbPartNumber) || " ",
      ...sanitized_supplier_part_number_columns,
    }
  })

  const columnHeaders: string[] = [
    "Designator",
    "Comment",
    "Value",
    "Footprint",
  ]
  for (const row of csv_data) {
    for (const key in row) {
      if (!columnHeaders.includes(key)) {
        columnHeaders.push(key)
      }
    }
  }

  return Papa.unparse(csv_data, {
    columns: columnHeaders,
    newline: "\r\n",
    quotes: true,
  })
}
