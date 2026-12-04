import type {
  AnyCircuitElement,
  PcbComponent,
  SourceComponentBase,
  SourceSimpleCapacitor,
  SourceSimpleCrystal,
  SourceSimpleInductor,
  SourceSimpleResistor,
} from "circuit-json"
import Papa from "papaparse"
import type { PlacedBomComponent } from "./build-bom-group-lookup"
import { formatSiBomText } from "./format-si-bom-text"
import { isBareMountingHole } from "./is-bare-mounting-hole"
import { qualifyDuplicateBomDesignators } from "./qualify-duplicate-bom-designators"
import {
  type SupplierPartNumberColumn,
  resolveBomSupplierColumns,
} from "./resolve-bom-supplier-columns"
import { sanitizeCsvText } from "./sanitize-csv-text"
import { trimBomText } from "./trim-bom-text"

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
  const placedComponents: PlacedBomComponent[] = []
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
      trimBomText(part_info.part_number) ||
        trimBomText(part_info.comment) ||
        trimBomText(part_info.footprint) ||
        Object.values(part_info.supplier_part_number_columns ?? {}).some(
          (number) => trimBomText(number),
        ) ||
        part_info.manufacturer_mpn_pairs?.some(({ mpn }) => trimBomText(mpn)),
    )
    if (
      !hasResolvedPart &&
      isBareMountingHole(circuitJson, source_component, elm)
    )
      continue

    let formattedRating = ""

    if (source_component.ftype === "simple_resistor")
      formattedRating = formatSiBomText(
        (source_component as SourceSimpleResistor).resistance,
      )
    if (source_component.ftype === "simple_capacitor")
      formattedRating = formatSiBomText(
        (source_component as SourceSimpleCapacitor).capacitance,
      )
    if (source_component.ftype === "simple_inductor")
      formattedRating = formatSiBomText(
        (source_component as SourceSimpleInductor).inductance,
      )
    if (source_component.ftype === "simple_crystal")
      formattedRating = formatSiBomText(
        (source_component as SourceSimpleCrystal).frequency,
      )

    if (source_component.ftype === "simple_fuse") {
      const fuse = source_component as Extract<
        AnyCircuitElement,
        { ftype: "simple_fuse" }
      >
      formattedRating = `${fuse.current_rating_amps}A / ${fuse.voltage_rating_volts}V`
    }

    const comment =
      part_info.manufacturer_mpn_pairs
        ?.map(({ mpn }) => trimBomText(mpn))
        .find(Boolean) || trimBomText(source_component.manufacturer_part_number)

    const isDoNotPlace = Boolean(
      (elm as PcbComponent & { do_not_place?: boolean }).do_not_place,
    )

    const supplier_part_number_columns =
      resolveBomSupplierColumns({
        sourceSupplierPartNumbers: source_component.supplier_part_numbers,
        resolvedSupplierColumns: part_info.supplier_part_number_columns,
        isDoNotPlace,
      }) ?? undefined
    const jlcpcbPartNumber = trimBomText(
      supplier_part_number_columns?.["JLCPCB Part #"],
    )
    const footprint = trimBomText(
      part_info.footprint || cad_component?.footprinter_string || "",
    )
    const trimmedRating = trimBomText(formattedRating)

    placedComponents.push({
      pcbComponent: elm,
      sourceComponent: source_component,
    })
    bom.push({
      ...(includeSourceIds && {
        source_component_id: source_component.source_component_id,
      }),
      // TODO, use designator from source_component when it's introduced
      designator:
        trimBomText(source_component.name) || trimBomText(elm.pcb_component_id),
      comment: trimBomText(isDoNotPlace ? "DNP" : comment || trimmedRating),
      value: trimBomText(
        isDoNotPlace ? "DNP" : trimmedRating || jlcpcbPartNumber,
      ),
      footprint: trimBomText(footprint || jlcpcbPartNumber),
      supplier_part_number_columns,
    })
  }

  qualifyDuplicateBomDesignators({
    circuitJson,
    bomRows: bom,
    placedComponents,
  })

  return bom
}

export { convertCircuitJsonToAssemblyBom } from "./assembly-bom"
export type { AssemblyBomNode } from "./assembly-bom"

export const convertBomRowsToCsv = (bom_rows: BomRow[]): string => {
  const csv_data = bom_rows.map((row) => {
    const supplier_part_number_columns = row.supplier_part_number_columns
    const sanitized_supplier_part_number_columns = Object.fromEntries(
      Object.entries(supplier_part_number_columns || {}).map(
        ([columnKey, columnText]) => [
          sanitizeCsvText(trimBomText(columnKey)),
          sanitizeCsvText(trimBomText(columnText)),
        ],
      ),
    )

    const jlcpcbPartNumber = trimBomText(
      row.supplier_part_number_columns?.["JLCPCB Part #"],
    )

    return {
      Designator: sanitizeCsvText(trimBomText(row.designator)),
      Comment: sanitizeCsvText(trimBomText(row.comment)),
      Value: sanitizeCsvText(trimBomText(row.value) || jlcpcbPartNumber),
      Footprint:
        sanitizeCsvText(trimBomText(row.footprint) || jlcpcbPartNumber) || " ",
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
