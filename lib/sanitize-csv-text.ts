const csvAsciiReplacements: Record<string, string> = {
  µ: "u",
  μ: "u",
  Ω: "ohm",
  Ω: "ohm",
  "±": "+/-",
  "°": "deg",
  "×": "x",
  "–": "-",
  "—": "-",
  "−": "-",
  " ": " ",
}

export function sanitizeCsvText(value: string): string {
  return (
    value
      .replace(/[µμΩΩ±°×–—− ]/g, (character) => csvAsciiReplacements[character])
      // Split accented letters so only the accent is dropped, not the letter.
      .normalize("NFD")
      .replace(/[^\x00-\x7F]/g, "")
  )
}
