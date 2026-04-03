import type { UnitDefinition, UnitInfo } from "./types";

export const UNIT_DEFINITIONS: UnitDefinition[] = [
  { code: 0, key: "unitless", label: "Unitless", system: "unitless" },
  { code: 1, key: "inch", label: "Inch", system: "imperial", meters: 0.0254 },
  { code: 2, key: "foot", label: "Foot", system: "imperial", meters: 0.3048 },
  { code: 3, key: "mile", label: "Mile", system: "imperial", meters: 1609.344 },
  { code: 4, key: "millimeter", label: "Millimeter", system: "metric", meters: 0.001 },
  { code: 5, key: "centimeter", label: "Centimeter", system: "metric", meters: 0.01 },
  { code: 6, key: "meter", label: "Meter", system: "metric", meters: 1 },
  { code: 7, key: "kilometer", label: "Kilometer", system: "metric", meters: 1000 },
  { code: 8, key: "microinch", label: "Microinch", system: "imperial", meters: 2.54e-8 },
  { code: 9, key: "mil", label: "Mil", system: "imperial", meters: 0.0000254 },
  { code: 10, key: "yard", label: "Yard", system: "imperial", meters: 0.9144 },
  { code: 11, key: "angstrom", label: "Angstrom", system: "other", meters: 1e-10 },
  { code: 12, key: "nanometer", label: "Nanometer", system: "metric", meters: 1e-9 },
  { code: 13, key: "micron", label: "Micron", system: "other", meters: 1e-6 },
  { code: 14, key: "decimeter", label: "Decimeter", system: "metric", meters: 0.1 },
  { code: 15, key: "decameter", label: "Decameter", system: "metric", meters: 10 },
  { code: 16, key: "hectometer", label: "Hectometer", system: "metric", meters: 100 },
  { code: 17, key: "gigameter", label: "Gigameter", system: "metric", meters: 1e9 },
  { code: 18, key: "astro", label: "Astronomical Unit", system: "other", meters: 149597870700 },
  { code: 19, key: "lightyear", label: "Lightyear", system: "other", meters: 9.4607304725808e15 },
  { code: 20, key: "parsec", label: "Parsec", system: "other", meters: 3.085677581491367e16 },
  { code: 21, key: "us-survey-foot", label: "US Survey Foot", system: "imperial", meters: 1200 / 3937 },
  { code: 22, key: "us-survey-inch", label: "US Survey Inch", system: "imperial", meters: 100 / 3937 },
  { code: 23, key: "us-survey-yard", label: "US Survey Yard", system: "imperial", meters: 3600 / 3937 },
  { code: 24, key: "us-survey-mile", label: "US Survey Mile", system: "imperial", meters: 6336000 / 3937 },
];

export function getUnitDefinition(code?: number) {
  return UNIT_DEFINITIONS.find((entry) => entry.code === code) ?? UNIT_DEFINITIONS[0];
}

export function buildUnitInfo(header: {
  INSUNITS?: number;
  LUNITS?: number;
  LUPREC?: number;
  MEASUREMENT?: number;
}): UnitInfo {
  return {
    native: getUnitDefinition(header.INSUNITS),
    format: header.LUNITS,
    precision: header.LUPREC,
    measurementSystem: header.MEASUREMENT,
    availableUnits: UNIT_DEFINITIONS,
  };
}

export function convertUnitValue(
  value: number,
  fromCode: number,
  toCode: number,
  power = 1,
) {
  const from = getUnitDefinition(fromCode);
  const to = getUnitDefinition(toCode);
  if (!from.meters || !to.meters) {
    return value;
  }

  return value * (from.meters ** power) / (to.meters ** power);
}

export function formatUnitValue(value: number, precision = 3) {
  const fixed = Number(value.toFixed(precision));
  return fixed.toString();
}
