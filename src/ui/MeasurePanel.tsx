import type { Ref } from "react";
import { formatUnitValue, getUnitDefinition } from "../cad/units";
import type {
  MeasurePoint,
  MeasureResult,
  SceneObject,
  UnitInfo,
} from "../cad/types";

interface MeasurePanelProps {
  units: UnitInfo | null;
  displayUnitCode: number;
  selectedObject: SceneObject | null;
  measureMode: "inspect" | "pointDistance";
  objectMeasure: MeasureResult | null;
  pointMeasure: MeasureResult | null;
  measurePoints: MeasurePoint[];
  firstInputRef?: Ref<HTMLSelectElement>;
  onDisplayUnitChange: (code: number) => void;
  onMeasureModeChange: (mode: "inspect" | "pointDistance") => void;
  onClearSelection: () => void;
  onClearPoints: () => void;
}

export function MeasurePanel({
  units,
  displayUnitCode,
  selectedObject,
  measureMode,
  objectMeasure,
  pointMeasure,
  measurePoints,
  firstInputRef,
  onDisplayUnitChange,
  onMeasureModeChange,
  onClearSelection,
  onClearPoints,
}: MeasurePanelProps) {
  const activeMeasure = measureMode === "inspect" ? objectMeasure : pointMeasure;

  return (
    <section className="stack gap-s">
      <div className="section-heading">
        <h2>Measure</h2>
        <button
          className="text-button"
          type="button"
          onClick={measureMode === "inspect" ? onClearSelection : onClearPoints}
        >
          Clear
        </button>
      </div>

      <label className="stack gap-s">
        <span className="file-drop__hint">Display unit</span>
        <select
          ref={firstInputRef}
          className="panel-input"
          value={displayUnitCode}
          onChange={(event) => onDisplayUnitChange(Number(event.target.value))}
        >
          {(units?.availableUnits ?? []).map((unit) => (
            <option key={unit.code} value={unit.code}>
              {unit.label}
            </option>
          ))}
        </select>
      </label>

      <div className="chip-list">
        <button
          className={`chip chip--button ${measureMode === "inspect" ? "chip--active" : ""}`}
          type="button"
          onClick={() => onMeasureModeChange("inspect")}
        >
          Inspect
        </button>
        <button
          className={`chip chip--button ${measureMode === "pointDistance" ? "chip--active" : ""}`}
          type="button"
          onClick={() => onMeasureModeChange("pointDistance")}
        >
          2-point
        </button>
      </div>

      {measureMode === "inspect" ? (
        <p className="empty-copy">
          {selectedObject
            ? `Selected ${selectedObject.kind}.`
            : "Click an entity in the viewer to inspect and measure it."}
        </p>
      ) : (
        <p className="empty-copy">
          {measurePoints.length === 0
            ? "Click the first point in the viewer."
            : measurePoints.length === 1
              ? `First point: ${formatUnitValue(measurePoints[0].x)}, ${formatUnitValue(measurePoints[0].y)}. Click the second point.`
              : "Two points captured."}
        </p>
      )}

      {activeMeasure ? (
        <article className="debug-card">
          <h3>{activeMeasure.title}</h3>
          {activeMeasure.detail ? <p className="empty-copy">{activeMeasure.detail}</p> : null}
          <ul className="stat-list">
            {activeMeasure.values.map((value) => (
              <li key={value.label}>
                <span>{value.label}</span>
                <strong>
                  {formatUnitValue(value.value)}
                  {value.unitLabel ? ` ${value.unitLabel}` : ""}
                </strong>
              </li>
            ))}
          </ul>
        </article>
      ) : null}

      {units ? (
        <article className="debug-card">
          <h3>Units</h3>
          <ul className="stat-list">
            <li>
              <span>Native</span>
              <strong>{units.native.label}</strong>
            </li>
            <li>
              <span>Format</span>
              <strong>{units.format ?? "—"}</strong>
            </li>
            <li>
              <span>Precision</span>
              <strong>{units.precision ?? "—"}</strong>
            </li>
            <li>
              <span>Display</span>
              <strong>{getUnitDefinition(displayUnitCode).label}</strong>
            </li>
          </ul>
        </article>
      ) : null}
    </section>
  );
}
