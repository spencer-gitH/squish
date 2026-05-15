import { compressFile } from "./compress.js";
import { buildZip } from "./zip.js";
import {
  downloadBlob,
  getRefs,
  readTargetBytes,
  renderItem,
  updateRow,
  type FileItem,
  type UIRefs,
} from "./ui.js";

const refs = getRefs();
const items = new Map<string, FileItem>();
const rows = new Map<string, HTMLLIElement>();
let idCounter = 0;

wireDropzone(refs);
wireFileInput(refs);
wireButtons(refs);

function wireDropzone(refs: UIRefs): void {
  const dz = refs.dropzone;
  ["dragenter", "dragover"].forEach((ev) =>
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.add("is-dragging");
    })
  );
  ["dragleave", "drop"].forEach((ev) =>
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.remove("is-dragging");
    })
  );
  dz.addEventListener("drop", (e) => {
    const dt = (e as DragEvent).dataTransfer;
    if (!dt?.files?.length) return;
    addFiles(Array.from(dt.files));
  });
}

function wireFileInput(refs: UIRefs): void {
  refs.fileInput.addEventListener("change", () => {
    const files = refs.fileInput.files;
    if (!files?.length) return;
    addFiles(Array.from(files));
    refs.fileInput.value = "";
  });
}

function wireButtons(refs: UIRefs): void {
  refs.clearBtn.addEventListener("click", () => {
    for (const item of items.values()) URL.revokeObjectURL(item.thumbnailUrl);
    items.clear();
    rows.clear();
    refs.fileList.replaceChildren();
    updateGlobalButtons();
  });

  refs.downloadZipBtn.addEventListener("click", async () => {
    const entries = [...items.values()]
      .filter((i) => i.status === "done" && i.result)
      .map((i) => ({ name: i.result!.outputName, blob: i.result!.blob }));
    if (!entries.length) return;
    refs.downloadZipBtn.disabled = true;
    const original = refs.downloadZipBtn.textContent;
    refs.downloadZipBtn.textContent = "Zipping…";
    try {
      const zip = await buildZip(entries);
      downloadBlob(zip, "compressed-images.zip");
    } finally {
      refs.downloadZipBtn.textContent = original;
      updateGlobalButtons();
    }
  });
}

function addFiles(files: File[]): void {
  const accepted = files.filter(isLikelyImage);
  for (const file of accepted) {
    const id = `f${++idCounter}`;
    const item: FileItem = {
      id,
      file,
      status: "queued",
      thumbnailUrl: URL.createObjectURL(file),
    };
    items.set(id, item);
    const row = renderItem(item);
    rows.set(id, row);
    refs.fileList.appendChild(row);
    void processItem(id);
  }
  updateGlobalButtons();
}

function isLikelyImage(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  return /\.(heic|heif)$/i.test(file.name);
}

async function processItem(id: string): Promise<void> {
  const item = items.get(id);
  const row = rows.get(id);
  if (!item || !row) return;
  item.status = "compressing";
  updateRow(row, item);
  try {
    const targetBytes = readTargetBytes(refs);
    const result = await compressFile(item.file, targetBytes);
    item.result = result;
    item.status = "done";
  } catch (err) {
    item.status = "error";
    item.error = err instanceof Error ? err.message : String(err);
  }
  updateRow(row, item);
  updateGlobalButtons();
}

function updateGlobalButtons(): void {
  const anyItems = items.size > 0;
  const anyDone = [...items.values()].some((i) => i.status === "done");
  refs.clearBtn.disabled = !anyItems;
  refs.downloadZipBtn.disabled = !anyDone;
  refs.app.dataset.hasFiles = anyItems ? "true" : "false";
}
