import JSZip from "jszip";

export interface ZipEntry {
  name: string;
  blob: Blob;
}

export async function buildZip(entries: ZipEntry[]): Promise<Blob> {
  const zip = new JSZip();
  const usedNames = new Set<string>();
  for (const entry of entries) {
    const name = uniqueName(entry.name, usedNames);
    usedNames.add(name);
    zip.file(name, entry.blob);
  }
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}

function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) return name;
  const dot = name.lastIndexOf(".");
  const stem = dot === -1 ? name : name.slice(0, dot);
  const ext = dot === -1 ? "" : name.slice(dot);
  let i = 2;
  while (used.has(`${stem}-${i}${ext}`)) i++;
  return `${stem}-${i}${ext}`;
}
