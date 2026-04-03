import type { Ref } from "react";
import type { BlockCatalogEntry } from "../cad/types";

interface BlockPanelProps {
  blocks: BlockCatalogEntry[];
  renderableObjectCounts: Record<string, number>;
  search: string;
  hiddenBlockNames: string[];
  isolatedBlockNames: string[] | null;
  searchInputRef?: Ref<HTMLInputElement>;
  onSearchChange: (value: string) => void;
  onToggleHidden: (name: string) => void;
  onIsolate: (name: string) => void;
  onClearIsolation: () => void;
  onJumpToInstance: (name: string) => void;
}

export function BlockPanel({
  blocks,
  renderableObjectCounts,
  search,
  hiddenBlockNames,
  isolatedBlockNames,
  searchInputRef,
  onSearchChange,
  onToggleHidden,
  onIsolate,
  onClearIsolation,
  onJumpToInstance,
}: BlockPanelProps) {
  const hidden = new Set(hiddenBlockNames);
  const isolated = isolatedBlockNames ? new Set(isolatedBlockNames) : null;
  const filtered = blocks.filter((block) =>
    block.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <section className="stack gap-s">
      <div className="section-heading">
        <h2>Blocks</h2>
        {isolated ? (
          <button className="text-button" type="button" onClick={onClearIsolation}>
            Clear solo
          </button>
        ) : null}
      </div>

      <input
        ref={searchInputRef}
        className="panel-input"
        type="search"
        placeholder="Search blocks"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
      />

      <div className="layer-list">
        {filtered.map((block, index) => {
          const renderableCount = renderableObjectCounts[block.name] ?? 0;
          const isActionable = renderableCount > 0;

          return (
            <details
              key={`${block.handle}:${block.name}:${index}`}
              className={`layer-row layer-row--stack ${
                isolated?.has(block.name) ? "layer-row--active" : ""
              }`}
            >
              <summary className="block-summary">
                <span className="layer-name">{block.name}</span>
                <span className="layer-count">{renderableCount}</span>
              </summary>
              <div className="block-actions">
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onJumpToInstance(block.name)}
                  disabled={!isActionable}
                  title={isActionable ? "Focus first rendered instance" : "No rendered geometry found"}
                >
                  Jump
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onIsolate(block.name)}
                  disabled={!isActionable}
                  title={isActionable ? "Show only this block" : "No rendered geometry found"}
                >
                  Solo
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onToggleHidden(block.name)}
                  disabled={!isActionable && !hidden.has(block.name)}
                  title={
                    isActionable || hidden.has(block.name)
                      ? undefined
                      : "No rendered geometry found"
                  }
                >
                  {hidden.has(block.name) ? "Show" : "Hide"}
                </button>
              </div>
              <div className="block-meta">
                <span>{block.instanceCount} inserts</span>
                <span>{renderableCount} rendered objects</span>
              </div>
              <div className="block-meta">
                <span>{block.sourceEntityCount} definition entities</span>
                <span>{block.attributeDefinitions.length} attributes</span>
              </div>
              {block.attributeDefinitions.length ? (
                <ul className="chip-list">
                  {block.attributeDefinitions.slice(0, 4).map((attribute, index) => (
                    <li key={`${block.handle}:${attribute.key}:${index}`} className="chip">
                      {attribute.label}
                    </li>
                  ))}
                </ul>
              ) : null}
            </details>
          );
        })}
      </div>
    </section>
  );
}
