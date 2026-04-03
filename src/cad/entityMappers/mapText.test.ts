import { describe, expect, it } from "vitest";
import { normalizeCadText } from "./mapText";

describe("normalizeCadText", () => {
  it("keeps CAD symbols and flattens stacked tolerances into readable text", () => {
    expect(normalizeCadText("%%c82,5 \\P2X45%%d")).toBe("Ø82,5\n2X45°");
    expect(normalizeCadText("\\fAIGDT|b0|i0;n80 H11 ({\\H0.80x;\\S+0,19^+0,;})")).toBe(
      "Ø80 H11 (+0,19/+0,)",
    );
    expect(normalizeCadText("%%p0.05")).toBe("±0.05");
  });
});
