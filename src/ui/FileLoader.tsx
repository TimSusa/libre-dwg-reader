import { useId } from "react";

interface FileLoaderProps {
  loading: boolean;
  error: string | null;
  fileName: string;
  onSelectFile: (file: File) => void | Promise<void>;
  onExportSvg?: () => void;
}

export function FileLoader({
  loading,
  error,
  fileName,
  onSelectFile,
  onExportSvg,
}: FileLoaderProps) {
  const inputId = useId();

  return (
    <section className="stack gap-m">
      <label className="file-drop" htmlFor={inputId}>
        <span className="file-drop__kicker">Local input</span>
        <strong>{loading ? "Parsing DWG..." : "Choose a DWG file"}</strong>
        <span className="file-drop__hint">
          Browser-only workflow. No upload, no server roundtrip.
        </span>
      </label>
      <input
        id={inputId}
        className="visually-hidden"
        type="file"
        accept=".dwg"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void onSelectFile(file);
          }
        }}
      />

      <div className="meta-row">
        <span className="meta-pill">{fileName || "No file selected"}</span>
        {onExportSvg ? (
          <button className="secondary-button" type="button" onClick={onExportSvg}>
            Export SVG
          </button>
        ) : null}
      </div>

      {error ? <p className="error-callout">{error}</p> : null}
    </section>
  );
}
