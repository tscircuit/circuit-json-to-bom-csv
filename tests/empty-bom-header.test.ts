import { expect, test } from "bun:test"
import { convertBomRowsToCsv } from "../lib/index"

test("a board with no placed parts still exports the column headings", () => {
  expect(convertBomRowsToCsv([]).trim()).toBe(
    '"Designator","Comment","Value","Footprint"',
  )
})
