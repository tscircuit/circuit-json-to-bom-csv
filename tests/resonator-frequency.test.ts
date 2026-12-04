import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { convertBomRowsToCsv, convertCircuitJsonToBomRows } from "../lib"

const resonatorCircuit: AnyCircuitElement[] = [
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
  },
]

test("exports resonator frequency into BOM rows and CSV", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: resonatorCircuit,
  })

  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({
    designator: "Y1",
    value: "16M",
    comment: "16M",
  })
  expect(convertBomRowsToCsv(rows)).toContain('"Y1","16M","16M"')
})

test("preserves resolved resonator MPN and supplier number", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: resonatorCircuit,
    resolvePart: async () => ({
      manufacturer_mpn_pairs: [{ manufacturer: "Murata", mpn: "CSTCE16M0V53" }],
      supplier_part_number_columns: { "JLCPCB Part #": "C341520" },
    }),
  })

  expect(rows[0]).toMatchObject({
    value: "16M",
    comment: "CSTCE16M0V53",
    supplier_part_number_columns: { "JLCPCB Part #": "C341520" },
  })
  expect(convertBomRowsToCsv(rows)).toContain(
    '"Y1","CSTCE16M0V53","16M","C341520","C341520"',
  )
})
