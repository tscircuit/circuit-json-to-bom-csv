import type { SourceGroup } from "circuit-json"
import type {
  BomGroupLookup,
  PlacedBomComponent,
  SourceGroupId,
} from "./build-bom-group-lookup"

export type BomQualificationMode = "subcircuit" | "named_group" | "any_group"

export interface FormatQualifiedBomDesignatorOptions {
  baseDesignator: string
  effectiveGroups: SourceGroup[]
  placedComponent: PlacedBomComponent
  lookup: BomGroupLookup
  mode: BomQualificationMode
  sharedUnnamedGroupIds?: Set<SourceGroupId>
  useComponentScopeFallback?: boolean
}

export const formatQualifiedBomDesignator = ({
  baseDesignator,
  effectiveGroups,
  placedComponent,
  lookup,
  mode,
  sharedUnnamedGroupIds,
  useComponentScopeFallback = false,
}: FormatQualifiedBomDesignatorOptions): string => {
  const pathSegments: string[] = []

  for (const group of effectiveGroups) {
    if (mode === "subcircuit" && !group.is_subcircuit) continue

    const explicitGroupName = !group.was_automatically_named
      ? group.name?.trim() ||
        lookup.boardTitlesByGroupId.get(group.source_group_id) ||
        ""
      : lookup.boardTitlesByGroupId.get(group.source_group_id) || ""

    if (explicitGroupName) {
      pathSegments.push(explicitGroupName)
      continue
    }

    if (mode === "any_group") {
      if (sharedUnnamedGroupIds?.has(group.source_group_id)) continue
      const fallbackSegment =
        group.name?.trim() ||
        group.subcircuit_id?.trim() ||
        group.source_group_id.trim()
      if (fallbackSegment) pathSegments.push(fallbackSegment)
    }
  }

  const pcbGroupId = placedComponent.pcbComponent.pcb_group_id
  if (pcbGroupId && mode !== "subcircuit") {
    const pcbGroup = lookup.pcbGroupsById.get(pcbGroupId)
    const isUnmappedPcbGroup =
      !pcbGroup?.source_group_id ||
      !lookup.groupsById.has(pcbGroup.source_group_id)
    if (isUnmappedPcbGroup) {
      const pcbGroupSegment =
        mode === "named_group"
          ? pcbGroup?.name?.trim() || ""
          : pcbGroup?.name?.trim() || pcbGroupId.trim()
      if (pcbGroupSegment) pathSegments.push(pcbGroupSegment)
    }
  }

  if (
    pathSegments.length === 0 &&
    mode === "any_group" &&
    useComponentScopeFallback
  ) {
    const fallbackScopeId = (
      placedComponent.sourceComponent.subcircuit_id ??
      placedComponent.pcbComponent.subcircuit_id ??
      placedComponent.pcbComponent.pcb_group_id ??
      ""
    ).trim()
    if (fallbackScopeId) pathSegments.push(fallbackScopeId)
  }

  return pathSegments.length > 0
    ? `${pathSegments.join(".")}.${baseDesignator}`
    : baseDesignator
}
