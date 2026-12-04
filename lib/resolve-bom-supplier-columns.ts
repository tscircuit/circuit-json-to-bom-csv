import type { SupplierName } from "circuit-json"
import { trimBomText } from "./trim-bom-text"

export type SupplierPartNumberColumn = "JLCPCB Part #"

export const resolveBomSupplierColumns = ({
  sourceSupplierPartNumbers,
  resolvedSupplierColumns,
  isDoNotPlace,
}: {
  sourceSupplierPartNumbers?: Partial<Record<SupplierName, string[]>>
  resolvedSupplierColumns?: Partial<Record<SupplierPartNumberColumn, string>>
  isDoNotPlace: boolean
}): Partial<Record<SupplierPartNumberColumn, string>> | null => {
  if (isDoNotPlace) return null

  if (resolvedSupplierColumns) {
    const trimmedResolvedColumns: Partial<
      Record<SupplierPartNumberColumn, string>
    > = Object.fromEntries(
      Object.entries(resolvedSupplierColumns).map(([columnKey, columnText]) => [
        trimBomText(columnKey),
        trimBomText(columnText),
      ]),
    )
    if (trimBomText(trimmedResolvedColumns["JLCPCB Part #"])) {
      return trimmedResolvedColumns
    }
  }

  if (!sourceSupplierPartNumbers) return null

  const lcscCandidate =
    sourceSupplierPartNumbers.lcsc
      ?.map((partNumber) => trimBomText(partNumber).replace(/\s+/g, ""))
      .find(Boolean) ?? ""
  const jlcpcbCandidate =
    sourceSupplierPartNumbers.jlcpcb
      ?.map((partNumber) => trimBomText(partNumber).replace(/\s+/g, ""))
      .find(Boolean) ?? ""
  const selectedPartNumber = lcscCandidate || jlcpcbCandidate

  return selectedPartNumber ? { "JLCPCB Part #": selectedPartNumber } : {}
}
