import type { Ref } from "react";
import type { LayerStatePreset, SceneLayer } from "../cad/types";

interface LayerPanelProps {
  layers: SceneLayer[];
  visibleLayerNames: string[];
  search: string;
  layerStateName: string;
  presets: LayerStatePreset[];
  searchInputRef?: Ref<HTMLInputElement>;
  onToggleLayer: (name: string) => void;
  onShowOnlyLayer: (name: string) => void;
  onShowAllLayers: () => void;
  onSearchChange: (value: string) => void;
  onLayerStateNameChange: (value: string) => void;
  onSavePreset: () => void;
  onApplyPreset: (id: string) => void;
  onDeletePreset: (id: string) => void;
}

export function LayerPanel({
  layers,
  visibleLayerNames,
  search,
  layerStateName,
  presets,
  searchInputRef,
  onToggleLayer,
  onShowOnlyLayer,
  onShowAllLayers,
  onSearchChange,
  onLayerStateNameChange,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
}: LayerPanelProps) {
  if (layers.length === 0) {
    return null;
  }

  const visible = new Set(visibleLayerNames);
  const filtered = layers.filter((layer) =>
    layer.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <section className="stack gap-s">
      <div className="section-heading">
        <h2>Layers</h2>
        <button className="text-button" type="button" onClick={onShowAllLayers}>
          Show all
        </button>
      </div>

      <input
        ref={searchInputRef}
        className="panel-input"
        type="search"
        placeholder="Search layers"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
      />

      <div className="inline-form">
        <input
          className="panel-input"
          type="text"
          placeholder="Save layer state"
          value={layerStateName}
          onChange={(event) => onLayerStateNameChange(event.target.value)}
        />
        <button className="secondary-button" type="button" onClick={onSavePreset}>
          Save
        </button>
      </div>

      {presets.length ? (
        <div className="chip-list">
          {presets.map((preset) => (
            <span key={preset.id} className="chip chip--wide">
              <button className="text-button" type="button" onClick={() => onApplyPreset(preset.id)}>
                {preset.name}
              </button>
              <button className="text-button" type="button" onClick={() => onDeletePreset(preset.id)}>
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <div className="layer-list">
        {filtered.map((layer) => {
          const isVisible = visible.has(layer.name);
          return (
            <div className="layer-row" key={layer.name}>
              <label className="layer-label">
                <input
                  checked={isVisible}
                  type="checkbox"
                  onChange={() => onToggleLayer(layer.name)}
                />
                <span
                  className="layer-swatch"
                  style={{ backgroundColor: layer.color ?? "#d8d1c2" }}
                />
                <span className="layer-name">{layer.name}</span>
              </label>
              <div className="layer-actions">
                <span className="layer-count">{layer.entityCount}</span>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onShowOnlyLayer(layer.name)}
                >
                  Solo
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
