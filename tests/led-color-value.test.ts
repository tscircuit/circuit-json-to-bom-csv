import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { convertBomRowsToCsv, convertCircuitJsonToBomRows } from "../lib/index"

const led = (
  id: string,
  name: string,
  props: Record<string, unknown>,
): AnyCircuitElement[] =>
  [
    {
      type: "source_component",
      source_component_id: `source_${id}`,
      name,
      ftype: "simple_led",
      ...props,
    },
    {
      type: "pcb_component",
      pcb_component_id: `pcb_${id}`,
      source_component_id: `source_${id}`,
    },
  ] as AnyCircuitElement[]

test("LEDs that differ only by colour stay distinguishable in the BOM", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: [
      ...led("1", "D1", { color: "red" }),
      ...led("2", "D2", { color: "green" }),
    ],
  })

  expect(rows.map((row) => [row.designator, row.value, row.comment])).toEqual([
    ["D1", "red", "red"],
    ["D2", "green", "green"],
  ])
  expect(convertBomRowsToCsv(rows)).toContain('"D1","red","red"')
})

test("LED value falls back to wavelength, and a part number stays the comment", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: [
      ...led("1", "D1", { wavelength: "940nm" }),
      ...led("2", "D2", {
        color: "blue",
        manufacturer_part_number: "XL-1608UBC-04",
      }),
      ...led("3", "D3", {}),
    ],
  })

  expect(rows.map((row) => [row.value, row.comment])).toEqual([
    ["940nm", "940nm"],
    ["blue", "XL-1608UBC-04"],
    ["", ""],
  ])
})
