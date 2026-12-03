import type { SourceComponentBase } from "circuit-json"
import { trimText } from "./trim-text"

type SupplierPartNumberColumn = "JLCPCB Part #"
type SupplierColumns = Partial<Record<SupplierPartNumberColumn, string>>

export const resolveSupplierPartNumberColumns = (options: {
  sourceSupplierPartNumbers?: SourceComponentBase["supplier_part_numbers"]
  resolvedColumns?: SupplierColumns
  isDoNotPlace: boolean
}): {
  supplierPartNumberColumns?: SupplierColumns
  jlcpcbPartNumber: string
} => {
  if (options.isDoNotPlace) {
    return { jlcpcbPartNumber: "" }
  }

  const trimmedResolvedColumns = options.resolvedColumns
    ? (Object.fromEntries(
        Object.entries(options.resolvedColumns).map(
          ([columnKey, columnText]) => [
            trimText(columnKey),
            trimText(columnText),
          ],
        ),
      ) as SupplierColumns)
    : undefined

  const resolvedJlcpcb = trimText(trimmedResolvedColumns?.["JLCPCB Part #"])
  if (resolvedJlcpcb) {
    return {
      supplierPartNumberColumns: trimmedResolvedColumns,
      jlcpcbPartNumber: resolvedJlcpcb,
    }
  }

  if (!options.sourceSupplierPartNumbers) {
    return { jlcpcbPartNumber: "" }
  }

  const lcscPartNumber =
    options.sourceSupplierPartNumbers.lcsc
      ?.map((partNumber) => trimText(partNumber).replace(/\s+/g, ""))
      .find(Boolean) ?? ""
  const jlcpcbFallbackPartNumber =
    options.sourceSupplierPartNumbers.jlcpcb
      ?.map((partNumber) => trimText(partNumber).replace(/\s+/g, ""))
      .find(Boolean) ?? ""
  const sourcePartNumber = lcscPartNumber || jlcpcbFallbackPartNumber
  const sourceColumns: SupplierColumns = sourcePartNumber
    ? { "JLCPCB Part #": sourcePartNumber }
    : {}

  return {
    supplierPartNumberColumns: sourceColumns,
    jlcpcbPartNumber: sourcePartNumber,
  }
}
