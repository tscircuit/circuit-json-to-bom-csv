import { expect, test } from "bun:test"
import type { AnyCircuitElement } from "circuit-json"
import { convertCircuitJsonToAssemblyBom } from "../lib"

test("nests PCB components under their subcircuit when grouped via subcircuit_id or ungrouped layout groups", async () => {
  const circuitViaGroupSubcircuitId: AnyCircuitElement[] = [
    {
      type: "source_group",
      source_group_id: "power_sub",
      subcircuit_id: "sub_power",
      is_subcircuit: true,
      name: "Power Stage",
    },
    {
      type: "source_group",
      source_group_id: "filter_group",
      subcircuit_id: "sub_power",
    },
    {
      type: "source_component",
      ftype: "simple_resistor",
      source_component_id: "r1",
      name: "R1",
      resistance: 100,
      source_group_id: "filter_group",
    },
    {
      type: "pcb_component",
      obstructs_within_bounds: true,
      pcb_component_id: "pcb_r1",
      source_component_id: "r1",
      center: { x: 0, y: 0 },
      width: 1,
      height: 0.5,
      layer: "top",
      rotation: 0,
    },
    {
      type: "source_component",
      ftype: "simple_capacitor",
      source_component_id: "c1",
      name: "C1",
      capacitance: 1e-6,
      source_group_id: "missing_layout_group",
      subcircuit_id: "sub_power",
    },
    {
      type: "pcb_component",
      obstructs_within_bounds: true,
      pcb_component_id: "pcb_c1",
      source_component_id: "c1",
      center: { x: 2, y: 0 },
      width: 1,
      height: 0.5,
      layer: "top",
      rotation: 0,
    },
  ]

  const roots = await convertCircuitJsonToAssemblyBom({
    circuitJson: circuitViaGroupSubcircuitId,
  })
  expect(roots).toHaveLength(1)
  expect(roots[0]?.kind).toBe("subcircuit")
  expect(roots[0]?.name).toBe("Power Stage")
  expect(roots[0]?.children.map((child) => child.name)).toEqual(["R1", "C1"])
})
