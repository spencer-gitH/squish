import imageCompression from "browser-image-compression";
import heic2any from "heic2any";

export type CompressStatus = "ok" | "passthrough" | "warn-quality" | "error";

export interface CompressedResult {
  blob: Blob;
  outputName: string;
  outputType: string;
  originalSize: number;
  outputSize: number;
  width: number;
  height: number;
  status: CompressStatus;
  message?: string;
}

const HEIC_EXT = /\.(heic|heif)$/i;
const QUALITY_FLOOR_RATIO = 1.5;

export async function compressFile(file: File, targetBytes: number): Promise<CompressedResult> {
  const originalSize = file.size;
  const originalName = file.name;

  let working: Blob = file;
  let workingType = file.type || guessMimeFromName(originalName);

  if (workingType === "image/heic" || workingType === "image/heif" || HEIC_EXT.test(originalName)) {
    const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
    working = Array.isArray(converted) ? converted[0] : converted;
    workingType = "image/jpeg";
  }

  if (working.size <= targetBytes && working === (file as Blob)) {
    const dims = await readDimensions(working);
    return {
      blob: working,
      outputName: originalName,
      outputType: workingType,
      originalSize,
      outputSize: working.size,
      width: dims.width,
      height: dims.height,
      status: "passthrough",
      message: "Already under target — passed through without re-encoding.",
    };
  }

  const isPng = workingType === "image/png";
  const hasAlpha = isPng ? await pngHasTransparency(working) : false;
  const convertToJpeg = isPng && !hasAlpha;

  const targetMB = targetBytes / 1024 / 1024;
  const intoFile = blobToFile(working, replaceExt(originalName, mimeToExt(workingType)));

  const compressed = await imageCompression(intoFile, {
    maxSizeMB: targetMB,
    useWebWorker: true,
    initialQuality: 0.85,
    fileType: convertToJpeg ? "image/jpeg" : workingType || undefined,
    alwaysKeepResolution: false,
    libURL: undefined,
  });

  const outBlob: Blob = compressed;
  const outType = compressed.type || (convertToJpeg ? "image/jpeg" : workingType);
  const outExt = mimeToExt(outType);
  const outputName = buildOutputName(originalName, outExt);
  const dims = await readDimensions(outBlob);

  let status: CompressStatus = "ok";
  let message: string | undefined;
  if (outBlob.size > targetBytes * QUALITY_FLOOR_RATIO) {
    status = "warn-quality";
    message = `Couldn't reach target (${formatBytes(targetBytes)}). Best achievable: ${formatBytes(outBlob.size)}.`;
  } else if (outBlob.size > targetBytes) {
    status = "warn-quality";
    message = `Slightly over target — ${formatBytes(outBlob.size)} vs ${formatBytes(targetBytes)}.`;
  }

  return {
    blob: outBlob,
    outputName,
    outputType: outType,
    originalSize,
    outputSize: outBlob.size,
    width: dims.width,
    height: dims.height,
    status,
    message,
  };
}

function guessMimeFromName(name: string): string {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "heic":
      return "image/heic";
    case "heif":
      return "image/heif";
    default:
      return "application/octet-stream";
  }
}

function mimeToExt(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    default:
      return "bin";
  }
}

function replaceExt(name: string, ext: string): string {
  const dot = name.lastIndexOf(".");
  const stem = dot === -1 ? name : name.slice(0, dot);
  return `${stem}.${ext}`;
}

function buildOutputName(originalName: string, ext: string): string {
  const dot = originalName.lastIndexOf(".");
  const stem = dot === -1 ? originalName : originalName.slice(0, dot);
  return `${stem}.compressed.${ext}`;
}

function blobToFile(blob: Blob, name: string): File {
  if (blob instanceof File) return blob;
  return new File([blob], name, { type: blob.type });
}

async function readDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    return { width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image for dimensions"));
    img.src = src;
  });
}

async function pngHasTransparency(blob: Blob): Promise<boolean> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const sample = Math.min(256, Math.max(img.naturalWidth, img.naturalHeight));
    const scale = sample / Math.max(img.naturalWidth, img.naturalHeight);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 255) return true;
    }
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
