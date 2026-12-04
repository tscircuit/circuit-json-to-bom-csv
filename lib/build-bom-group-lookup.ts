import type {
  AnyCircuitElement,
  PcbComponent,
  PcbGroup,
  SourceComponentBase,
  SourceGroup,
} from "circuit-json"

export type SourceGroupId = SourceGroup["source_group_id"]
export type SubcircuitId = NonNullable<SourceGroup["subcircuit_id"]>
export type PcbGroupId = PcbGroup["pcb_group_id"]
export type BoardTitle = NonNullable<
  Extract<AnyCircuitElement, { type: "source_board" }>["title"]
>

export interface PlacedBomComponent {
  pcbComponent: PcbComponent
  sourceComponent: SourceComponentBase
}

export interface BomGroupLookup {
  groupsById: Map<SourceGroupId, SourceGroup>
  subcircuitGroupIdsBySubcircuitId: Map<SubcircuitId, SourceGroupId>
  pcbGroupsById: Map<PcbGroupId, PcbGroup>
  boardGroupIds: Set<SourceGroupId>
  boardTitlesByGroupId: Map<SourceGroupId, BoardTitle>
}

export const buildBomGroupLookup = (
  circuitJson: AnyCircuitElement[],
): BomGroupLookup => {
  const groupsById = new Map<SourceGroupId, SourceGroup>()
  const subcircuitGroupIdsBySubcircuitId = new Map<
    SubcircuitId,
    SourceGroupId
  >()
  const pcbGroupsById = new Map<PcbGroupId, PcbGroup>()
  const boardGroupIds = new Set<SourceGroupId>()
  const boardTitlesByGroupId = new Map<SourceGroupId, BoardTitle>()
  const pcbBoardSubcircuitIds = new Set<SubcircuitId>()

  for (const element of circuitJson) {
    if (element.type === "source_group") {
      groupsById.set(element.source_group_id, element)
      if (element.is_subcircuit && element.subcircuit_id) {
        subcircuitGroupIdsBySubcircuitId.set(
          element.subcircuit_id,
          element.source_group_id,
        )
      }
    } else if (element.type === "pcb_group") {
      pcbGroupsById.set(element.pcb_group_id, element)
    } else if (element.type === "source_board") {
      boardGroupIds.add(element.source_group_id)
      const trimmedTitle = element.title?.trim()
      if (trimmedTitle) {
        boardTitlesByGroupId.set(element.source_group_id, trimmedTitle)
      }
    } else if (element.type === "pcb_board" && element.subcircuit_id) {
      pcbBoardSubcircuitIds.add(element.subcircuit_id)
    }
  }

  for (const group of groupsById.values()) {
    if (
      !group.is_subcircuit &&
      group.subcircuit_id &&
      !subcircuitGroupIdsBySubcircuitId.has(group.subcircuit_id)
    ) {
      subcircuitGroupIdsBySubcircuitId.set(
        group.subcircuit_id,
        group.source_group_id,
      )
    }
    if (group.subcircuit_id && pcbBoardSubcircuitIds.has(group.subcircuit_id)) {
      boardGroupIds.add(group.source_group_id)
    }
  }

  return {
    groupsById,
    subcircuitGroupIdsBySubcircuitId,
    pcbGroupsById,
    boardGroupIds,
    boardTitlesByGroupId,
  }
}
