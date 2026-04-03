import { useMemo, useState } from "react";
import { getObjectBounds, mergeBounds } from "../cad/geometry/bounds";
import type {
  Diagnostics,
  DocumentModel,
  DrawingFeatures,
  EntityInventory,
  ExtractedField,
  ExtractedFeatureTable,
  Scene,
} from "../cad/types";

interface AnalysisRow {
  id: string;
  handle: string;
  type: string;
  value: string;
  tolerance: string;
  unit: string;
  location: string;
  standard: string;
  part: string;
  layer: string;
}

interface PartMetadataRow {
  id: string;
  handle: string;
  field: string;
  value: string;
  source: string;
}

function sortCounts(record: Record<string, number>) {
  return Object.entries(record).sort((left, right) => right[1] - left[1]);
}

function formatNumber(value: number | undefined) {
  if (value == null || !Number.isFinite(value)) {
    return "—";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(3);
}

function formatTableCellValue(value: string | undefined) {
  if (!value) {
    return "—";
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return "—";
  }

  if (!/[.,]/.test(trimmed)) {
    return value;
  }

  const normalized = trimmed.replace(/,/g, ".");
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) {
    return value;
  }

  return Number(normalized).toFixed(3);
}

function abbreviateUnit(label: string | undefined) {
  if (!label) {
    return "—";
  }

  const normalized = label.toLowerCase();
  if (normalized.includes("millimeter")) {
    return "mm";
  }
  if (normalized.includes("centimeter")) {
    return "cm";
  }
  if (normalized.includes("decimeter")) {
    return "dm";
  }
  if (normalized === "meter") {
    return "m";
  }
  if (normalized.includes("kilometer")) {
    return "km";
  }
  if (normalized.includes("inch")) {
    return "in";
  }
  if (normalized.includes("foot")) {
    return "ft";
  }
  if (normalized.includes("yard")) {
    return "yd";
  }
  if (normalized.includes("mile")) {
    return "mi";
  }

  return label;
}

function normalizeFieldKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function findPreferredField(fields: ExtractedField[], patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = fields.find((field) =>
      pattern.test(`${normalizeFieldKey(field.key)} ${normalizeFieldKey(field.label)}`),
    );
    if (match?.value) {
      return match.value;
    }
  }

  return undefined;
}

function resolvePartLabel(features: DrawingFeatures | null) {
  if (!features?.titleBlocks.length) {
    return "—";
  }

  const allFields = features.titleBlocks.flatMap((block) => block.fields);
  const partNumber = findPreferredField(allFields, [
    /part number/,
    /part no/,
    /drawing number/,
    /drawing no/,
    /customer code/,
  ]);
  const title = findPreferredField(allFields, [/title/, /description/, /name/]);

  if (partNumber && title && !title.includes(partNumber)) {
    return `${partNumber} · ${title}`;
  }

  return partNumber ?? title ?? features.titleBlocks[0]?.name ?? "—";
}

function normalizeAnalysisType(kind: string) {
  if (/diametric|diameter/i.test(kind)) {
    return "Diameter";
  }
  if (/radial|radius/i.test(kind)) {
    return "Radius";
  }
  if (/rotated|aligned|linear/i.test(kind)) {
    return "Linear";
  }
  if (/angular|angle/i.test(kind)) {
    return "Angular";
  }
  if (/arc/i.test(kind)) {
    return "Arc";
  }
  if (/surface/i.test(kind)) {
    return "Surface";
  }
  if (/tolerance|gd&t/i.test(kind)) {
    return "GD&T";
  }
  if (/fit/i.test(kind)) {
    return "Fit";
  }

  return kind;
}

function getAnalysisTypeTone(type: string) {
  const normalized = type.toLowerCase();
  if (normalized.includes("diameter")) {
    return "analysis-type--diameter";
  }
  if (normalized.includes("radius")) {
    return "analysis-type--radius";
  }
  if (normalized.includes("surface")) {
    return "analysis-type--surface";
  }
  if (normalized.includes("gd&t")) {
    return "analysis-type--gdt";
  }
  if (normalized.includes("linear") || normalized.includes("angular")) {
    return "analysis-type--linear";
  }

  return "analysis-type--generic";
}

