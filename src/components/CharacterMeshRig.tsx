import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { PoseAsset, PoseKey } from '../utils/chromaKey';

export const POSE_KEYS: PoseKey[] = ['front', 'back', 'side', 'pop', 'pump', 'party'];

export interface MeshWarpParams {
  /** Normalized torso/hip horizontal shift (-0.06..0.06) */
  torsoX: number;
  /** Subtle chest breath expansion (-0.025..0.025) */
  torsoBreath: number;
  /** Independent delayed head horizontal follow-through (-0.06..0.06) */
  headLagX: number;
  /** Independent delayed head vertical nod (-0.03..0.03) */
  headBobY: number;
  /** Independent head rotation in radians pivoted cleanly at the neck */
  headTilt: number;
  /** Subtle outer arm/shoulder lag sway (-0.04..0.04) */
  armSwing: number;
}

export interface CharacterMeshRigHandle {
  /** Switch active pose instantaneously by opacity only (all 6 stay mounted) */
  setActivePose: (pose: PoseKey) => void;
  /** Crossfade opacity cleanly between two poses without flicker */
  setPoseOpacity: (pose: PoseKey, opacity: number) => void;
  /** Warp & draw one pose canvas with independent head, torso & arm lag (never tears face!) */
  renderPose: (pose: PoseKey, params: MeshWarpParams) => void;
}

interface CharacterMeshRigProps {
  poses: Record<PoseKey, PoseAsset>;
  baseCharHeight: number;
}

const NEUTRAL_PARAMS: MeshWarpParams = {
  torsoX: 0,
  torsoBreath: 0,
  headLagX: 0,
  headBobY: 0,
  headTilt: 0,
  armSwing: 0,
};

/**
 * Draws a pose sprite onto its canvas using a seam-free rigid-head + flexible-torso/arm
 * mesh warp so head, torso, and arms move with subtle independent delay without ever
 * tearing or distorting the face.
 */
function drawWarpedSprite(
  ctx: CanvasRenderingContext2D,
  asset: PoseAsset,
  drawW: number,
  drawH: number,
  padX: number,
  padTop: number,
  p: MeshWarpParams
): void {
  const src = asset.canvas;
  const sw = src.width;
  const sh = src.height;

  ctx.clearRect(0, 0, drawW + padX * 2, drawH + padTop);

  // Rigid neck/head pivot boundary (safe from face tearing)
  const headNorm = asset.key === 'pop' ? Math.max(0.28, asset.headEndY) : asset.headEndY;
  const neckSrcY = sh * headNorm;
  const neckDstY = padTop + drawH * headNorm;
  const pivotX = padX + drawW * asset.anchorX;

  // Smooth neck horizontal offset so collar seam matches head & torso identically
  const neckShiftX = p.torsoX * drawW * 0.85 + p.headLagX * drawW * 0.45;
  const neckShiftY = -p.torsoBreath * drawH * 0.35 + p.headBobY * drawH * 0.35;

  // 1. Flexible body (neck down to planted feet) in 18 smooth overlapping horizontal strips
  const STRIPS = 18;
  const bodySrcH = sh - neckSrcY;
  const bodyDstH = drawH - drawH * headNorm;

  for (let i = STRIPS - 1; i >= 0; i--) {
    const t0 = i / STRIPS; // 0 at neck -> 1 at feet
    const t1 = (i + 1) / STRIPS;
    const tMid = (t0 + t1) * 0.5;

    // Anchor feet strictly at 0 displacement; smooth S-curve flex up to neck
    const flex = Math.pow(1 - tMid, 1.35);
    const hipCurve = Math.sin(tMid * Math.PI); // peaks at waist/hips

    const dx =
      neckShiftX * flex +
      p.torsoX * drawW * 0.32 * hipCurve +
      // Very subtle shoulder/arm horizontal sway near upper torso
      (tMid < 0.45 ? p.armSwing * drawW * 0.5 * (1 - tMid / 0.45) : 0);

    const chestScaleX = 1 + p.torsoBreath * 0.65 * Math.sin(Math.min(1, tMid * 1.4) * Math.PI);
    const dy =
      neckShiftY * flex -
      p.torsoBreath * drawH * 0.3 * Math.sin(tMid * Math.PI * 0.85);

    const sy = neckSrcY + t0 * bodySrcH;
    const shStrip = (t1 - t0) * bodySrcH + (i < STRIPS - 1 ? 1.5 : 0);
    const dstY = padTop + drawH * headNorm + t0 * bodyDstH + dy;
    const dstHStrip = (t1 - t0) * bodyDstH + (i < STRIPS - 1 ? 1.4 : 0);

    const wScaled = drawW * chestScaleX;
    const xPos = pivotX - wScaled * asset.anchorX + dx;

    ctx.drawImage(src, 0, sy, sw, shStrip, xPos, dstY, wScaled, dstHStrip);
  }

  // 2. Rigid head/face region (drawn cleanly in one pass -> ZERO face tearing!)
  const headSrcH = neckSrcY + 1.5; // slight 1.5px overlap hides seam completely
  const headDstH = drawH * headNorm + 1.5;

  if (asset.key === 'party') {
    // For 'party', raised arms sit on left/right sides past the head line:
    // keep the center face column 100% rigid while letting both raised arms bounce independently!
    const leftEdge = 0.25;
    const rightEdge = 0.75;
    const lSrcW = sw * leftEdge;
    const cSrcW = sw * (rightEdge - leftEdge);
    const rSrcW = sw * (1 - rightEdge);

    const lDstW = drawW * leftEdge;
    const cDstW = drawW * (rightEdge - leftEdge);
    const rDstW = drawW * (1 - rightEdge);

    const armLagY = p.armSwing * drawH * 0.65;
    const armLagX = p.armSwing * drawW * 0.28;

    // Left raised arm with subtle independent bounce
    ctx.save();
    ctx.translate(padX + lDstW, neckDstY + neckShiftY);
    ctx.rotate(-p.armSwing * 1.1);
    ctx.drawImage(
      src,
      0,
      0,
      lSrcW,
      headSrcH,
      -lDstW - armLagX * 0.4,
      -headDstH + armLagY * 0.45,
      lDstW,
      headDstH
    );
    ctx.restore();

    // Right raised arm with subtle independent bounce
    ctx.save();
    ctx.translate(padX + drawW - rDstW, neckDstY + neckShiftY);
    ctx.rotate(p.armSwing * 1.1);
    ctx.drawImage(
      src,
      sw * rightEdge,
      0,
      rSrcW,
      headSrcH,
      armLagX * 0.4,
      -headDstH - armLagY * 0.35,
      rDstW,
      headDstH
    );
    ctx.restore();

    // Center rigid head/face
    ctx.save();
    ctx.translate(pivotX + neckShiftX, neckDstY + neckShiftY + p.headBobY * drawH * 0.65);
    ctx.rotate(p.headTilt);
    ctx.drawImage(
      src,
      sw * leftEdge,
      0,
      cSrcW,
      headSrcH,
      padX + lDstW - pivotX,
      -headDstH,
      cDstW,
      headDstH
    );
    ctx.restore();
  } else {
    // All other poses (including 'pop' pin-hand, 'side', 'front', 'back', 'pump'):
    // keep the entire head/face/pin region cleanly rigid pivoted at the neck!
    ctx.save();
    ctx.translate(pivotX + neckShiftX, neckDstY + neckShiftY + p.headBobY * drawH * 0.65);
    ctx.rotate(p.headTilt);
    ctx.drawImage(
      src,
      0,
      0,
      sw,
      headSrcH,
      -drawW * asset.anchorX,
      -headDstH,
      drawW,
      headDstH
    );
    ctx.restore();
  }
}

