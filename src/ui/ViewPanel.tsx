import type { Ref } from "react";
import type { LayoutInfo, PlotInfo, SavedView, Scene } from "../cad/types";

interface ViewPanelProps {
  activeTargetId: string;
  modelScene: Scene | null;
  layouts: LayoutInfo[];
  savedViews: SavedView[];
  nameDraft: string;
  inputRef?: Ref<HTMLInputElement>;
  onNameDraftChange: (value: string) => void;
  onSelectTarget: (targetId: string) => void;
  onSaveCurrentView: () => void;
  onApplySavedView: (id: string) => void;
  onUpdateSavedView: (id: string) => void;
  onDeleteSavedView: (id: string) => void;
  onBackToLastView: () => void;
}

function formatNumber(value?: number) {
  if (value == null || !Number.isFinite(value)) {
    return "—";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(3);
}

function formatBounds(scene: Scene | null) {
  if (!scene?.bounds) {
    return "—";
  }

  const width = scene.bounds.maxX - scene.bounds.minX;
  const height = scene.bounds.maxY - scene.bounds.minY;
  return `${formatNumber(width)} × ${formatNumber(height)}`;
}

function layoutStatus(layout: LayoutInfo) {
  if (layout.scene.objects.length > 0 || layout.viewports.length > 0) {
    return `${layout.scene.objects.length} objects · ${layout.viewports.length} viewports`;
  }

  if (layout.plot || layout.scene.bounds) {
    return "metadata only";
  }

  return "empty";
}

function plotSummary(plot?: PlotInfo) {
  if (!plot) {
    return "No plot metadata";
  }

  if (plot.paperWidth != null && plot.paperHeight != null) {
    return `${formatNumber(plot.paperWidth)} × ${formatNumber(plot.paperHeight)} paper`;
  }

  return plot.paperSize || plot.pageSetupName || plot.configName || "Plot metadata";
}

export function ViewPanel({
  activeTargetId,
  modelScene,
  layouts,
  savedViews,
  nameDraft,
  inputRef,
  onNameDraftChange,
  onSelectTarget,
  onSaveCurrentView,
  onApplySavedView,
  onUpdateSavedView,
  onDeleteSavedView,
  onBackToLastView,
}: ViewPanelProps) {
  return (
    <section className="stack gap-s">
      <div className="section-heading">
        <h2>Views</h2>
        <button className="text-button" type="button" onClick={onBackToLastView}>
          Back
        </button>
      </div>

      <div className="stack gap-s">
        <div className="chip-list">
          <button
            className={`chip chip--button ${activeTargetId === "model" ? "chip--active" : ""}`}
            type="button"
            onClick={() => onSelectTarget("model")}
          >
            Model
          </button>
          {layouts.map((layout) => (
            <button
              key={layout.id}
              className={`chip chip--button ${
                activeTargetId === layout.targetId ? "chip--active" : ""
              }`}
              type="button"
              onClick={() => onSelectTarget(layout.targetId)}
              title={layoutStatus(layout)}
            >
              {layout.name}
              {layout.scene.objects.length === 0 && layout.viewports.length === 0
                ? layout.plot || layout.scene.bounds
                  ? " · metadata"
                  : " · empty"
                : ""}
            </button>
          ))}
        </div>

        <div className="layer-list">
          <div
            className={`layer-row layer-row--stack ${
              activeTargetId === "model" ? "layer-row--active" : ""
            }`}
          >
            <div className="block-summary">
              <span className="layer-name">Model space</span>
              <span className="meta-pill">primary</span>
            </div>
            <div className="block-meta">
              <span>{modelScene?.objects.length ?? 0} scene objects</span>
              <span>{formatBounds(modelScene)}</span>
            </div>
            <button className="text-button" type="button" onClick={() => onSelectTarget("model")}>
              Open
            </button>
          </div>

          {layouts.map((layout) => (
            <div
              key={`${layout.id}:card`}
              className={`layer-row layer-row--stack ${
                activeTargetId === layout.targetId ? "layer-row--active" : ""
              }`}
            >
              <div className="block-summary">
                <span className="layer-name">{layout.name}</span>
                <span className="meta-pill">{layoutStatus(layout)}</span>
              </div>
              <div className="block-meta">
                <span>{layout.viewports.length} viewports</span>
                <span>{formatBounds(layout.scene)}</span>
              </div>
              <div className="block-meta">
                <span>{plotSummary(layout.plot)}</span>
                <span>{layout.plot?.pageSetupName || layout.plot?.configName || "—"}</span>
              </div>
              <button
                className="text-button"
                type="button"
                onClick={() => onSelectTarget(layout.targetId)}
              >
                Open
              </button>
            </div>
          ))}
        </div>

        <div className="inline-form">
          <input
            ref={inputRef}
            className="panel-input"
            type="text"
            placeholder="Save current view"
            value={nameDraft}
            onChange={(event) => onNameDraftChange(event.target.value)}
          />
          <button className="secondary-button" type="button" onClick={onSaveCurrentView}>
            Save
          </button>
        </div>
      </div>

      <div className="layer-list">
        {savedViews.map((view) => (
          <div key={view.id} className="layer-row layer-row--stack">
            <div className="block-summary">
              <span className="layer-name">{view.name}</span>
              <span className="meta-pill">{view.targetId === "model" ? "Model" : "Layout"}</span>
            </div>
            <div className="block-actions">
              <button className="text-button" type="button" onClick={() => onApplySavedView(view.id)}>
                Apply
              </button>
              <button className="text-button" type="button" onClick={() => onUpdateSavedView(view.id)}>
                Update
              </button>
              <button className="text-button" type="button" onClick={() => onDeleteSavedView(view.id)}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
