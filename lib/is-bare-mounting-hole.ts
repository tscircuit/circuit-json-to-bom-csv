import type {
  AnyCircuitElement,
  PcbComponent,
  SourceComponentBase,
} from "circuit-json"

type PcbComponentId = string | undefined

export interface BareMountingHoleIndex {
  /** PCB components whose CAD record includes a 3D model. */
  pcbComponentIdsWithModel: Set<PcbComponentId>
  /** Geometry element count and first type per PCB component. */
  geometryByPcbComponentId: Map<
    PcbComponentId,
    { count: number; type: AnyCircuitElement["type"] }
  >
}

const has3dModel = (
  element: Extract<AnyCircuitElement, { type: "cad_component" }>,
): boolean =>
  Boolean(
    element.model_obj_url ||
      element.model_stl_url ||
      element.model_3mf_url ||
      element.model_gltf_url ||
      element.model_glb_url ||
      element.model_step_url ||
      element.model_wrl_url ||
      element.model_jscad,
  )

/**
 * Builds per-PCB-component lookups once so mounting-hole checks do not rescan
 * the entire Circuit JSON for every component.
 */
export const createBareMountingHoleIndex = (
  circuitJson: AnyCircuitElement[],
): BareMountingHoleIndex => {
  const pcbComponentIdsWithModel = new Set<PcbComponentId>()
  const geometryByPcbComponentId = new Map<
    PcbComponentId,
    { count: number; type: AnyCircuitElement["type"] }
  >()

  for (const element of circuitJson) {
    if (element.type === "cad_component") {
      if (has3dModel(element)) {
        pcbComponentIdsWithModel.add(element.pcb_component_id)
      }
    } else if (
      element.type === "pcb_plated_hole" ||
      element.type === "pcb_hole" ||
      element.type === "pcb_smtpad"
    ) {
      const existing = geometryByPcbComponentId.get(element.pcb_component_id)
      if (existing) existing.count++
      else {
        geometryByPcbComponentId.set(element.pcb_component_id, {
          count: 1,
          type: element.type,
        })
      }
    }
  }

  return { pcbComponentIdsWithModel, geometryByPcbComponentId }
}

export const isBareMountingHole = (
  source: SourceComponentBase,
  pcb: PcbComponent,
  index: BareMountingHoleIndex,
): boolean => {
  if (source.ftype !== "simple_chip") return false
  if (source.manufacturer_part_number?.trim()) return false
  if (
    Object.values(source.supplier_part_numbers ?? {}).some((numbers) =>
      numbers?.some((number) => number.trim()),
    )
  )
    return false

  if (index.pcbComponentIdsWithModel.has(pcb.pcb_component_id)) return false

  const geometry = index.geometryByPcbComponentId.get(pcb.pcb_component_id)
  return (
    geometry?.count === 1 &&
    (geometry.type === "pcb_plated_hole" || geometry.type === "pcb_hole")
  )
}
