import { expect, test } from "bun:test"
import type { AnyCircuitElement, SourceSimpleTransistor } from "circuit-json"
import {
  convertBomRowsToCsv,
  convertCircuitJsonToAssemblyBom,
  convertCircuitJsonToBomRows,
} from "../lib"

// Reduced from the two opposite-polarity SOT-23 parts in tscircuit's circuit099.
// https://github.com/tscircuit/dataset-srj23-partially-routed-subcircuits/blob/0e88a072dee6e1c5cff7a9b4ddf53817de2c6be6/circuits/circuit099.circuit.tsx#L34-L43
const transistor = (
  name: string,
  transistor_type: SourceSimpleTransistor["transistor_type"],
  x: number,
  y: number,
  rotation: number,
): AnyCircuitElement[] => [
  {
    type: "source_component",
    ftype: "simple_transistor",
    source_component_id: name,
    name,
    transistor_type,
  },
  {
    type: "pcb_component",
    pcb_component_id: `pcb-${name}`,
    source_component_id: name,
    center: { x, y },
    layer: "top",
    rotation,
    width: 3,
    height: 2.5,
    obstructs_within_bounds: true,
  },
  {
    type: "cad_component",
    cad_component_id: `cad-${name}`,
    pcb_component_id: `pcb-${name}`,
    source_component_id: name,
    position: { x, y, z: 0 },
    anchor_alignment: "center",
    model_object_fit: "contain_within_bounds",
    footprinter_string: "SOT-23",
  },
]

const circuitJson = [
  ...transistor("transistor-1", "npn", -12, -10, 45),
  ...transistor("transistor-2", "pnp", 6, -6, 0),
]

test("distinguishes NPN and PNP parts sharing a footprint in the manufacturing BOM", async () => {
  const rows = await convertCircuitJsonToBomRows({ circuitJson })

  expect(convertBomRowsToCsv(rows)).toBe(
    [
      '"Designator","Comment","Value","Footprint"',
      '"transistor-1","NPN","NPN","SOT-23"',
      '"transistor-2","PNP","PNP","SOT-23"',
    ].join("\r\n"),
  )
})

test("preserves transistor polarity in assembly BOM rows", async () => {
  const nodes = await convertCircuitJsonToAssemblyBom({ circuitJson })

  expect(nodes.map((node) => node.row?.value)).toEqual(["NPN", "PNP"])
})

test("keeps the resolved MPN and supplier number separate from transistor polarity", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: transistor("Q1", "npn", 0, 0, 0),
    resolvePart: async () => ({
      manufacturer_mpn_pairs: [{ manufacturer: "Example", mpn: "MMBT3904" }],
      supplier_part_number_columns: { "JLCPCB Part #": "C12345" },
    }),
  })

  expect(rows[0]).toMatchObject({
    comment: "MMBT3904",
    value: "NPN",
    supplier_part_number_columns: { "JLCPCB Part #": "C12345" },
  })
})
