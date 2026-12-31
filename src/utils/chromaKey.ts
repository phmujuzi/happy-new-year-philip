export type PoseKey = 'front' | 'back' | 'side' | 'pop' | 'pump' | 'party';

export interface PoseAsset {
  key: PoseKey;
  src: string;
  canvas: HTMLCanvasElement;
  dataUrl: string;
  /** Cropped sprite width in pixels */
  width: number;
  /** Cropped sprite height in pixels */
  height: number;
  /** Ratio of cropped height to the reference 'front' pose height (preserves identical head/torso scale) */
  relativeHeight: number;
  /** Normalized X (0..1) of the character's torso/head center inside the cropped sprite */
  anchorX: number;
  /** Normalized position of the golden pin tip inside cropped 'pop' sprite */
  pinTipX: number;
  pinTipY: number;
  /** Normalized Y (0..1) where the rigid head/face region ends (prevents face tearing during mesh-warp) */
  headEndY: number;
  /** Aspect ratio (width / height) of cropped sprite */
  aspect: number;
}

export const POSE_SOURCES: Record<PoseKey, string> = {
  front: '/assets/aistudio/idle_b7ec08ad.jpeg',
  back: '/assets/aistudio/back_d1274ecc.jpeg',
  side: '/assets/aistudio/walk_9a8ea2be.jpeg',
  pop: '/assets/aistudio/pop_c96f044f.jpeg',
  pump: '/assets/aistudio/pump_81e1facd.jpeg',
  party: '/assets/aistudio/party_e4a5df99.jpeg',
};

const WORK_HEIGHT = 1152;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => resolve(img))
          .catch(() => resolve(img));
      } else {
        resolve(img);
      }
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function sampleCornerGreen(data: Uint8ClampedArray, w: number, h: number): [number, number, number] {
  const coords = [
    [6, 6],
    [w - 7, 6],
    [6, h - 7],
    [w - 7, h - 7],
    [Math.floor(w * 0.5), 6],
    [6, Math.floor(h * 0.5)],
    [w - 7, Math.floor(h * 0.5)],
  ];
  let rs = 0;
  let gs = 0;
  let bs = 0;
  let count = 0;
  for (const [cx, cy] of coords) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = clamp(cx + dx, 0, w - 1);
        const y = clamp(cy + dy, 0, h - 1);
        const i = (y * w + x) * 4;
        rs += data[i];
        gs += data[i + 1];
        bs += data[i + 2];
        count++;
      }
    }
  }
  return [rs / count, gs / count, bs / count];
}

/**
 * Multi-pass chroma keyer tuned for neon green backgrounds on 3D character art:
 * - Preserves red jersey, brown skin, gold chain/watch/pin/pump, black pants & white stripes.
 * - Eliminates green spill and 1-2px JPEG compression halos around hair, fingers, and slides.
 */
