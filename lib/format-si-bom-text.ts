// @ts-ignore
import { formatSI } from "format-si-prefix"

export const formatSiBomText = (
  measurement?: string | number | null,
): string => {
  if (measurement === null || measurement === undefined) return ""
  if (typeof measurement === "string") return measurement
  return formatSI(measurement)
}
