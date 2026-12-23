import type {
  AnyCircuitElement,
  PcbComponent,
  SourceComponentBase,
} from "circuit-json"
import {
  createBareMountingHoleIndex,
  isBareMountingHole,
} from "../lib/is-bare-mounting-hole"

const legacyIsBareMountingHole = (
  circuitJson: AnyCircuitElement[],
  source: SourceComponentBase,
  pcb: PcbComponent,
): boolean => {
  if (source.ftype !== "simple_chip") return false
  if (source.manufacturer_part_number?.trim()) return false
  if (
    Object.values(source.supplier_part_numbers ?? {}).some((numbers) =>
      numbers?.some((number) => number.trim()),
    )
  )
    return false

  if (
    circuitJson.some(
      (element) =>
        element.type === "cad_component" &&
        element.pcb_component_id === pcb.pcb_component_id &&
        (element.model_obj_url ||
          element.model_stl_url ||
          element.model_3mf_url ||
          element.model_gltf_url ||
          element.model_glb_url ||
          element.model_step_url ||
          element.model_wrl_url ||
          element.model_jscad),
    )
  )
    return false

  const geometry = circuitJson.filter(
    (element) =>
      (element.type === "pcb_plated_hole" ||
        element.type === "pcb_hole" ||
        element.type === "pcb_smtpad") &&
      element.pcb_component_id === pcb.pcb_component_id,
  )
  return (
    geometry.length === 1 &&
    (geometry[0].type === "pcb_plated_hole" || geometry[0].type === "pcb_hole")
  )
}

const buildFixture = (holes: number, resistors: number) => {
  const circuit: AnyCircuitElement[] = []
  for (let i = 0; i < holes; i++) {
    circuit.push({
      type: "source_component",
      source_component_id: `source_mh_${i}`,
      name: `MH${i + 1}`,
      ftype: "simple_chip",
    } as AnyCircuitElement)
    circuit.push({
      type: "pcb_component",
      pcb_component_id: `pcb_mh_${i}`,
      source_component_id: `source_mh_${i}`,
      center: { x: i * 5, y: 0 },
      width: 3.2,
      height: 3.2,
      rotation: 0,
      layer: "top",
    } as AnyCircuitElement)
    circuit.push({
      type: "pcb_plated_hole",
      pcb_plated_hole_id: `hole_${i}`,
      pcb_component_id: `pcb_mh_${i}`,
      x: i * 5,
      y: 0,
      outer_diameter: 3.2,
      hole_diameter: 2.6,
      layers: ["top", "bottom"],
    } as AnyCircuitElement)
  }
  for (let i = 0; i < resistors; i++) {
    circuit.push({
      type: "source_component",
      source_component_id: `source_r_${i}`,
      name: `R${i + 1}`,
      ftype: "simple_resistor",
      resistance: 1000,
      supplier_part_numbers: { jlcpcb: [`C${i + 1}`] },
    } as AnyCircuitElement)
    circuit.push({
      type: "pcb_component",
      pcb_component_id: `pcb_r_${i}`,
      source_component_id: `source_r_${i}`,
      center: { x: i, y: 10 },
      width: 2,
      height: 1,
      rotation: 0,
      layer: "top",
    } as AnyCircuitElement)
    circuit.push({
      type: "cad_component",
      cad_component_id: `cad_r_${i}`,
      pcb_component_id: `pcb_r_${i}`,
      footprinter_string: "0805",
    } as AnyCircuitElement)
  }
  return circuit
}

const median = (samples: number[]) => {
  const sorted = [...samples].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]!
}

const hash = (value: unknown) =>
  new Bun.CryptoHasher("sha256").update(JSON.stringify(value)).digest("hex")

const results = []
for (const [holes, resistors] of [
  [250, 250],
  [500, 500],
  [1000, 1000],
] as const) {
  const circuit = buildFixture(holes, resistors)
  const holeSources = circuit.filter(
    (element) =>
      element.type === "source_component" && element.name?.startsWith("MH"),
  ) as SourceComponentBase[]
  const holePcbs = circuit.filter(
    (element) =>
      element.type === "pcb_component" &&
      element.pcb_component_id.startsWith("pcb_mh_"),
  ) as PcbComponent[]

  for (let i = 0; i < 2; i++) {
    holeSources.forEach((source, index) =>
      legacyIsBareMountingHole(circuit, source, holePcbs[index]!),
    )
    const index = createBareMountingHoleIndex(circuit)
    holeSources.forEach((source, i) =>
      isBareMountingHole(source, holePcbs[i]!, index),
    )
  }

  const beforeSamples: number[] = []
  const afterSamples: number[] = []
  let beforeHash = ""
  let afterHash = ""
  for (let i = 0; i < 7; i++) {
    const beforeStart = performance.now()
    const before = holeSources.map((source, index) =>
      legacyIsBareMountingHole(circuit, source, holePcbs[index]!),
    )
    beforeSamples.push(performance.now() - beforeStart)
    beforeHash = hash(before)

    const afterStart = performance.now()
    const index = createBareMountingHoleIndex(circuit)
    const after = holeSources.map((source, i) =>
      isBareMountingHole(source, holePcbs[i]!, index),
    )
    afterSamples.push(performance.now() - afterStart)
    afterHash = hash(after)
  }
  if (beforeHash !== afterHash) throw new Error("Mounting-hole output changed")

  results.push({
    holes,
    resistors,
    elements: circuit.length,
    beforeMs: median(beforeSamples),
    afterMs: median(afterSamples),
    beforeSamplesMs: beforeSamples,
    afterSamplesMs: afterSamples,
    outputSha256: afterHash,
  })
}

console.log(
  JSON.stringify(
    {
      bun: Bun.version,
      platform: process.platform,
      arch: process.arch,
      results,
    },
    null,
    2,
  ),
)