function removeGreenScreen(img: HTMLImageElement, key: PoseKey): Omit<PoseAsset, 'relativeHeight'> {
  const aspectOrig = img.naturalWidth / Math.max(1, img.naturalHeight);
  const w = Math.round(WORK_HEIGHT * aspectOrig);
  const h = WORK_HEIGHT;

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;

  const [bgR, bgG, bgB] = sampleCornerGreen(d, w, h);
  const alphaBuf = new Uint8ClampedArray(w * h);

  // Pass 1: Soft alpha matte + aggressive green despill
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];

    const maxRB = Math.max(r, b);
    const excessG = g - maxRB;

    const dr = r - bgR;
    const dg = g - bgG;
    const db = b - bgB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);

    let alpha = 255;

    // Only key green-dominant pixels (red, skin, gold, white, black all have excessG <= 0)
    if (excessG > 10 && g > 40) {
      const excessAlpha = 1 - smoothstep(10, 62, excessG);
      const distAlpha = smoothstep(48, 178, dist);
      alpha = Math.round(
        255 *
          Math.min(
            excessAlpha,
            g > 110 && excessG > 52 ? 0 : Math.max(excessAlpha, distAlpha * 0.35)
          )
      );

      // Clear obvious neon screen green
      if (excessG > 64 && g > 95 && g > r * 1.18 && g > b * 1.18) {
        alpha = 0;
      }
      // Clear compressed edge green shadow
      if (dist < 130 && excessG > 36 && g > 76) {
        alpha = 0;
      }
    }

    // Despill pass: pull any reflected green bounce neutral without greying real warm colors
    if (alpha > 0 && excessG > 0) {
      const cap = maxRB * 0.90 + Math.min(r, b) * 0.10;
      const strength = alpha < 245 ? 1.0 : smoothstep(2, 26, excessG);
      d[i + 1] = Math.round(clamp(g - (g - cap) * strength, 0, 255));
    }

    d[i + 3] = alpha;
    alphaBuf[i >> 2] = alpha;
  }

  // Pass 2: 2-pixel perimeter green-edge erosion & spill neutralization
  const alphaPass2 = new Uint8ClampedArray(alphaBuf);
  for (let pass = 0; pass < 2; pass++) {
    const srcAlpha = pass === 0 ? alphaBuf : alphaPass2;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const a = srcAlpha[idx];
        if (a === 0) continue;

        const minNeighbor = Math.min(
          srcAlpha[idx - 1],
          srcAlpha[idx + 1],
          srcAlpha[idx - w],
          srcAlpha[idx + w]
        );

        if (minNeighbor < 180) {
          const p = idx * 4;
          const r = d[p];
          const g = d[p + 1];
          const b = d[p + 2];
          const maxRB = Math.max(r, b);
          const excess = g - maxRB;

          if (excess > 4) {
            // Pull green strictly below maxRB and warm/neutralize edge slightly
            const neutral = maxRB * (pass === 0 ? 0.88 : 0.92);
            d[p + 1] = Math.round(Math.min(g, neutral));
            if (pass === 0 && excess > 14) {
              const eroded = Math.round(a * (1 - smoothstep(14, 42, excess) * 0.65));
              d[p + 3] = eroded;
              alphaPass2[idx] = eroded;
            }
          }

          // Subtle fringe darkening on dark hair/pant outer antialiasing against dark bg
          if (pass === 0 && a < 165 && maxRB < 90) {
            d[p + 3] = Math.round(a * 0.72);
            alphaPass2[idx] = d[p + 3];
          }
        }
      }
    }
  }

  // Pass 3: Tight bounding box + remove isolated tiny specks
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (d[p + 3] > 32) {
        // Quick isolated-speck filter (must have at least 1 opaque neighbor)
        const neighbors =
          (d[(idx - 1) * 4 + 3] > 32 ? 1 : 0) +
          (d[(idx + 1) * 4 + 3] > 32 ? 1 : 0) +
          (d[(idx - w) * 4 + 3] > 32 ? 1 : 0) +
          (d[(idx + w) * 4 + 3] > 32 ? 1 : 0);
        if (neighbors === 0) {
          d[p + 3] = 0;
          continue;
        }
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }

  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad);
  maxY = Math.min(h - 1, maxY + pad);

  ctx.putImageData(imageData, 0, 0);

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
  if (!cCtx) throw new Error('Crop canvas unavailable');
  cCtx.drawImage(workCanvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);

  // Measure horizontal body anchor & exact golden pin tip location
  const cropData = cCtx.getImageData(0, 0, cropW, cropH).data;
  let weightedX = 0;
  let weightSum = 0;

  const yStart = key === 'pop' || key === 'pump' ? Math.floor(cropH * 0.48) : Math.floor(cropH * 0.22);
  const yEnd = Math.floor(cropH * 0.96);

  for (let y = yStart; y < yEnd; y++) {
    for (let x = 0; x < cropW; x++) {
      const a = cropData[(y * cropW + x) * 4 + 3];
      if (a > 120) {
        weightedX += x;
        weightSum++;
      }
    }
  }

  let rightMostX = 0;
  let rightMostYSum = 0;
  let rightMostCount = 0;
  const tipBandTop = Math.floor(cropH * 0.14);
  const tipBandBot = Math.floor(cropH * 0.56);
  for (let y = tipBandTop; y < tipBandBot; y++) {
    for (let x = cropW - 1; x >= 0; x--) {
      if (cropData[(y * cropW + x) * 4 + 3] > 120) {
        if (x > rightMostX) {
          rightMostX = x;
          rightMostYSum = y;
          rightMostCount = 1;
        } else if (x >= rightMostX - 4) {
          rightMostYSum += y;
          rightMostCount++;
        }
        break;
      }
    }
  }

  // Detect neck/shoulder transition (where the red jersey starts) so the head stays 100% rigid during mesh-warp
  let headEndY = 0.34;
  for (let y = Math.floor(cropH * 0.20); y < Math.floor(cropH * 0.50); y++) {
    let redCount = 0;
    for (let x = 0; x < cropW; x += 2) {
      const p = (y * cropW + x) * 4;
      const r = cropData[p];
      const g = cropData[p + 1];
      const b = cropData[p + 2];
      const a = cropData[p + 3];
      if (a > 180 && r > 125 && r > g * 1.45 && r > b * 1.45) {
        redCount++;
      }
    }
    if (redCount > cropW * 0.06) {
      headEndY = clamp((y - 2) / cropH, 0.22, 0.44);
      break;
    }
  }

  const anchorX = weightSum > 0 ? weightedX / weightSum / cropW : 0.5;
  const pinTipX = rightMostX > 0 ? rightMostX / cropW : 0.98;
  const pinTipY = rightMostCount > 0 ? rightMostYSum / rightMostCount / cropH : 0.34;

  const dataUrl = cropCanvas.toDataURL('image/png');

  return {
    key,
    src: POSE_SOURCES[key],
    canvas: cropCanvas,
    dataUrl,
    width: cropW,
    height: cropH,
    anchorX,
    pinTipX,
    pinTipY,
    headEndY,
    aspect: cropW / cropH,
  };
}

