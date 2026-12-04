import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { convertBomRowsToCsv, convertCircuitJsonToBomRows } from "../lib"

// BOM-relevant F1 records from gokul/macro-six-usbc v0.1.6 (MIT).
// https://tscircuit.com/gokul/macro-six-usbc
// Display aliases and routing/group-placement fields are omitted.
// Numeric ratings, part identity, and footprint dimensions are unchanged.
const macroSixFuse: AnyCircuitElement[] = [
  {
    type: "source_component",
    source_component_id: "source_component_6",
    name: "F1",
    ftype: "simple_fuse",
    manufacturer_part_number: "nSMD050",
    supplier_part_numbers: { jlcpcb: ["C69688"] },
    current_rating_amps: 0.5,
    voltage_rating_volts: 6,
    source_group_id: "source_group_0",
  },
  {
    type: "pcb_component",
    obstructs_within_bounds: true,
    pcb_component_id: "pcb_component_6",
    source_component_id: "source_component_6",
    center: { x: -20, y: 27 },
    width: 4.080103600000001,
    height: 1.7279874000000035,
    layer: "top",
    rotation: 0,
    do_not_place: false,
  },
]

test("exports F1 current and voltage ratings while preserving part identity", async () => {
  const fuse = macroSixFuse.find(
    (element) => element.type === "source_component",
  )
  expect(fuse).toMatchObject({
    current_rating_amps: 0.5,
    voltage_rating_volts: 6,
  })

  const rows = await convertCircuitJsonToBomRows({ circuitJson: macroSixFuse })
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({
    designator: "F1",
    comment: "nSMD050",
    value: "0.5A / 6V",
    supplier_part_number_columns: { "JLCPCB Part #": "C69688" },
  })
  expect(convertBomRowsToCsv(rows)).toMatchInlineSnapshot(`
    "\"Designator\",\"Comment\",\"Value\",\"Footprint\",\"JLCPCB Part #\"
    \"F1\",\"nSMD050\",\"0.5A / 6V\",\"C69688\",\"C69688\""
  `)
})

test("preserves fractional fuse ratings and resolved part identity", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: macroSixFuse.map((element) =>
      element.type === "source_component" && element.ftype === "simple_fuse"
        ? { ...element, current_rating_amps: 0.0625, voltage_rating_volts: 63 }
        : element,
    ),
    resolvePart: async () => ({
      manufacturer_mpn_pairs: [{ manufacturer: "Example", mpn: "FUSE-0625" }],
      supplier_part_number_columns: { "JLCPCB Part #": "C12345" },
    }),
  })

  expect(rows[0]).toMatchObject({
    value: "0.0625A / 63V",
    comment: "FUSE-0625",
    supplier_part_number_columns: { "JLCPCB Part #": "C12345" },
  })
  expect(convertBomRowsToCsv(rows)).toContain(
    '"F1","FUSE-0625","0.0625A / 63V"',
  )
})

test("exports only current rating when voltage_rating_volts is omitted", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: [
      {
        type: "source_component",
        source_component_id: "source_component_f2",
        name: "F2",
        ftype: "simple_fuse",
        current_rating_amps: 2,
      } as AnyCircuitElement,
      {
        type: "pcb_component",
        obstructs_within_bounds: true,
        pcb_component_id: "pcb_component_f2",
        source_component_id: "source_component_f2",
        center: { x: 0, y: 0 },
        width: 2,
        height: 1.25,
        layer: "top",
        rotation: 0,
        do_not_place: false,
      },
    ],
  })

  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({
    designator: "F2",
    comment: "2A",
    value: "2A",
  })
  expect(convertBomRowsToCsv(rows)).toContain('"F2","2A","2A"')
})

test("exports only voltage rating when current_rating_amps is omitted", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: [
      {
        type: "source_component",
        source_component_id: "source_component_f3",
        name: "F3",
        ftype: "simple_fuse",
        voltage_rating_volts: 24,
      } as AnyCircuitElement,
      {
        type: "pcb_component",
        obstructs_within_bounds: true,
        pcb_component_id: "pcb_component_f3",
        source_component_id: "source_component_f3",
        center: { x: 0, y: 0 },
        width: 2,
        height: 1.25,
        layer: "top",
        rotation: 0,
        do_not_place: false,
      },
    ],
  })

  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({
    designator: "F3",
    comment: "24V",
    value: "24V",
  })
  expect(convertBomRowsToCsv(rows)).toContain('"F3","24V","24V"')
})

test("falls back to supplier part number when fuse ratings are absent or non-finite", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: [
      {
        type: "source_component",
        source_component_id: "source_component_f4",
        name: "F4",
        ftype: "simple_fuse",
        supplier_part_numbers: { jlcpcb: ["C69688"] },
      } as AnyCircuitElement,
      {
        type: "pcb_component",
        obstructs_within_bounds: true,
        pcb_component_id: "pcb_component_f4",
        source_component_id: "source_component_f4",
        center: { x: 0, y: 0 },
        width: 2,
        height: 1.25,
        layer: "top",
        rotation: 0,
        do_not_place: false,
      },
      {
        type: "source_component",
        source_component_id: "source_component_f5",
        name: "F5",
        ftype: "simple_fuse",
        current_rating_amps: Number.NaN,
        voltage_rating_volts: Number.POSITIVE_INFINITY,
      } as AnyCircuitElement,
      {
        type: "pcb_component",
        obstructs_within_bounds: true,
        pcb_component_id: "pcb_component_f5",
        source_component_id: "source_component_f5",
        center: { x: 5, y: 0 },
        width: 2,
        height: 1.25,
        layer: "top",
        rotation: 0,
        do_not_place: false,
      },
    ],
  })

  expect(rows).toHaveLength(2)
  expect(rows[0]).toMatchObject({
    designator: "F4",
    comment: "",
    value: "C69688",
    supplier_part_number_columns: { "JLCPCB Part #": "C69688" },
  })
  expect(rows[1]).toMatchObject({
    designator: "F5",
    comment: "",
    value: "",
  })
})
