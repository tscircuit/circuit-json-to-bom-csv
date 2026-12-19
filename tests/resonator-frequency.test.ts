import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import {
  convertBomRowsToCsv,
  convertCircuitJsonToAssemblyBom,
  convertCircuitJsonToBomRows,
} from "../lib"

const makeResonatorCircuit = (
  sourceOverrides: Record<string, unknown> = {},
): AnyCircuitElement[] => [
  {
    type: "pcb_component",
    obstructs_within_bounds: true,
    pcb_component_id: "pc_1",
    source_component_id: "sc_1",
    width: 3.2,
    height: 1.3,
    rotation: 0,
    center: { x: 0, y: 0 },
    layer: "top",
  },
  {
    type: "source_component",
    source_component_id: "sc_1",
    name: "Y1",
    ftype: "simple_resonator",
    frequency: 16_000_000,
    load_capacitance: 18e-12,
    ...sourceOverrides,
  } as AnyCircuitElement,
]

test("exports resonator frequency into BOM rows, CSV, and assembly BOM", async () => {
  const circuitJson = makeResonatorCircuit()
  const rows = await convertCircuitJsonToBomRows({ circuitJson })

  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({
    designator: "Y1",
    value: "16M",
    comment: "16M",
  })
  expect(convertBomRowsToCsv(rows)).toContain('"Y1","16M","16M"')

  const assemblyBom = await convertCircuitJsonToAssemblyBom({ circuitJson })
  expect(assemblyBom).toHaveLength(1)
  expect(assemblyBom[0].row).toMatchObject({
    designator: "Y1",
    value: "16M",
    comment: "16M",
  })
})

test("keeps resonator frequency in Value when a supplier part number exists", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: makeResonatorCircuit({
      frequency: 455_000,
      supplier_part_numbers: { jlcpcb: ["C341520"] },
    }),
  })

  expect(rows[0]).toMatchObject({
    designator: "Y1",
    value: "455k",
    comment: "455k",
    supplier_part_number_columns: { "JLCPCB Part #": "C341520" },
  })
  expect(convertBomRowsToCsv(rows)).toContain(
    '"Y1","455k","455k","C341520","C341520"',
  )
})

test("preserves source and resolved resonator MPN and supplier number", async () => {
  const sourceMpnRows = await convertCircuitJsonToBomRows({
    circuitJson: makeResonatorCircuit({
      manufacturer_part_number: "CSTNE16M0V530000R0",
    }),
  })
  expect(sourceMpnRows[0]).toMatchObject({
    value: "16M",
    comment: "CSTNE16M0V530000R0",
  })

  const resolvedRows = await convertCircuitJsonToBomRows({
    circuitJson: makeResonatorCircuit(),
    resolvePart: async () => ({
      manufacturer_mpn_pairs: [
        { manufacturer: "Murata", mpn: "CSTNE16M0V530000R0" },
      ],
      supplier_part_number_columns: { "JLCPCB Part #": "C341520" },
    }),
  })
  expect(resolvedRows[0]).toMatchObject({
    value: "16M",
    comment: "CSTNE16M0V530000R0",
    supplier_part_number_columns: { "JLCPCB Part #": "C341520" },
  })
  expect(convertBomRowsToCsv(resolvedRows)).toContain(
    '"Y1","CSTNE16M0V530000R0","16M","C341520","C341520"',
  )
})
