import { useEffect, useRef } from "react";
import type { DocumentModel } from "../cad/types";
import {
  navigatorBlockInstanceNodeId,
  navigatorBlockSectionNodeId,
  navigatorCurrentSelectionNodeId,
  navigatorExtractedNodeId,
  navigatorTargetNodeId,
  navigatorViewportNodeId,
} from "./navigatorNodeIds";

export interface NavigatorSelectionContext {
  handle: string;
  sourceType: string;
  objectKind?: string;
  targetId: string;
  targetLabel: string;
  layer?: string;
  blockName?: string;
  notes: string[];
}

interface NavigatorPanelProps {
  document: DocumentModel | null;
  activeTargetId: string;
  activeReferenceHandle?: string | null;
  activeReferenceScope?: "block-instance" | "viewport" | null;
  activeNodeId?: string | null;
  revealNonce?: number;
  selectionContext?: NavigatorSelectionContext | null;
  onSelectTarget: (targetId: string) => void;
  onFocusHandle: (handle: string, preferredTargetId?: string) => void;
  onJumpToBlock: (name: string) => void;
}

function attributeSummary(fields: Array<{ label: string; value: string }>) {
  return fields
    .slice(0, 2)
    .map((field) => `${field.label}: ${field.value}`)
    .join(" • ");
}

