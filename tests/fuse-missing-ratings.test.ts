import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { convertBomRowsToCsv, convertCircuitJsonToBomRows } from "../lib"

const createFuseCircuit = (
  ratings: { current_rating_amps?: number; voltage_rating_volts?: number },
  overrides: Record<string, unknown> = {},
): AnyCircuitElement[] => [
  {
    type: "source_component",
    source_component_id: "source_fuse_1",
    name: "F1",
    ftype: "simple_fuse",
    manufacturer_part_number: "FUSE-PART",
    supplier_part_numbers: { jlcpcb: ["C69688"] },
    ...ratings,
    ...overrides,
  } as AnyCircuitElement,
  {
    type: "pcb_component",
    obstructs_within_bounds: true,
    pcb_component_id: "pcb_fuse_1",
    source_component_id: "source_fuse_1",
    center: { x: 0, y: 0 },
    width: 3.2,
    height: 1.6,
    layer: "top",
    rotation: 0,
    do_not_place: false,
  },
]

test("omits missing voltage rating instead of emitting undefinedV", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: createFuseCircuit({ current_rating_amps: 2 }),
  })

  expect(rows[0]?.value).toBe("2A")
  expect(convertBomRowsToCsv(rows)).toContain('"F1","FUSE-PART","2A"')
})

test("omits missing current rating instead of emitting undefinedA", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: createFuseCircuit({ voltage_rating_volts: 250 }),
  })

  expect(rows[0]?.value).toBe("250V")
  expect(convertBomRowsToCsv(rows)).toContain('"F1","FUSE-PART","250V"')
})

test("falls back to JLCPCB part number when both fuse ratings are missing", async () => {
  const rows = await convertCircuitJsonToBomRows({
    circuitJson: createFuseCircuit({}, { manufacturer_part_number: undefined }),
  })

  expect(rows[0]?.value).toBe("C69688")
  expect(rows[0]?.comment).toBe("")
  expect(convertBomRowsToCsv(rows)).toContain(
    '"F1","","C69688","C69688","C69688"',
  )
})

test("preserves explicit zero fuse ratings and ignores non-finite values", async () => {
  const zeroRows = await convertCircuitJsonToBomRows({
    circuitJson: createFuseCircuit({
      current_rating_amps: 0,
      voltage_rating_volts: 0,
    }),
  })
  expect(zeroRows[0]?.value).toBe("0A / 0V")

  const nanRows = await convertCircuitJsonToBomRows({
    circuitJson: createFuseCircuit({
      current_rating_amps: Number.NaN,
      voltage_rating_volts: 24,
    }),
  })
  expect(nanRows[0]?.value).toBe("24V")
})