export async function preloadAndKeyAllPoses(
  onProgress?: (progress: number) => void
): Promise<Record<PoseKey, PoseAsset>> {
  const keys: PoseKey[] = ['front', 'back', 'side', 'pop', 'pump', 'party'];
  const rawResults: Partial<Record<PoseKey, Omit<PoseAsset, 'relativeHeight'>>> = {};

  let completed = 0;
  const fontPromise =
    typeof document !== 'undefined' && document.fonts
      ? document.fonts.ready.catch(() => undefined)
      : Promise.resolve();

  const loadedImages = await Promise.all(
    keys.map(async (key) => {
      const img = await loadImage(POSE_SOURCES[key]);
      completed++;
      onProgress?.(Math.round((completed / (keys.length * 2)) * 100));
      return { key, img };
    })
  );

  for (const { key, img } of loadedImages) {
    rawResults[key] = removeGreenScreen(img, key);
    completed++;
    onProgress?.(Math.round((completed / (keys.length * 2)) * 100));
    await new Promise((r) => setTimeout(r, 0));
  }

  await fontPromise;

  const refHeight = rawResults.front!.height;

  // Fine-tuned ratios so head size & torso height match seamlessly across all 6 poses
  const calibration: Record<PoseKey, number> = {
    front: 1.0,
    back: 1.0,
    side: 1.0,
    pop: 1.0,
    pump: 1.01,
    party: 1.02,
  };

  const finalMap = {} as Record<PoseKey, PoseAsset>;
  for (const key of keys) {
    const raw = rawResults[key]!;
    finalMap[key] = {
      ...raw,
      relativeHeight: (raw.height / refHeight) * calibration[key],
    };
  }

  onProgress?.(100);
  return finalMap;
}
