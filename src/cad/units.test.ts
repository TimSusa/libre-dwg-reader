import { describe, expect, it } from "vitest";
import { buildUnitInfo, convertUnitValue, getUnitDefinition } from "./units";

describe("units", () => {
  it("maps AutoCAD INSUNITS codes to supported unit definitions", () => {
    expect(getUnitDefinition(4).label).toBe("Millimeter");
    expect(getUnitDefinition(1).label).toBe("Inch");
    expect(getUnitDefinition(19).label).toBe("Lightyear");
    expect(getUnitDefinition(999).label).toBe("Unitless");
  });

  it("builds unit info from DWG header fields", () => {
    const info = buildUnitInfo({
      INSUNITS: 6,
      LUNITS: 2,
      LUPREC: 4,
      MEASUREMENT: 1,
    });

    expect(info.native.label).toBe("Meter");
    expect(info.format).toBe(2);
    expect(info.precision).toBe(4);
    expect(info.measurementSystem).toBe(1);
    expect(info.availableUnits).toHaveLength(25);
  });

  it("converts values between metric and imperial units", () => {
    expect(convertUnitValue(25.4, 4, 1)).toBeCloseTo(1, 6);
    expect(convertUnitValue(1, 6, 4)).toBeCloseTo(1000, 6);
    expect(convertUnitValue(1, 6, 4, 2)).toBeCloseTo(1_000_000, 3);
  });
});
