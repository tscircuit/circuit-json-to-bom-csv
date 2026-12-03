import { describe, expect, test } from "bun:test"
import type { AnyCircuitElement, SourceComponentBase } from "circuit-json"
import {
  convertBomRowsToCsv,
  convertCircuitJsonToAssemblyBom,
  convertCircuitJsonToBomRows,
} from "../lib"
import { formatSourceComponentBomRating } from "../lib/format-source-component-bom-rating"

interface PotentiometerFixtureOptions {
  designator?: string
  maxResistance?: number
  displayMaxResistance?: string
  manufacturerPartNumber?: string
  supplierPartNumbers?: SourceComponentBase["supplier_part_numbers"]
  footprint?: string
}

const createPotentiometerCircuit = (
  options: PotentiometerFixtureOptions = {},
): AnyCircuitElement[] => {
  const elements: AnyCircuitElement[] = [
    {
      type: "source_component",
      source_component_id: "pot_source_1",
      ftype: "simple_potentiometer",
      name: options.designator ?? "RV1",
      max_resistance: options.maxResistance ?? 10_000,
      ...(options.displayMaxResistance !== undefined && {
        display_max_resistance: options.displayMaxResistance,
      }),
      ...(options.manufacturerPartNumber !== undefined && {
        manufacturer_part_number: options.manufacturerPartNumber,
      }),
      ...(options.supplierPartNumbers !== undefined && {
        supplier_part_numbers: options.supplierPartNumbers,
      }),
      are_pins_interchangeable: true,
    },
    {
      type: "pcb_component",
      pcb_component_id: "pot_pcb_1",
      source_component_id: "pot_source_1",
      center: { x: 0, y: 0 },
      width: 6.5,
      height: 2.5,
      layer: "top",
      rotation: 0,
      do_not_place: false,
      obstructs_within_bounds: true,
    },
  ]

  if (options.footprint !== undefined) {
    elements.push({
      type: "cad_component",
      cad_component_id: "pot_cad_1",
      pcb_component_id: "pot_pcb_1",
      source_component_id: "pot_source_1",
      position: { x: 0, y: 0, z: 0 },
      anchor_alignment: "center",
      model_object_fit: "contain_within_bounds",
      footprinter_string: options.footprint,
    })
  }

  return elements
}

describe("potentiometer BOM resistance export", () => {
  test("exports standalone potentiometer resistance into BOM rows and CSV", async () => {
    const rows = await convertCircuitJsonToBomRows({
      circuitJson: createPotentiometerCircuit({
        maxResistance: 10_000,
        displayMaxResistance: "10kΩ",
      }),
    })

    expect(rows).toEqual([
      {
        designator: "RV1",
        comment: "10k",
        value: "10k",
        footprint: "",
      },
    ])
    expect(convertBomRowsToCsv(rows)).toBe(
      '"Designator","Comment","Value","Footprint"\r\n"RV1","10k","10k"," "',
    )
  })

  test("formats zero, fractional, kilo, and mega ohm numeric max_resistance", async () => {
    const scaleCases: Array<{ ohms: number; expected: string }> = [
      { ohms: 0, expected: "0" },
      { ohms: 0.5, expected: "500m" },
      { ohms: 4.7, expected: "4.7" },
      { ohms: 4_700, expected: "4.7k" },
      { ohms: 1_000_000, expected: "1M" },
    ]

    for (const scaleCase of scaleCases) {
      const rows = await convertCircuitJsonToBomRows({
        circuitJson: createPotentiometerCircuit({
          maxResistance: scaleCase.ohms,
          supplierPartNumbers: { jlcpcb: ["C118885"] },
        }),
      })

      expect(rows[0]).toMatchObject({
        designator: "RV1",
        comment: scaleCase.expected,
        value: scaleCase.expected,
        supplier_part_number_columns: { "JLCPCB Part #": "C118885" },
      })
    }
  })

  test("falls back to display_max_resistance and strips ohm suffixes when numeric max_resistance is absent", async () => {
    const rows = await convertCircuitJsonToBomRows({
      circuitJson: createPotentiometerCircuit({
        maxResistance: Number.NaN,
        displayMaxResistance: "25kΩ",
      }),
    })

    expect(rows[0]).toMatchObject({
      designator: "RV1",
      comment: "25k",
      value: "25k",
    })
    expect(convertBomRowsToCsv(rows)).toContain('"RV1","25k","25k"')

    const displayOnlyPotentiometer: SourceComponentBase & {
      display_max_resistance: string
    } = {
      type: "source_component",
      source_component_id: "pot_display_only",
      ftype: "simple_potentiometer",
      name: "RV2",
      display_max_resistance: "50k ohm",
    }
    expect(formatSourceComponentBomRating(displayOnlyPotentiometer)).toBe("50k")

    const stringMaxPotentiometer: SourceComponentBase & {
      max_resistance: string
    } = {
      type: "source_component",
      source_component_id: "pot_string_max",
      ftype: "simple_potentiometer",
      name: "RV3",
      max_resistance: "  100kΩ  ",
    }
    expect(formatSourceComponentBomRating(stringMaxPotentiometer)).toBe("100k")
  })

  test("preserves resistance in Value alongside source and resolved supplier part numbers and MPNs", async () => {
    const sourcePartRows = await convertCircuitJsonToBomRows({
      circuitJson: createPotentiometerCircuit({
        designator: "VR1",
        maxResistance: 50_000,
        displayMaxResistance: "50kΩ",
        manufacturerPartNumber: "3362P-1-503LF",
        supplierPartNumbers: { lcsc: ["C118887"] },
        footprint: "pinrow3",
      }),
    })

    expect(sourcePartRows[0]).toEqual({
      designator: "VR1",
      comment: "3362P-1-503LF",
      value: "50k",
      footprint: "pinrow3",
      supplier_part_number_columns: { "JLCPCB Part #": "C118887" },
    })
    expect(convertBomRowsToCsv(sourcePartRows)).toBe(
      '"Designator","Comment","Value","Footprint","JLCPCB Part #"\r\n"VR1","3362P-1-503LF","50k","pinrow3","C118887"',
    )

    const resolvedRows = await convertCircuitJsonToBomRows({
      circuitJson: createPotentiometerCircuit({
        maxResistance: 10_000,
        displayMaxResistance: "10kΩ",
      }),
      resolvePart: async () => ({
        manufacturer_mpn_pairs: [
          { manufacturer: "Bourns", mpn: "3296W-1-103LF" },
        ],
        supplier_part_number_columns: { "JLCPCB Part #": "C118885" },
      }),
    })

    expect(resolvedRows[0]).toEqual({
      designator: "RV1",
      comment: "3296W-1-103LF",
      value: "10k",
      footprint: "C118885",
      supplier_part_number_columns: { "JLCPCB Part #": "C118885" },
    })
    expect(convertBomRowsToCsv(resolvedRows)).toBe(
      '"Designator","Comment","Value","Footprint","JLCPCB Part #"\r\n"RV1","3296W-1-103LF","10k","C118885","C118885"',
    )
  })

  test("propagates potentiometer resistance into assembly BOM component rows", async () => {
    const nodes = await convertCircuitJsonToAssemblyBom({
      circuitJson: createPotentiometerCircuit({
        maxResistance: 100_000,
        displayMaxResistance: "100kΩ",
      }),
    })

    expect(nodes).toHaveLength(1)
    expect(nodes[0]?.row).toMatchObject({
      designator: "RV1",
      comment: "100k",
      value: "100k",
    })
  })
})
