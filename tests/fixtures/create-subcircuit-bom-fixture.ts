import type { AnyCircuitElement, SourceComponentBase } from "circuit-json"

export interface SubcircuitFixtureGroupSpec {
  groupId: string
  name?: string
  isSubcircuit?: boolean
  wasAutomaticallyNamed?: boolean
  subcircuitId?: string
  parentGroupId?: string
  parentSubcircuitId?: string
}

export interface SubcircuitFixtureBoardSpec {
  boardId: string
  groupId: string
  title?: string
}

export interface SubcircuitFixtureComponentSpec {
  idSuffix: string
  name: string
  kind?: "resistor" | "capacitor" | "led" | "pin_header" | "test_point"
  resistance?: number
  capacitance?: number
  ledColor?: string
  pinCount?: number
  footprint?: string
  manufacturerPartNumber?: string
  jlcpcbPartNumber?: string
  groupId?: string
  subcircuitId?: string
  pcbGroupId?: string
  doNotPlace?: boolean
  centerX?: number
  centerY?: number
}

export interface SubcircuitBomFixtureInput {
  boards?: SubcircuitFixtureBoardSpec[]
  groups?: SubcircuitFixtureGroupSpec[]
  components: SubcircuitFixtureComponentSpec[]
}

export const createSubcircuitBomFixture = ({
  boards = [],
  groups = [],
  components,
}: SubcircuitBomFixtureInput): AnyCircuitElement[] => {
  const elements: AnyCircuitElement[] = []

  for (const groupSpec of groups) {
    elements.push({
      type: "source_group",
      source_group_id: groupSpec.groupId,
      is_subcircuit: groupSpec.isSubcircuit ?? true,
      ...(groupSpec.name !== undefined && { name: groupSpec.name }),
      ...(groupSpec.wasAutomaticallyNamed !== undefined && {
        was_automatically_named: groupSpec.wasAutomaticallyNamed,
      }),
      ...(groupSpec.subcircuitId !== undefined && {
        subcircuit_id: groupSpec.subcircuitId,
      }),
      ...(groupSpec.parentGroupId !== undefined && {
        parent_source_group_id: groupSpec.parentGroupId,
      }),
      ...(groupSpec.parentSubcircuitId !== undefined && {
        parent_subcircuit_id: groupSpec.parentSubcircuitId,
      }),
    })
  }

  for (const boardSpec of boards) {
    elements.push({
      type: "source_board",
      source_board_id: boardSpec.boardId,
      source_group_id: boardSpec.groupId,
      ...(boardSpec.title !== undefined && { title: boardSpec.title }),
    })
  }

  for (const [componentIndex, spec] of components.entries()) {
    const sourceComponentId = `source_component_${spec.idSuffix}`
    const pcbComponentId = `pcb_component_${spec.idSuffix}`
    const sharedSourceFields: Omit<SourceComponentBase, "type" | "ftype"> = {
      source_component_id: sourceComponentId,
      name: spec.name,
      ...(spec.manufacturerPartNumber !== undefined && {
        manufacturer_part_number: spec.manufacturerPartNumber,
      }),
      ...(spec.jlcpcbPartNumber !== undefined && {
        supplier_part_numbers: { jlcpcb: [spec.jlcpcbPartNumber] },
      }),
      ...(spec.groupId !== undefined && { source_group_id: spec.groupId }),
      ...(spec.subcircuitId !== undefined && {
        subcircuit_id: spec.subcircuitId,
      }),
    }

    const componentKind = spec.kind ?? "resistor"
    const typedSourceFields =
      componentKind === "resistor"
        ? {
            ftype: "simple_resistor" as const,
            resistance: spec.resistance ?? 1000,
          }
        : componentKind === "capacitor"
          ? {
              ftype: "simple_capacitor" as const,
              capacitance: spec.capacitance ?? 1e-6,
            }
          : componentKind === "led"
            ? {
                ftype: "simple_led" as const,
                ...(spec.ledColor !== undefined && { color: spec.ledColor }),
              }
            : componentKind === "pin_header"
              ? {
                  ftype: "simple_pin_header" as const,
                  pin_count: spec.pinCount ?? 2,
                  gender: "male" as const,
                }
              : {
                  ftype: "simple_test_point" as const,
                }

    elements.push({
      type: "source_component",
      ...sharedSourceFields,
      ...typedSourceFields,
    })

    elements.push({
      type: "pcb_component",
      pcb_component_id: pcbComponentId,
      source_component_id: sourceComponentId,
      center: {
        x: spec.centerX ?? componentIndex * 4,
        y: spec.centerY ?? 0,
      },
      width: 2,
      height: 1.2,
      layer: "top",
      rotation: 0,
      obstructs_within_bounds: true,
      do_not_place: spec.doNotPlace ?? false,
      ...(spec.subcircuitId !== undefined && {
        subcircuit_id: spec.subcircuitId,
      }),
      ...(spec.pcbGroupId !== undefined && { pcb_group_id: spec.pcbGroupId }),
    })

    if (spec.footprint !== undefined) {
      elements.push({
        type: "cad_component",
        cad_component_id: `cad_component_${spec.idSuffix}`,
        pcb_component_id: pcbComponentId,
        source_component_id: sourceComponentId,
        position: { x: spec.centerX ?? componentIndex * 4, y: 0, z: 0.8 },
        rotation: { x: 0, y: 0, z: 0 },
        anchor_alignment: "center",
        model_object_fit: "contain_within_bounds",
        footprinter_string: spec.footprint,
      })
    }
  }

  return elements
}