export const CharacterMeshRig = forwardRef<CharacterMeshRigHandle, CharacterMeshRigProps>(
  ({ poses, baseCharHeight }, ref) => {
    const canvasRefs = useRef<Record<PoseKey, HTMLCanvasElement | null>>({
      front: null,
      back: null,
      side: null,
      pop: null,
      pump: null,
      party: null,
    });
    const ctxRefs = useRef<Record<PoseKey, CanvasRenderingContext2D | null>>({
      front: null,
      back: null,
      side: null,
      pop: null,
      pump: null,
      party: null,
    });
    const layoutRef = useRef<
      Record<PoseKey, { drawW: number; drawH: number; padX: number; padTop: number; dpr: number }>
    >({} as Record<PoseKey, { drawW: number; drawH: number; padX: number; padTop: number; dpr: number }>);

    // Initialize crisp DPR canvas backing stores for all 6 permanently mounted poses
    useEffect(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      for (const key of POSE_KEYS) {
        const canvas = canvasRefs.current[key];
        const asset = poses[key];
        if (!canvas || !asset) continue;

        const drawH = baseCharHeight * asset.relativeHeight;
        const drawW = drawH * asset.aspect;
        const padX = Math.round(drawW * 0.16);
        const padTop = Math.round(drawH * 0.12);

        layoutRef.current[key] = { drawW, drawH, padX, padTop, dpr };

        canvas.width = Math.round((drawW + padX * 2) * dpr);
        canvas.height = Math.round((drawH + padTop) * dpr);
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctxRefs.current[key] = ctx;

        // Pre-draw neutral frame immediately so zero pop-in can ever happen
        drawWarpedSprite(ctx, asset, drawW, drawH, padX, padTop, NEUTRAL_PARAMS);
      }
    }, [poses, baseCharHeight]);

    useImperativeHandle(ref, () => ({
      setActivePose(pose) {
        for (const k of POSE_KEYS) {
          const el = canvasRefs.current[k];
          if (el) el.style.opacity = k === pose ? '1' : '0';
        }
      },
      setPoseOpacity(pose, opacity) {
        const el = canvasRefs.current[pose];
        if (el) el.style.opacity = String(opacity);
      },
      renderPose(pose, params) {
        const ctx = ctxRefs.current[pose];
        const lay = layoutRef.current[pose];
        const asset = poses[pose];
        if (!ctx || !lay || !asset) return;
        drawWarpedSprite(ctx, asset, lay.drawW, lay.drawH, lay.padX, lay.padTop, params);
      },
    }));

    return (
      <>
        {POSE_KEYS.map((key) => {
          const asset = poses[key];
          const drawH = baseCharHeight * asset.relativeHeight;
          const drawW = drawH * asset.aspect;
          const padX = Math.round(drawW * 0.16);
          const padTop = Math.round(drawH * 0.12);
          const anchorOffset = -(asset.anchorX - 0.5) * drawW;

          return (
            <canvas
              key={key}
              ref={(el) => {
                canvasRefs.current[key] = el;
              }}
              aria-hidden={key !== 'front'}
              className="block pointer-events-none select-none"
              style={{
                position: 'absolute',
                bottom: 0,
                left: `${anchorOffset - drawW / 2 - padX}px`,
                width: `${drawW + padX * 2}px`,
                height: `${drawH + padTop}px`,
                opacity: key === 'front' ? 1 : 0,
                willChange: 'opacity, transform',
                // Subtle lime rim light matching the glowing floor + soft grounding drop shadow
                filter:
                  'drop-shadow(0 0 14px rgba(202,248,66,0.28)) drop-shadow(0 10px 20px rgba(8,12,4,0.36))',
              }}
            />
          );
        })}
      </>
    );
  }
);

CharacterMeshRig.displayName = 'CharacterMeshRig';
