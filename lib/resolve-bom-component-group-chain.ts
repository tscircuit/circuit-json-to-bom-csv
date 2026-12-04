import type { SourceGroup } from "circuit-json"
import type {
  BomGroupLookup,
  PlacedBomComponent,
  SourceGroupId,
} from "./build-bom-group-lookup"

export const resolveBomComponentGroupChain = (
  placedComponent: PlacedBomComponent,
  lookup: BomGroupLookup,
): SourceGroup[] => {
  const { pcbComponent, sourceComponent } = placedComponent
  let currentGroupId: SourceGroupId | null = null

  if (
    sourceComponent.source_group_id &&
    lookup.groupsById.has(sourceComponent.source_group_id)
  ) {
    currentGroupId = sourceComponent.source_group_id
  } else if (pcbComponent.pcb_group_id) {
    const pcbGroup = lookup.pcbGroupsById.get(pcbComponent.pcb_group_id)
    if (pcbGroup && lookup.groupsById.has(pcbGroup.source_group_id)) {
      currentGroupId = pcbGroup.source_group_id
    }
  }

  if (!currentGroupId) {
    const subcircuitId =
      sourceComponent.subcircuit_id ?? pcbComponent.subcircuit_id
    if (subcircuitId) {
      currentGroupId =
        lookup.subcircuitGroupIdsBySubcircuitId.get(subcircuitId) ?? null
    }
  }

  const reversedChain: SourceGroup[] = []
  const visitedGroupIds = new Set<SourceGroupId>()

  while (currentGroupId && !visitedGroupIds.has(currentGroupId)) {
    const currentGroup = lookup.groupsById.get(currentGroupId)
    if (!currentGroup) break
    visitedGroupIds.add(currentGroupId)
    reversedChain.push(currentGroup)

    if (
      currentGroup.parent_source_group_id &&
      lookup.groupsById.has(currentGroup.parent_source_group_id)
    ) {
      currentGroupId = currentGroup.parent_source_group_id
      continue
    }

    const parentSubcircuitId = currentGroup.is_subcircuit
      ? currentGroup.parent_subcircuit_id
      : (currentGroup.parent_subcircuit_id ?? currentGroup.subcircuit_id)
    const parentGroupId = parentSubcircuitId
      ? lookup.subcircuitGroupIdsBySubcircuitId.get(parentSubcircuitId)
      : null
    currentGroupId =
      parentGroupId && parentGroupId !== currentGroup.source_group_id
        ? parentGroupId
        : null
  }

  return reversedChain.reverse()
}
