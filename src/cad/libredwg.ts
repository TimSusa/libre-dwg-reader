import type { LibreDwgEx } from "@mlightcad/libredwg-web";

let libredwgPromise: Promise<LibreDwgEx> | null = null;

interface DwgReadResult {
  data: number | undefined;
  error: number;
}

function createTemporaryDwgName() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `tmp-${crypto.randomUUID()}.dwg`;
  }

  return `tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.dwg`;
}

async function validateWasmAsset(url: string) {
  try {
    const response = await fetch(url, { method: "HEAD" });
    if (response.ok) {
      return;
    }
  } catch {
    // Fall through to GET validation below.
  }

  const response = await fetch(url, { method: "GET" });
  if (!response.ok) {
    throw new Error(
      `Missing wasm asset at ${url}. Run npm install again so postinstall can copy libredwg-web.wasm into public/.`,
    );
  }
}

export async function getLibreDwg() {
  if (libredwgPromise) {
    return libredwgPromise;
  }

  libredwgPromise = (async () => {
    const baseUrl = import.meta.env.BASE_URL.replace(/\/$/, "");
    const wasmUrl = `${import.meta.env.BASE_URL}libredwg-web.wasm`;
    await validateWasmAsset(wasmUrl);
    const { LibreDwg } = await import("@mlightcad/libredwg-web");
    return LibreDwg.create(baseUrl);
  })();

  return libredwgPromise;
}

export function readDwgData(libredwg: LibreDwgEx, buffer: ArrayBuffer): DwgReadResult {
  const fileName = createTemporaryDwgName();
  libredwg.FS.writeFile(fileName, new Uint8Array(buffer));

  try {
    const result = libredwg.dwg_read_file(fileName) as DwgReadResult;
    return {
      data: result?.data,
      error: result?.error ?? 0,
    };
  } finally {
    try {
      libredwg.FS.unlink(fileName);
    } catch {
      // Ignore best-effort cleanup failures for the in-memory temporary file.
    }
  }
}
