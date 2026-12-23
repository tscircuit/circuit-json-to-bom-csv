import type { AnyCircuitElement } from "circuit-json"
import { convertBomRowsToCsv, convertCircuitJsonToBomRows } from "../lib/index"

const buildCircuit = (holes: number, resistors: number) => {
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

const fixtures = [
  { holes: 200, resistors: 200 },
  { holes: 400, resistors: 400 },
  { holes: 800, resistors: 800 },
].map(({ holes, resistors }) => ({
  holes,
  resistors,
  circuit: buildCircuit(holes, resistors),
}))

const results = []
for (const { holes, resistors, circuit } of fixtures) {
  for (let i = 0; i < 2; i++) {
    await convertCircuitJsonToBomRows({ circuitJson: circuit })
  }
  const samples: number[] = []
  let hash = ""
  for (let i = 0; i < 7; i++) {
    const start = performance.now()
    const rows = await convertCircuitJsonToBomRows({ circuitJson: circuit })
    samples.push(performance.now() - start)
    if (rows.length !== resistors) throw new Error("Missing BOM rows")
    hash = new Bun.CryptoHasher("sha256")
      .update(JSON.stringify(rows))
      .update(convertBomRowsToCsv(rows))
      .digest("hex")
  }
  const sorted = [...samples].sort((a, b) => a - b)
  results.push({
    holes,
    resistors,
    elements: circuit.length,
    medianMs: sorted[Math.floor(sorted.length / 2)],
    samplesMs: samples,
    outputSha256: hash,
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
