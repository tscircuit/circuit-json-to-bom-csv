import { expect, test } from "bun:test"
import type {
  AnyCircuitElement,
  PcbComponent,
  SourceComponentBase,
} from "circuit-json"
import {
  createBareMountingHoleIndex,
  isBareMountingHole,
} from "../lib/is-bare-mounting-hole"

const source = {
  type: "source_component",
  source_component_id: "source_1",
  name: "MH1",
  ftype: "simple_chip",
} as SourceComponentBase

const pcb = {
  type: "pcb_component",
  pcb_component_id: "pcb_1",
  source_component_id: "source_1",
  center: { x: 0, y: 0 },
  width: 3.2,
  height: 3.2,
  rotation: 0,
  layer: "top",
} as PcbComponent

const platedHole = {
  type: "pcb_plated_hole",
  pcb_plated_hole_id: "hole_1",
  pcb_component_id: "pcb_1",
  x: 0,
  y: 0,
  outer_diameter: 3.2,
  hole_diameter: 2.6,
  layers: ["top", "bottom"],
} as AnyCircuitElement

const check = (circuitJson: AnyCircuitElement[]) =>
  isBareMountingHole(source, pcb, createBareMountingHoleIndex(circuitJson))

test("detects a bare mounting hole from indexed geometry", () => {
  expect(check([platedHole])).toBe(true)
})

test("rejects multiple geometry elements for the same component", () => {
  expect(
    check([
      platedHole,
      {
        ...platedHole,
        pcb_plated_hole_id: "hole_2",
        x: 1,
      } as AnyCircuitElement,
    ]),
  ).toBe(false)
})

test("rejects a component with only an SMT pad", () => {
  expect(
    check([
      {
        type: "pcb_smtpad",
        pcb_smtpad_id: "pad_1",
        pcb_component_id: "pcb_1",
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        layer: "top",
        shape: "rect",
      } as AnyCircuitElement,
    ]),
  ).toBe(false)
})

test("rejects a component with a 3D model, but ignores models without URLs", () => {
  expect(
    check([
      platedHole,
      {
        type: "cad_component",
        cad_component_id: "cad_1",
        pcb_component_id: "pcb_1",
        model_step_url: "https://example.com/m3.step",
      } as AnyCircuitElement,
    ]),
  ).toBe(false)
  expect(
    check([
      platedHole,
      {
        type: "cad_component",
        cad_component_id: "cad_1",
        pcb_component_id: "pcb_1",
      } as AnyCircuitElement,
    ]),
  ).toBe(true)
})

test("keeps geometry scoped to the requested PCB component", () => {
  expect(
    check([
      platedHole,
      {
        type: "pcb_hole",
        pcb_hole_id: "hole_other",
        pcb_component_id: "pcb_other",
        x: 5,
        y: 0,
        hole_diameter: 2,
      } as AnyCircuitElement,
    ]),
  ).toBe(true)
})
