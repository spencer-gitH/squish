import type { CompressedResult } from "./compress.js";
import { formatBytes } from "./compress.js";

export type ItemStatus = "queued" | "compressing" | "done" | "error";

export interface FileItem {
  id: string;
  file: File;
  status: ItemStatus;
  thumbnailUrl: string;
  result?: CompressedResult;
  error?: string;
}

export interface UIRefs {
  app: HTMLElement;
  fileList: HTMLUListElement;
  downloadZipBtn: HTMLButtonElement;
  clearBtn: HTMLButtonElement;
  dropzone: HTMLElement;
  fileInput: HTMLInputElement;
  targetSize: HTMLInputElement;
  targetUnit: HTMLSelectElement;
}

export function getRefs(): UIRefs {
  return {
    app: must<HTMLElement>(".app"),
    fileList: must<HTMLUListElement>("#file-list"),
    downloadZipBtn: must<HTMLButtonElement>("#download-zip-btn"),
    clearBtn: must<HTMLButtonElement>("#clear-btn"),
    dropzone: must<HTMLElement>("#dropzone"),
    fileInput: must<HTMLInputElement>("#file-input"),
    targetSize: must<HTMLInputElement>("#target-size"),
    targetUnit: must<HTMLSelectElement>("#target-unit"),
  };
}

export function readTargetBytes(refs: UIRefs): number {
  const raw = Number(refs.targetSize.value);
  if (!Number.isFinite(raw) || raw <= 0) return 100 * 1024;
  const multiplier = refs.targetUnit.value === "MB" ? 1024 * 1024 : 1024;
  return Math.round(raw * multiplier);
}

export function renderItem(item: FileItem): HTMLLIElement {
  const li = document.createElement("li");
  li.className = "file-row";
  li.dataset.id = item.id;
  li.dataset.state = item.status;

  const thumb = document.createElement("img");
  thumb.className = "thumb";
  thumb.src = item.thumbnailUrl;
  thumb.alt = "";
  li.appendChild(thumb);

  const body = document.createElement("div");
  body.className = "file-body";

  const name = document.createElement("div");
  name.className = "file-name";
  name.textContent = item.file.name;
  body.appendChild(name);

  const meta = document.createElement("div");
  meta.className = "file-meta";
  body.appendChild(meta);

  const status = document.createElement("div");
  status.className = "file-status";
  body.appendChild(status);

  li.appendChild(body);

  const actions = document.createElement("div");
  actions.className = "file-actions";
  li.appendChild(actions);

  updateRow(li, item);
  return li;
}

export function updateRow(li: HTMLLIElement, item: FileItem): void {
  li.dataset.state = item.status;
  const meta = li.querySelector(".file-meta") as HTMLDivElement;
  const status = li.querySelector(".file-status") as HTMLDivElement;
  const actions = li.querySelector(".file-actions") as HTMLDivElement;
  actions.replaceChildren();

  switch (item.status) {
    case "queued":
      status.textContent = "Queued";
      status.dataset.tone = "neutral";
      meta.textContent = formatBytes(item.file.size);
      break;
    case "compressing":
      status.textContent = "Compressing…";
      status.dataset.tone = "neutral";
      meta.textContent = formatBytes(item.file.size);
      break;
    case "done": {
      const r = item.result!;
      meta.textContent = `${formatBytes(r.originalSize)} → ${formatBytes(r.outputSize)} · ${r.width}×${r.height}`;
      if (r.status === "passthrough") {
        status.textContent = r.message ?? "Already under target";
        status.dataset.tone = "info";
      } else if (r.status === "warn-quality") {
        status.textContent = r.message ?? "Compressed with warning";
        status.dataset.tone = "warn";
      } else {
        status.textContent = "Done";
        status.dataset.tone = "ok";
      }
      const dl = document.createElement("button");
      dl.type = "button";
      dl.className = "btn btn-ghost btn-small";
      dl.innerHTML =
        '<svg class="btn-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>Download';
      dl.addEventListener("click", () => downloadBlob(r.blob, r.outputName));
      actions.appendChild(dl);
      break;
    }
    case "error":
      status.textContent = item.error ?? "Error";
      status.dataset.tone = "error";
      meta.textContent = formatBytes(item.file.size);
      break;
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function must<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`Missing required element: ${selector}`);
  return el as T;
}
