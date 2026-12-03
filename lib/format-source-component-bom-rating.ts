import type {
  SourceComponentBase,
  SourceSimpleCapacitor,
  SourceSimpleCrystal,
  SourceSimpleFuse,
  SourceSimpleInductor,
  SourceSimplePotentiometer,
  SourceSimpleResistor,
} from "circuit-json"
// @ts-ignore
import { formatSI } from "format-si-prefix"

const OHM_UNIT_SUFFIX_PATTERN = /\s*(?:[ΩΩ]|ohms?)$/i

export const formatSourceComponentBomRating = (
  sourceComponent: SourceComponentBase,
): string => {
  if (sourceComponent.ftype === "simple_fuse") {
    const fuse = sourceComponent as SourceSimpleFuse
    return `${fuse.current_rating_amps}A / ${fuse.voltage_rating_volts}V`
  }

  const isOhmicComponent =
    sourceComponent.ftype === "simple_resistor" ||
    sourceComponent.ftype === "simple_potentiometer"

  let rawMeasurement: string | number | null = null
  let fallbackDisplayText = ""

  if (sourceComponent.ftype === "simple_resistor") {
    const resistor = sourceComponent as Omit<
      SourceSimpleResistor,
      "resistance"
    > & { resistance?: string | number | null }
    rawMeasurement = resistor.resistance ?? null
    fallbackDisplayText = resistor.display_resistance ?? ""
  } else if (sourceComponent.ftype === "simple_potentiometer") {
    const potentiometer = sourceComponent as Omit<
      SourceSimplePotentiometer,
      "max_resistance"
    > & { max_resistance?: string | number | null }
    rawMeasurement = potentiometer.max_resistance ?? null
    fallbackDisplayText = potentiometer.display_max_resistance ?? ""
  } else if (sourceComponent.ftype === "simple_capacitor") {
    rawMeasurement =
      (
        sourceComponent as Omit<SourceSimpleCapacitor, "capacitance"> & {
          capacitance?: string | number | null
        }
      ).capacitance ?? null
  } else if (sourceComponent.ftype === "simple_inductor") {
    rawMeasurement =
      (
        sourceComponent as Omit<SourceSimpleInductor, "inductance"> & {
          inductance?: string | number | null
        }
      ).inductance ?? null
  } else if (sourceComponent.ftype === "simple_crystal") {
    rawMeasurement =
      (
        sourceComponent as Omit<SourceSimpleCrystal, "frequency"> & {
          frequency?: string | number | null
        }
      ).frequency ?? null
  }

  if (typeof rawMeasurement === "number" && Number.isFinite(rawMeasurement)) {
    return formatSI(rawMeasurement)
  }

  if (typeof rawMeasurement === "string" && rawMeasurement.trim()) {
    const trimmedMeasurement = rawMeasurement.trim()
    return isOhmicComponent
      ? trimmedMeasurement.replace(OHM_UNIT_SUFFIX_PATTERN, "").trim()
      : trimmedMeasurement
  }

  if (fallbackDisplayText.trim()) {
    return fallbackDisplayText
      .trim()
      .replace(OHM_UNIT_SUFFIX_PATTERN, "")
      .trim()
  }

  return ""
}