function escapeSelectorValue(value: string) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }

  return value.replace(/["\\]/g, "\\$&");
}

function renderHandleChip(handle: string) {
  return <span className="tree-handle">{handle}</span>;
}

export function NavigatorPanel({
  document,
  activeTargetId,
  activeReferenceHandle,
  activeReferenceScope,
  activeNodeId,
  revealNonce,
  selectionContext,
  onSelectTarget,
  onFocusHandle,
  onJumpToBlock,
}: NavigatorPanelProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const revealFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!document) {
      return;
    }

    const container = containerRef.current;
    if (!container) {
      return;
    }
    const scrollContainer = container.closest(".app-panel--sidebar");
    if (!(scrollContainer instanceof HTMLElement)) {
      return;
    }

    const escapedNodeId = activeNodeId ? escapeSelectorValue(activeNodeId) : null;
    const escapedHandle = activeReferenceHandle ? escapeSelectorValue(activeReferenceHandle) : null;
    const selectors = activeNodeId
      ? [
          `[data-nav-node-id="${escapedNodeId}"]`,
          activeReferenceHandle
            ? `[data-nav-handle="${escapedHandle}"]`
            : null,
        ].filter((value): value is string => !!value)
      : activeReferenceHandle
        ? [
            activeReferenceScope
              ? `[data-nav-scope="${activeReferenceScope}"][data-nav-handle="${escapedHandle}"]`
              : null,
            `[data-nav-scope="block-instance"][data-nav-handle="${escapedHandle}"]`,
            `[data-nav-scope="viewport"][data-nav-handle="${escapedHandle}"]`,
            `[data-nav-scope="extracted"][data-nav-handle="${escapedHandle}"]`,
            `[data-nav-scope="current-selection"][data-nav-handle="${escapedHandle}"]`,
          ].filter((value): value is string => !!value)
        : [`[data-nav-node-id="${escapeSelectorValue(navigatorTargetNodeId(activeTargetId))}"]`];
    const target = selectors
      .map((selector) => container.querySelector<HTMLElement>(selector))
      .find((entry): entry is HTMLElement => entry != null);
    if (!target) {
      return;
    }

    let parent = target.parentElement;
    while (parent) {
      if (parent instanceof HTMLDetailsElement) {
        parent.open = true;
      }
      parent = parent.parentElement;
    }

    if (revealFrameRef.current != null) {
      window.cancelAnimationFrame(revealFrameRef.current);
    }

    revealFrameRef.current = window.requestAnimationFrame(() => {
      const containerRect = scrollContainer.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const currentScrollTop = scrollContainer.scrollTop;
      const targetOffsetTop = targetRect.top - containerRect.top + currentScrollTop;
      const desiredScrollTop =
        targetOffsetTop - scrollContainer.clientHeight * 0.32 + targetRect.height / 2;

      scrollContainer.scrollTo({
        top: Math.max(desiredScrollTop, 0),
        behavior: "auto",
      });
      revealFrameRef.current = null;
    });

    return () => {
      if (revealFrameRef.current != null) {
        window.cancelAnimationFrame(revealFrameRef.current);
        revealFrameRef.current = null;
      }
    };
  }, [activeNodeId, activeReferenceHandle, activeReferenceScope, activeTargetId, document?.id, revealNonce]);

  if (!document) {
    return null;
  }

  const blocksWithInstances = document.blockCatalog.filter((block) => block.instanceCount > 0);
  const extractedReferences = [
    ...document.features.titleBlocks.map((entry) => ({
      key: entry.id,
      kind: "title-block",
      label: `Title block · ${entry.name}`,
      handle: entry.id,
    })),
    ...document.features.bomTables.map((table) => ({
      key: table.id,
      kind: "table",
      label: `BOM · ${table.title}`,
      handle: table.sourceHandle ?? table.id,
    })),
    ...document.features.materialTables.map((table) => ({
      key: table.id,
      kind: "table",
      label: `Material · ${table.title}`,
      handle: table.sourceHandle ?? table.id,
    })),
    ...document.features.surfaceParameters.map((entry) => ({
      key: entry.id,
      kind: "surface",
      label: `Surface · ${entry.value}`,
      handle: entry.id,
    })),
    ...document.features.annotations.slice(0, 12).map((entry) => ({
      key: entry.id,
      kind: "annotation",
      label: `Annot · ${entry.text}`,
      handle: entry.sourceHandle,
    })),
  ];
  const describeLayout = (layout: DocumentModel["layouts"][number]) => {
    if (layout.scene.objects.length > 0 || layout.viewports.length > 0) {
      return `${layout.scene.objects.length} objects`;
    }

    if (layout.plot || layout.scene.bounds) {
      return "metadata only";
    }

    return "empty";
  };

  return (
    <section ref={containerRef} className="stack gap-s">
      <div className="section-heading">
        <h2>Navigator</h2>
        <span className="meta-pill">{document.layouts.length + 1} targets</span>
      </div>

      {selectionContext ? (
        <details
          className="tree-section"
          open={activeReferenceScope == null}
          data-nav-selection="current"
        >
          <summary className="tree-summary">Current selection</summary>
          <div className="tree-children">
            <button
              className="tree-link tree-link--context"
              type="button"
              data-nav-scope="current-selection"
              data-nav-handle={selectionContext.handle}
              data-nav-node-id={navigatorCurrentSelectionNodeId(selectionContext.handle)}
              onClick={() => onSelectTarget(selectionContext.targetId)}
            >
              <span>
                {selectionContext.sourceType}
                {selectionContext.objectKind ? ` · ${selectionContext.objectKind}` : ""}
              </span>
              {renderHandleChip(selectionContext.handle)}
            </button>
            <div className="tree-children">
              <button
                className={`tree-link tree-link--subtle ${
                  activeTargetId === selectionContext.targetId ? "tree-link--active" : ""
                }`}
                type="button"
                data-nav-target={selectionContext.targetId}
                data-nav-node-id={navigatorTargetNodeId(selectionContext.targetId)}
                onClick={() => onSelectTarget(selectionContext.targetId)}
              >
                <span>View · {selectionContext.targetLabel}</span>
              </button>
              {selectionContext.layer ? (
                <div className="tree-link tree-link--subtle tree-link--static">
                  <span>Layer · {selectionContext.layer}</span>
                </div>
              ) : null}
              {selectionContext.blockName ? (
                <button
                  className="tree-link tree-link--subtle"
                  type="button"
                  onClick={() => onJumpToBlock(selectionContext.blockName!)}
                >
                  <span>Block · {selectionContext.blockName}</span>
                </button>
              ) : null}
              {selectionContext.notes.map((note) => (
                <div key={note} className="tree-link tree-link--subtle tree-link--static">
                  <span>{note}</span>
                </div>
              ))}
            </div>
          </div>
        </details>
      ) : null}

      <details className="tree-section" open>
        <summary className="tree-summary">Document</summary>
        <div className="tree-children">
          <button
            className={`tree-link ${activeTargetId === "model" ? "tree-link--active" : ""}`}
            type="button"
            data-nav-target="model"
            data-nav-node-id={navigatorTargetNodeId("model")}
            onClick={() => onSelectTarget("model")}
          >
            Model space
          </button>

          <details className="tree-section" open>
            <summary className="tree-summary">Layouts</summary>
            <div className="tree-children">
              {document.layouts.map((layout) => (
                <div key={layout.id} className="tree-node">
                  <button
                    className={`tree-link ${
                      activeTargetId === layout.targetId ? "tree-link--active" : ""
                    }`}
                    type="button"
                    data-nav-target={layout.targetId}
                    data-nav-node-id={navigatorTargetNodeId(layout.targetId)}
                    onClick={() => onSelectTarget(layout.targetId)}
                    title={describeLayout(layout)}
                  >
                    {layout.name}
                    {layout.scene.objects.length === 0 && layout.viewports.length === 0
                      ? layout.plot || layout.scene.bounds
                        ? " · metadata"
                        : " · empty"
                      : ""}
                  </button>
                  {layout.viewports.length ? (
                    <div className="tree-children">
                      {layout.viewports.map((viewport) => (
                        <button
                          key={viewport.id}
                          className={`tree-link tree-link--subtle ${
                            activeNodeId === navigatorViewportNodeId(layout.targetId, viewport.id)
                              ? "tree-link--active"
                              : ""
                          }`}
                          type="button"
                          data-nav-scope="viewport"
                          data-nav-handle={viewport.id}
                          data-nav-node-id={navigatorViewportNodeId(layout.targetId, viewport.id)}
                          onClick={() => onFocusHandle(viewport.id, layout.targetId)}
                        >
                          <span>{viewport.name}</span>
                          {renderHandleChip(viewport.id)}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </details>

          <details className="tree-section" open>
            <summary className="tree-summary">Blocks</summary>
            <div className="tree-children">
              {blocksWithInstances.map((block) => (
                <details
                  key={`${block.handle}:${block.name}`}
                  className="tree-section"
                  data-nav-node-id={navigatorBlockSectionNodeId(block.name)}
                >
                  <summary className="tree-summary">
                    {block.name} <span className="tree-note">{block.instanceCount}</span>
                  </summary>
                  <div className="tree-children">
                    <button
                      className="tree-link"
                      type="button"
                      onClick={() => onJumpToBlock(block.name)}
                    >
                      Jump to first instance
                    </button>
                    {block.instances.slice(0, 8).map((instance, index) => (
                      <button
                        key={`${block.handle}:${instance.id}:${index}`}
                        className={`tree-link tree-link--subtle ${
                          activeNodeId ===
                          navigatorBlockInstanceNodeId(block.name, instance.layoutId, instance.id)
                            ? "tree-link--active"
                            : ""
                        }`}
                        type="button"
                        data-nav-scope="block-instance"
                        data-nav-handle={instance.id}
                        data-nav-node-id={navigatorBlockInstanceNodeId(
                          block.name,
                          instance.layoutId,
                          instance.id,
                        )}
                        onClick={() => onFocusHandle(instance.id, instance.layoutId)}
                      >
                        <span>
                          {instance.layoutId === "model" ? "Model" : instance.layoutId.replace(/^layout:/, "")}
                          {" · "}
                          {attributeSummary(instance.attributes) || `Insert ${index + 1}`}
                        </span>
                        {renderHandleChip(instance.id)}
                      </button>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          </details>

          <details className="tree-section" open={extractedReferences.length > 0}>
            <summary className="tree-summary">Extracted</summary>
            <div className="tree-children">
              {extractedReferences.map((entry) => (
                <button
                  key={entry.key}
                  className={`tree-link ${
                    activeNodeId === navigatorExtractedNodeId(entry.kind, entry.handle)
                      ? "tree-link--active"
                      : ""
                  }`}
                  type="button"
                  data-nav-scope="extracted"
                  data-nav-handle={entry.handle}
                  data-nav-node-id={navigatorExtractedNodeId(entry.kind, entry.handle)}
                  onClick={() => onFocusHandle(entry.handle)}
                >
                  <span>{entry.label}</span>
                  {renderHandleChip(entry.handle)}
                </button>
              ))}
            </div>
          </details>
        </div>
      </details>
    </section>
  );
}
