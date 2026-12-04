import { describe, expect, test } from "bun:test"
import {
  convertBomRowsToCsv,
  convertCircuitJsonToAssemblyBom,
  convertCircuitJsonToBomRows,
} from "../lib"
import { createDualRailPowerIndicatorCircuit } from "./fixtures/create-dual-rail-power-indicator-circuit"
import { createSubcircuitBomFixture } from "./fixtures/create-subcircuit-bom-fixture"

describe("subcircuit duplicate BOM designators", () => {
  test("disambiguates Dual Rail Power Indicator subcircuit designators while keeping J1 bare", async () => {
    const dualRailCircuit = createDualRailPowerIndicatorCircuit()
    const rows = await convertCircuitJsonToBomRows({
      circuitJson: dualRailCircuit,
      includeSourceIds: true,
    })

    expect(rows).toHaveLength(5)
    expect(new Set(rows.map((row) => row.designator)).size).toBe(5)
    expect(new Set(rows.map((row) => row.source_component_id)).size).toBe(5)
    expect(
      rows.map((row) => [
        row.designator,
        row.comment,
        row.value,
        row.footprint,
      ]),
    ).toEqual([
      ["J1", "", "", "pinrow3_nosquareplating"],
      ["Rail5V.R1", "1k", "1k", "res0805"],
      ["Rail5V.D1", "", "", "diode0805_color(green)"],
      ["Rail3V3.R1", "470", "470", "res0805"],
      ["Rail3V3.D1", "", "", "diode0805_color(blue)"],
    ])

    expect(convertBomRowsToCsv(rows)).toBe(
      [
        '"Designator","Comment","Value","Footprint"',
        '"J1","","","pinrow3_nosquareplating"',
        '"Rail5V.R1","1k","1k","res0805"',
        '"Rail5V.D1","","","diode0805_color(green)"',
        '"Rail3V3.R1","470","470","res0805"',
        '"Rail3V3.D1","","","diode0805_color(blue)"',
      ].join("\r\n"),
    )

    const assemblyRoots = await convertCircuitJsonToAssemblyBom({
      circuitJson: dualRailCircuit,
    })
    expect(assemblyRoots).toHaveLength(1)
    const rail5vNode = assemblyRoots[0]?.children.find(
      (child) => child.name === "Rail5V",
    )
    const rail3v3Node = assemblyRoots[0]?.children.find(
      (child) => child.name === "Rail3V3",
    )
    expect(rail5vNode?.children.map((child) => child.row?.designator)).toEqual([
      "Rail5V.R1",
      "Rail5V.D1",
    ])
    expect(rail3v3Node?.children.map((child) => child.row?.designator)).toEqual(
      ["Rail3V3.R1", "Rail3V3.D1"],
    )
  })

  test("qualifies nested multi-level subcircuits with full board-relative path while excluding board root", async () => {
    const nestedCircuit = createSubcircuitBomFixture({
      boards: [{ boardId: "board_0", groupId: "board_group" }],
      groups: [
        {
          groupId: "board_group",
          name: "NamedBoard",
          wasAutomaticallyNamed: false,
        },
        { groupId: "outer_a", name: "outer_a", parentGroupId: "board_group" },
        { groupId: "inner_a", name: "inner", parentGroupId: "outer_a" },
        {
          groupId: "layout_a",
          name: "filter_layout",
          isSubcircuit: false,
          parentGroupId: "inner_a",
        },
        { groupId: "outer_b", name: "outer_b", parentGroupId: "board_group" },
        { groupId: "inner_b", name: "inner", parentGroupId: "outer_b" },
      ],
      components: [
        { idSuffix: "a", name: "R1", resistance: 2200, groupId: "layout_a" },
        { idSuffix: "b", name: "R1", resistance: 4700, groupId: "inner_b" },
      ],
    })

    const rows = await convertCircuitJsonToBomRows({
      circuitJson: nestedCircuit,
    })
    expect(rows.map((row) => [row.designator, row.value])).toEqual([
      ["outer_a.inner.R1", "2.2k"],
      ["outer_b.inner.R1", "4.7k"],
    ])
  })

  test("resolves collision between a top-level R1 and a subcircuit R1", async () => {
    const topAndSubcircuit = createSubcircuitBomFixture({
      boards: [{ boardId: "board_0", groupId: "board_group" }],
      groups: [
        { groupId: "board_group", wasAutomaticallyNamed: true },
        { groupId: "sub1_group", name: "sub1", parentGroupId: "board_group" },
      ],
      components: [
        {
          idSuffix: "top",
          name: "R1",
          resistance: 10_000,
          groupId: "board_group",
        },
        {
          idSuffix: "sub",
          name: "R1",
          resistance: 1000,
          groupId: "sub1_group",
        },
      ],
    })

    const rows = await convertCircuitJsonToBomRows({
      circuitJson: topAndSubcircuit,
    })
    expect(rows.map((row) => [row.designator, row.value])).toEqual([
      ["R1", "10k"],
      ["sub1.R1", "1k"],
    ])
  })

  test("keeps non-colliding subcircuit designators bare and ignores DNP or test point duplicates", async () => {
    const mixedAndDnpCircuit = createSubcircuitBomFixture({
      boards: [{ boardId: "board_0", groupId: "board_group" }],
      groups: [
        { groupId: "board_group", wasAutomaticallyNamed: true },
        { groupId: "sub1", name: "ch1", parentGroupId: "board_group" },
        { groupId: "sub2", name: "ch2", parentGroupId: "board_group" },
      ],
      components: [
        { idSuffix: "r_ch1", name: "R1", groupId: "sub1" },
        { idSuffix: "c_ch1", name: "C1", kind: "capacitor", groupId: "sub1" },
        { idSuffix: "r_ch2", name: "R1", groupId: "sub2" },
        { idSuffix: "dnp_r2", name: "R2", groupId: "sub1", doNotPlace: true },
        { idSuffix: "placed_r2", name: "R2", groupId: "sub2" },
        { idSuffix: "tp_j1", name: "J1", kind: "test_point", groupId: "sub1" },
        { idSuffix: "hdr_j1", name: "J1", kind: "pin_header", groupId: "sub2" },
      ],
    })

    const rows = await convertCircuitJsonToBomRows({
      circuitJson: mixedAndDnpCircuit,
    })
    expect(rows.map((row) => row.designator)).toEqual([
      "ch1.R1",
      "C1",
      "ch2.R1",
      "R2",
      "J1",
    ])
  })

  test("disambiguates unnamed subcircuits, subcircuit_id fallbacks, multi-board panels, and same-scope duplicates", async () => {
    const unnamedSubcircuits = createSubcircuitBomFixture({
      boards: [{ boardId: "board_0", groupId: "board_group" }],
      groups: [
        { groupId: "board_group", wasAutomaticallyNamed: true },
        {
          groupId: "auto_1",
          name: "unnamed_group1",
          wasAutomaticallyNamed: true,
          subcircuitId: "sub_auto_1",
          parentGroupId: "board_group",
        },
        {
          groupId: "auto_2",
          wasAutomaticallyNamed: true,
          subcircuitId: "sub_auto_2",
          parentGroupId: "board_group",
        },
      ],
      components: [
        { idSuffix: "u1", name: "R1", groupId: "auto_1" },
        {
          idSuffix: "u2",
          name: "R1",
          groupId: "missing_layout_group",
          subcircuitId: "sub_auto_2",
        },
      ],
    })
    const unnamedRows = await convertCircuitJsonToBomRows({
      circuitJson: unnamedSubcircuits,
    })
    expect(unnamedRows.map((row) => row.designator)).toEqual([
      "unnamed_group1.R1",
      "sub_auto_2.R1",
    ])

    const multiBoardPanel = createSubcircuitBomFixture({
      boards: [
        { boardId: "b_left", groupId: "g_left", title: "LeftBoard" },
        { boardId: "b_right", groupId: "g_right", title: "RightBoard" },
      ],
      groups: [
        { groupId: "g_left", wasAutomaticallyNamed: true },
        { groupId: "g_right", wasAutomaticallyNamed: true },
      ],
      components: [
        { idSuffix: "l1", name: "R1", groupId: "g_left" },
        { idSuffix: "r1", name: "R1", groupId: "g_right" },
      ],
    })
    const panelRows = await convertCircuitJsonToBomRows({
      circuitJson: multiBoardPanel,
    })
    expect(panelRows.map((row) => row.designator)).toEqual([
      "LeftBoard.R1",
      "RightBoard.R1",
    ])

    const duplicateTopLevel = createSubcircuitBomFixture({
      components: [
        { idSuffix: "dup1", name: "R1", resistance: 100 },
        { idSuffix: "dup2", name: "R1", resistance: 220 },
        { idSuffix: "existing", name: "R1_1", resistance: 330 },
      ],
    })
    const topLevelRows = await convertCircuitJsonToBomRows({
      circuitJson: duplicateTopLevel,
    })
    expect(topLevelRows.map((row) => row.designator)).toEqual([
      "R1_2",
      "R1_3",
      "R1_1",
    ])
  })
})