function extractToleranceText(text: string, segments: string[] = []) {
  if (segments.length > 1) {
    return segments[0] || "—";
  }

  const fitMatch = text.match(/\b([A-Za-z]{1,2}\d+)\b/);
  if (fitMatch) {
    return fitMatch[1];
  }

  const plusMinusMatch = text.match(/±\s*[\d.,]+/);
  if (plusMinusMatch) {
    return plusMinusMatch[0];
  }

  const bilateralMatch = text.match(/[+-]\s*[\d.,]+\s*\/\s*[+-]?\s*[\d.,]+/);
  if (bilateralMatch) {
    return bilateralMatch[0].replace(/\s+/g, "");
  }

  const bracketMatch = text.match(/\(([^)]+)\)/);
  if (bracketMatch) {
    return bracketMatch[1];
  }

  return "—";
}

function inferStandard(type: string, tolerance: string, text: string) {
  const normalizedType = type.toLowerCase();
  const normalizedText = text.toLowerCase();
  if (normalizedType.includes("surface")) {
    return "ISO 1302";
  }
  if (normalizedType.includes("gd&t") || normalizedText.includes("datum")) {
    return "ISO 1101";
  }
  if (/\b[a-z]{1,2}\d+\b/i.test(tolerance)) {
    return "ISO 286-1";
  }
  if (
    normalizedType.includes("diameter") ||
    normalizedType.includes("radius") ||
    normalizedType.includes("linear") ||
    normalizedType.includes("angular") ||
    normalizedType.includes("arc")
  ) {
    return "ISO 129-1";
  }

  return "—";
}

function describeLocation(
  document: DocumentModel,
  handle: string,
) {
  const targets = [
    { id: "model", label: "Model space", scene: document.modelScene },
    ...document.layouts.map((layout) => ({
      id: layout.targetId,
      label: layout.name,
      scene: layout.scene,
    })),
  ];

  for (const target of targets) {
    const matchingBounds = target.scene.objects
      .filter((object) => object.sourceHandle === handle || object.id === handle)
      .map(getObjectBounds)
      .filter((bounds): bounds is NonNullable<Scene["bounds"]> => bounds != null);

    if (!matchingBounds.length || !target.scene.bounds) {
      continue;
    }

    const merged = mergeBounds(matchingBounds);
    if (!merged) {
      continue;
    }

    const centerX = (merged.minX + merged.maxX) / 2;
    const centerY = (merged.minY + merged.maxY) / 2;
    const sceneBounds = target.scene.bounds;
    const normalizedX = (centerX - sceneBounds.minX) / Math.max(sceneBounds.maxX - sceneBounds.minX, 1);
    const normalizedY = (sceneBounds.maxY - centerY) / Math.max(sceneBounds.maxY - sceneBounds.minY, 1);
    const horizontal =
      normalizedX < 0.33 ? "left" : normalizedX > 0.66 ? "right" : "middle";
    const vertical =
      normalizedY < 0.33 ? "top" : normalizedY > 0.66 ? "bottom" : "middle";
    const zone = vertical === "middle" && horizontal === "middle"
      ? "center"
      : `${vertical} ${horizontal}`;

    return target.label === "Model space" ? zone : `${target.label}, ${zone}`;
  }

  return "—";
}

