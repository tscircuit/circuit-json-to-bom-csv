import type { AnyCircuitElement, SourceGroup } from "circuit-json"
import {
  type PlacedBomComponent,
  type SourceGroupId,
  buildBomGroupLookup,
} from "./build-bom-group-lookup"
import { formatQualifiedBomDesignator } from "./format-qualified-bom-designator"
import type { BomRow } from "./index"
import { resolveBomComponentGroupChain } from "./resolve-bom-component-group-chain"

type BomDesignator = BomRow["designator"]
type RowIndex = number

export const qualifyDuplicateBomDesignators = ({
  circuitJson,
  bomRows,
  placedComponents,
}: {
  circuitJson: AnyCircuitElement[]
  bomRows: BomRow[]
  placedComponents: PlacedBomComponent[]
}): void => {
  const seenBaseDesignators = new Set<BomDesignator>()
  let hasCollision = false
  for (const row of bomRows) {
    if (seenBaseDesignators.has(row.designator)) {
      hasCollision = true
      break
    }
    seenBaseDesignators.add(row.designator)
  }
  if (!hasCollision) return

  const lookup = buildBomGroupLookup(circuitJson)
  const groupChains: SourceGroup[][] = placedComponents.map((placedComponent) =>
    resolveBomComponentGroupChain(placedComponent, lookup),
  )

  const indicesByBaseDesignator = new Map<BomDesignator, RowIndex[]>()
  for (let rowIndex = 0; rowIndex < bomRows.length; rowIndex += 1) {
    const baseDesignator = bomRows[rowIndex]!.designator
    const bucket = indicesByBaseDesignator.get(baseDesignator)
    if (bucket) bucket.push(rowIndex)
    else indicesByBaseDesignator.set(baseDesignator, [rowIndex])
  }

  for (const [baseDesignator, collidingIndices] of indicesByBaseDesignator) {
    if (collidingIndices.length <= 1) continue

    const boardIdsForRows = collidingIndices.map((rowIndex) => {
      const enclosingBoard = groupChains[rowIndex]!.find((group) =>
        lookup.boardGroupIds.has(group.source_group_id),
      )
      return enclosingBoard?.source_group_id ?? null
    })
    const firstBoardId = boardIdsForRows[0] ?? null
    const sharedBoardGroupId =
      firstBoardId !== null &&
      boardIdsForRows.every((boardId) => boardId === firstBoardId)
        ? firstBoardId
        : null

    const effectiveGroupsByRow = new Map<RowIndex, SourceGroup[]>()
    for (const rowIndex of collidingIndices) {
      effectiveGroupsByRow.set(
        rowIndex,
        sharedBoardGroupId
          ? groupChains[rowIndex]!.filter(
              (group) => group.source_group_id !== sharedBoardGroupId,
            )
          : groupChains[rowIndex]!,
      )
    }

    for (const rowIndex of collidingIndices) {
      bomRows[rowIndex]!.designator = formatQualifiedBomDesignator({
        baseDesignator,
        effectiveGroups: effectiveGroupsByRow.get(rowIndex)!,
        placedComponent: placedComponents[rowIndex]!,
        lookup,
        mode: "subcircuit",
      })
    }

    const subcircuitBuckets = new Map<BomDesignator, RowIndex[]>()
    for (const rowIndex of collidingIndices) {
      const candidateDesignator = bomRows[rowIndex]!.designator
      const bucket = subcircuitBuckets.get(candidateDesignator)
      if (bucket) bucket.push(rowIndex)
      else subcircuitBuckets.set(candidateDesignator, [rowIndex])
    }

    for (const stillCollidingAfterSubcircuit of subcircuitBuckets.values()) {
      if (stillCollidingAfterSubcircuit.length <= 1) continue

      for (const rowIndex of stillCollidingAfterSubcircuit) {
        bomRows[rowIndex]!.designator = formatQualifiedBomDesignator({
          baseDesignator,
          effectiveGroups: effectiveGroupsByRow.get(rowIndex)!,
          placedComponent: placedComponents[rowIndex]!,
          lookup,
          mode: "named_group",
        })
      }

      const namedGroupBuckets = new Map<BomDesignator, RowIndex[]>()
      for (const rowIndex of stillCollidingAfterSubcircuit) {
        const candidateDesignator = bomRows[rowIndex]!.designator
        const bucket = namedGroupBuckets.get(candidateDesignator)
        if (bucket) bucket.push(rowIndex)
        else namedGroupBuckets.set(candidateDesignator, [rowIndex])
      }

      for (const stillCollidingAfterNamedGroup of namedGroupBuckets.values()) {
        if (stillCollidingAfterNamedGroup.length <= 1) continue

        const firstEffectiveChain =
          effectiveGroupsByRow.get(stillCollidingAfterNamedGroup[0]!) ?? []
        const sharedUnnamedGroupIds = new Set<SourceGroupId>()
        for (const candidateGroup of firstEffectiveChain) {
          const hasExplicitLabel =
            (!candidateGroup.was_automatically_named &&
              Boolean(candidateGroup.name?.trim())) ||
            lookup.boardTitlesByGroupId.has(candidateGroup.source_group_id)
          if (hasExplicitLabel) continue
          const isSharedAcrossSubset = stillCollidingAfterNamedGroup.every(
            (rowIndex) =>
              effectiveGroupsByRow
                .get(rowIndex)!
                .some(
                  (otherGroup) =>
                    otherGroup.source_group_id ===
                    candidateGroup.source_group_id,
                ),
          )
          if (isSharedAcrossSubset) {
            sharedUnnamedGroupIds.add(candidateGroup.source_group_id)
          }
        }

        const distinctComponentScopeIds = new Set(
          stillCollidingAfterNamedGroup.map((rowIndex) => {
            const target = placedComponents[rowIndex]!
            return (
              target.sourceComponent.subcircuit_id ??
              target.pcbComponent.subcircuit_id ??
              target.pcbComponent.pcb_group_id ??
              ""
            ).trim()
          }),
        )
        const useComponentScopeFallback = distinctComponentScopeIds.size > 1

        for (const rowIndex of stillCollidingAfterNamedGroup) {
          bomRows[rowIndex]!.designator = formatQualifiedBomDesignator({
            baseDesignator,
            effectiveGroups: effectiveGroupsByRow.get(rowIndex)!,
            placedComponent: placedComponents[rowIndex]!,
            lookup,
            mode: "any_group",
            sharedUnnamedGroupIds,
            useComponentScopeFallback,
          })
        }
      }
    }
  }

  const finalDesignatorCounts = new Map<BomDesignator, number>()
  for (const row of bomRows) {
    finalDesignatorCounts.set(
      row.designator,
      (finalDesignatorCounts.get(row.designator) ?? 0) + 1,
    )
  }

  const reservedDesignators = new Set<BomDesignator>()
  for (const [designator, occurrenceCount] of finalDesignatorCounts) {
    if (occurrenceCount === 1) reservedDesignators.add(designator)
  }
  if (reservedDesignators.size === bomRows.length) return

  const nextSuffixByDesignator = new Map<BomDesignator, number>()
  for (const row of bomRows) {
    if ((finalDesignatorCounts.get(row.designator) ?? 0) <= 1) continue
    const collidingDesignator = row.designator
    let suffixNumber =
      (nextSuffixByDesignator.get(collidingDesignator) ?? 0) + 1
    let candidateDesignator = `${collidingDesignator}_${suffixNumber}`
    while (
      reservedDesignators.has(candidateDesignator) ||
      finalDesignatorCounts.has(candidateDesignator)
    ) {
      suffixNumber += 1
      candidateDesignator = `${collidingDesignator}_${suffixNumber}`
    }
    nextSuffixByDesignator.set(collidingDesignator, suffixNumber)
    reservedDesignators.add(candidateDesignator)
    row.designator = candidateDesignator
  }
}
