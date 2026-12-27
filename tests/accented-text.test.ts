import { expect, test } from "bun:test"
import { sanitizeCsvText } from "../lib/sanitize-csv-text"

test("accented letters keep their base letter instead of being deleted", () => {
  expect(sanitizeCsvText("Würth Elektronik")).toBe("Wurth Elektronik")
  expect(sanitizeCsvText("Résistance Ångström")).toBe("Resistance Angstrom")
})

test("unit symbols are still replaced as before", () => {
  expect(sanitizeCsvText("4.7µF ±5% 10Ω 25°C")).toBe("4.7uF +/-5% 10ohm 25degC")
})