function buildAnalysisRows(
  features: DrawingFeatures | null,
  document: DocumentModel | null,
) {
  if (!features || !document) {
    return [];
  }

  const unit = abbreviateUnit(document.units.native.label);
  const part = resolvePartLabel(features);
  const rows: AnalysisRow[] = [];

  for (const dimension of features.dimensions) {
    const type = normalizeAnalysisType(dimension.kind);
    const value = dimension.text || formatNumber(dimension.measurement);
    const tolerance = extractToleranceText(dimension.text);

    rows.push({
      id: `dimension:${dimension.id}`,
      handle: dimension.id,
      type,
      value: value || "—",
      tolerance,
      unit,
      location: describeLocation(document, dimension.id),
      standard: inferStandard(type, tolerance, value || ""),
      part,
      layer: dimension.layer || "—",
    });
  }

  for (const annotation of features.annotations) {
    if (annotation.sourceType === "DIMENSION") {
      continue;
    }

    const type = normalizeAnalysisType(annotation.kind);
    const value =
      annotation.segments.length > 1 ? annotation.segments.join(" | ") : annotation.text;
    const tolerance = extractToleranceText(annotation.text, annotation.segments);

    rows.push({
      id: annotation.id,
      handle: annotation.sourceHandle,
      type,
      value: value || "—",
      tolerance,
      unit: type === "Surface" ? "—" : unit,
      location: describeLocation(document, annotation.sourceHandle),
      standard: inferStandard(type, tolerance, annotation.text),
      part: annotation.blockName || part,
      layer: annotation.layer || "—",
    });
  }

  return rows;
}

function buildPartMetadataRows(features: DrawingFeatures | null) {
  if (!features) {
    return [];
  }

  const rows: PartMetadataRow[] = [];
  const preferredFieldPattern =
    /part|title|material|customer|drawing|code|weight|scale|revision|guide|approved|created/i;

  for (const block of features.titleBlocks) {
    for (const field of block.fields) {
      const name = `${field.label} ${field.key}`.trim();
      if (!preferredFieldPattern.test(name)) {
        continue;
      }

      rows.push({
        id: `${block.id}:${field.key}`,
        handle: block.id,
        field: field.label || field.key,
        value: field.value,
        source: block.name,
      });
    }
  }

  return rows;
}

function renderReferenceButton(options: {
  label: string;
  active?: boolean;
  onClick?: () => void;
}) {
  if (!options.onClick) {
    return options.label;
  }

  return (
    <button
      className={`interactive-button ${options.active ? "interactive-button--active" : ""}`}
      type="button"
      onClick={options.onClick}
    >
      {options.label}
    </button>
  );
}

function renderFeatureTable(
  table: ExtractedFeatureTable,
  options?: {
    activeReferenceHandle?: string | null;
    onFocusHandle?: (handle: string) => void;
  },
) {
  const focusHandle = table.sourceHandle ?? table.id;

  return (
    <article key={table.id} className="table-preview">
      <div className="table-preview__meta">
        <strong>
          {renderReferenceButton({
            label: table.title,
            active: options?.activeReferenceHandle === focusHandle,
            onClick: options?.onFocusHandle
              ? () => options.onFocusHandle?.(focusHandle)
              : undefined,
          })}
        </strong>
        <span className="meta-pill">{table.rows.length} rows</span>
      </div>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {table.headers.map((header, index) => (
                <th key={`${table.id}:header:${index}`}>{header || `Column ${index + 1}`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rowIndex) => (
              <tr key={`${table.id}:row:${rowIndex}`}>
                {table.headers.map((_, columnIndex) => (
                  <td key={`${table.id}:cell:${rowIndex}:${columnIndex}`}>
                    {formatTableCellValue(row[columnIndex])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

interface DebugPanelProps {
  inventory: EntityInventory | null;
  diagnostics: Diagnostics | null;
  features: DrawingFeatures | null;
  scene: Scene | null;
  document?: DocumentModel | null;
  activeTab?: "extracted" | "diagnostics";
  onTabChange?: (tab: "extracted" | "diagnostics") => void;
  activeReferenceHandle?: string | null;
  onFocusHandle?: (handle: string) => void;
  onJumpToBlock?: (name: string) => void;
}

export function DebugPanel({
  inventory,
  diagnostics,
  features,
  scene,
  document,
  activeTab: controlledActiveTab,
  onTabChange,
  activeReferenceHandle,
  onFocusHandle,
  onJumpToBlock,
}: DebugPanelProps) {
  const [uncontrolledActiveTab, setUncontrolledActiveTab] =
    useState<"extracted" | "diagnostics">("extracted");
  const [analysisSearch, setAnalysisSearch] = useState("");
  const activeTab = controlledActiveTab ?? uncontrolledActiveTab;
  const setActiveTab = (tab: "extracted" | "diagnostics") => {
    setUncontrolledActiveTab(tab);
    onTabChange?.(tab);
  };
  const width =
    features?.bounds != null ? features.bounds.maxX - features.bounds.minX : undefined;
  const height =
    features?.bounds != null ? features.bounds.maxY - features.bounds.minY : undefined;
  const analysisRows = useMemo(
    () => buildAnalysisRows(features, document ?? null),
    [features, document],
  );
  const filteredAnalysisRows = useMemo(() => {
    const query = analysisSearch.trim().toLowerCase();
    if (!query) {
      return analysisRows;
    }

    return analysisRows.filter((row) =>
      [
        row.type,
        row.value,
        row.tolerance,
        row.unit,
        row.location,
        row.standard,
        row.part,
        row.layer,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [analysisRows, analysisSearch]);
  const partMetadataRows = useMemo(() => buildPartMetadataRows(features), [features]);

  return (
    <section className="stack gap-m">
      <div className="section-heading">
        <h2>Diagnostics</h2>
        {inventory ? (
          <span className="meta-pill">{inventory.entitiesInspected} model-space entities</span>
        ) : null}
      </div>

      {!inventory || !diagnostics ? (
        <p className="empty-copy">
          Load a DWG to inspect entity types, unsupported geometry, layers, and block metadata.
        </p>
      ) : (
        <>
          <div className="tab-row" role="tablist" aria-label="Debug panel tabs">
            <button
              className={`tab-button ${activeTab === "extracted" ? "tab-button--active" : ""}`}
              type="button"
              onClick={() => setActiveTab("extracted")}
            >
              Extracted
            </button>
            <button
              className={`tab-button ${activeTab === "diagnostics" ? "tab-button--active" : ""}`}
              type="button"
              onClick={() => setActiveTab("diagnostics")}
            >
              Diagnostics
            </button>
          </div>

          {activeTab === "extracted" ? (
            <>
              <div className="debug-grid">
                <article className="debug-card">
                  <h3>Scene extents</h3>
                  <ul className="stat-list">
                    <li>
                      <span>Bounds</span>
                      <strong>
                        {features?.bounds
                          ? `${formatNumber(width)} × ${formatNumber(height)}`
                          : "—"}
                      </strong>
                    </li>
                    <li>
                      <span>Layers</span>
                      <strong>{features?.layers.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>Title blocks</span>
                      <strong>{features?.titleBlocks.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>Layouts</span>
                      <strong>{document?.layouts.length ?? 0}</strong>
                    </li>
                  </ul>
                </article>

                <article className="debug-card">
                  <h3>Derived features</h3>
                  <ul className="stat-list">
                    <li>
                      <span>Surface params</span>
                      <strong>{features?.surfaceParameters.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>Radii</span>
                      <strong>{features?.radii.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>Diameters</span>
                      <strong>{features?.diameters.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>Sections</span>
                      <strong>{features?.sections.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>Viewports</span>
                      <strong>
                        {document?.layouts.reduce(
                          (total, layout) => total + layout.viewports.length,
                          0,
                        ) ?? 0}
                      </strong>
                    </li>
                  </ul>
                </article>

                <article className="debug-card">
                  <h3>Reader model</h3>
                  <ul className="stat-list">
                    <li>
                      <span>Units</span>
                      <strong>{document?.units.native.label ?? "—"}</strong>
                    </li>
                    <li>
                      <span>Blocks</span>
                      <strong>{document?.blockCatalog.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>View table entries</span>
                      <strong>{document?.viewportTableEntries.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>Dimensions</span>
                      <strong>{features?.dimensions.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>GD&T / notes</span>
                      <strong>{features?.annotations.length ?? 0}</strong>
                    </li>
                  </ul>
                </article>
              </div>

              <article className="debug-card debug-card--analysis">
                <div className="analysis-toolbar">
                  <div>
                    <h3>Dimension / tolerance analysis</h3>
                    <p className="analysis-subtitle">
                      Compact review table with value, tolerance, unit, location, ISO hint, and part context.
                    </p>
                  </div>
                </div>
                <label className="visually-hidden" htmlFor="analysis-search">
                  Search analysis rows
                </label>
                <input
                  id="analysis-search"
                  className="panel-input"
                  type="search"
                  placeholder="Search type, value, location, standard, part..."
                  value={analysisSearch}
                  onChange={(event) => setAnalysisSearch(event.target.value)}
                />
                <div className="analysis-count">
                  {filteredAnalysisRows.length} / {analysisRows.length} extracted rows
                </div>
                <div className="table-scroll table-scroll--analysis">
                  <table className="data-table analysis-table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Value</th>
                        <th>Tolerance</th>
                        <th>Unit</th>
                        <th>Location</th>
                        <th>Standard</th>
                        <th>Part</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAnalysisRows.map((row) => (
                        <tr
                          key={row.id}
                          className={
                            activeReferenceHandle === row.handle ? "analysis-row--active" : ""
                          }
                        >
                          <td>
                            <span className={`analysis-type ${getAnalysisTypeTone(row.type)}`}>
                              {row.type}
                            </span>
                          </td>
                          <td className="analysis-cell--value">
                            {renderReferenceButton({
                              label: row.value,
                              active: activeReferenceHandle === row.handle,
                              onClick: onFocusHandle ? () => onFocusHandle(row.handle) : undefined,
                            })}
                          </td>
                          <td className="analysis-mono">{row.tolerance}</td>
                          <td>{row.unit}</td>
                          <td>
                            <div className="analysis-location">
                              <span>{row.location}</span>
                              {row.layer !== "—" ? (
                                <span className="analysis-muted">Layer · {row.layer}</span>
                              ) : null}
                            </div>
                          </td>
                          <td>{row.standard}</td>
                          <td className="analysis-part">{row.part}</td>
                        </tr>
                      ))}
                      {filteredAnalysisRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="analysis-empty">
                            No extracted rows matched the current filter.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </article>

              {partMetadataRows.length ? (
                <article className="debug-card">
                  <h3>Part metadata</h3>
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Field</th>
                          <th>Value</th>
                          <th>Source</th>
                        </tr>
                      </thead>
                      <tbody>
                        {partMetadataRows.map((row) => (
                          <tr key={row.id}>
                            <td>{row.field}</td>
                            <td>
                              {renderReferenceButton({
                                label: row.value,
                                active: activeReferenceHandle === row.handle,
                                onClick: onFocusHandle ? () => onFocusHandle(row.handle) : undefined,
                              })}
                            </td>
                            <td>{row.source}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              ) : null}

              {features?.surfaceParameters.length ? (
                <article className="debug-card">
                  <h3>Surface parameters</h3>
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Value</th>
                          <th>Block</th>
                          <th>Layer</th>
                        </tr>
                      </thead>
                      <tbody>
                        {features.surfaceParameters.map((entry) => (
                          <tr key={entry.id}>
                            <td>
                              {renderReferenceButton({
                                label: entry.value,
                                active: activeReferenceHandle === entry.id,
                                onClick: onFocusHandle ? () => onFocusHandle(entry.id) : undefined,
                              })}
                            </td>
                            <td>
                              {entry.blockName
                                ? renderReferenceButton({
                                    label: entry.blockName,
                                    onClick: onJumpToBlock
                                      ? () => onJumpToBlock(entry.blockName!)
                                      : undefined,
                                  })
                                : "—"}
                            </td>
                            <td>{entry.layer || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              ) : null}

              {features?.materialTables.length ? (
                <article className="debug-card">
                  <h3>Material / title tables</h3>
                  <div className="stack gap-s">
                    {features.materialTables.map((table) =>
                      renderFeatureTable(table, {
                        activeReferenceHandle,
                        onFocusHandle,
                      }),
                    )}
                  </div>
                </article>
              ) : null}

              {features?.bomTables.length ? (
                <article className="debug-card">
                  <h3>Parts / BOM tables</h3>
                  <div className="stack gap-s">
                    {features.bomTables.map((table) =>
                      renderFeatureTable(table, {
                        activeReferenceHandle,
                        onFocusHandle,
                      }),
                    )}
                  </div>
                </article>
              ) : null}

              {features?.sections.length ? (
                <article className="debug-card">
                  <h3>Sections</h3>
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Source</th>
                          <th>Layer</th>
                          <th>Points</th>
                        </tr>
                      </thead>
                      <tbody>
                        {features.sections.map((section) => (
                          <tr key={section.id}>
                            <td>
                              {renderReferenceButton({
                                label: section.name,
                                active: activeReferenceHandle === section.id,
                                onClick: onFocusHandle ? () => onFocusHandle(section.id) : undefined,
                              })}
                            </td>
                            <td>{section.sourceType}</td>
                            <td>{section.layer || "—"}</td>
                            <td>{section.pointCount ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              ) : null}
            </>
          ) : (
            <>
              <div className="debug-grid">
                <article className="debug-card">
                  <h3>Top entity types</h3>
                  <ul className="stat-list">
                    {inventory.entityCounts.slice(0, 8).map((entry) => (
                      <li key={entry.type}>
                        <span>{entry.type}</span>
                        <strong>{entry.count}</strong>
                      </li>
                    ))}
                  </ul>
                </article>

                <article className="debug-card">
                  <h3>Unsupported</h3>
                  {sortCounts(diagnostics.unsupportedCounts).length > 0 ? (
                    <ul className="stat-list">
                      {sortCounts(diagnostics.unsupportedCounts).map(([type, count]) => (
                        <li key={type}>
                          <span>{type}</span>
                          <strong>{count}</strong>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="empty-copy">All encountered entity types were rendered.</p>
                  )}
                </article>

                <article className="debug-card">
                  <h3>Scene facts</h3>
                  <ul className="stat-list">
                    <li>
                      <span>Layers</span>
                      <strong>{scene?.layers.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>Blocks</span>
                      <strong>{scene?.blocks.length ?? 0}</strong>
                    </li>
                    <li>
                      <span>Scene objects</span>
                      <strong>{scene?.objects.length ?? 0}</strong>
                    </li>
                  </ul>
                </article>
              </div>

              {diagnostics.parseWarnings.length > 0 || diagnostics.renderWarnings.length > 0 ? (
                <article className="debug-card">
                  <h3>Warnings</h3>
                  <ul className="warning-list">
                    {diagnostics.parseWarnings.map((warning, index) => (
                      <li key={`parse:${index}:${warning}`}>{warning}</li>
                    ))}
                    {diagnostics.renderWarnings.map((warning, index) => (
                      <li key={`render:${index}:${warning}`}>{warning}</li>
                    ))}
                  </ul>
                </article>
              ) : null}

              <article className="debug-card">
                <h3>Samples</h3>
                <div className="sample-stack">
                  {inventory.topEntityTypes.map((type) => (
                    <details key={type} className="sample-disclosure">
                      <summary>{type}</summary>
                      <pre>{JSON.stringify(inventory.samplesByType[type] ?? [], null, 2)}</pre>
                    </details>
                  ))}
                  {Object.keys(diagnostics.unsupportedSamples).map((type) => (
                    <details key={`unsupported:${type}`} className="sample-disclosure">
                      <summary>Unsupported: {type}</summary>
                      <pre>
                        {JSON.stringify(diagnostics.unsupportedSamples[type] ?? [], null, 2)}
                      </pre>
                    </details>
                  ))}
                </div>
              </article>
            </>
          )}
        </>
      )}
    </section>
  );
}
