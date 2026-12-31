import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowRight, Image as ImageIcon, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import {
  BalloonDigits,
  type BalloonDigitsHandle,
  type DigitSlot,
} from './components/BalloonDigits';
import { CardModal } from './components/CardModal';
import {
  CharacterMeshRig,
  type CharacterMeshRigHandle,
  type MeshWarpParams,
} from './components/CharacterMeshRig';
import { EffectsCanvas, type EffectsCanvasHandle } from './components/EffectsCanvas';
import { sound } from './utils/audio';
import { generateGreetingCard } from './utils/cardGenerator';
import { preloadAndKeyAllPoses, type PoseAsset, type PoseKey } from './utils/chromaKey';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clampOffset(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

type StageMode = 'loading' | 'idle' | 'playing' | 'writing' | 'card' | 'sky';

/** Proxy state object driven exclusively by ONE GSAP master timeline */
interface ShowRigState {
  // Character transform (GPU transform only)
  charX: number;
  charY: number;
  scaleX: number;
  scaleY: number;
  rot: number;
  skewX: number;
  // Shadow
  shadowScale: number;
  shadowOpacity: number;
  // Camera
  camScale: number;
  shakeX: number;
  shakeY: number;
  // Flash
  flash: number;
  starFlash: number;
  // Mesh-warp secondary animation
  torsoX: number;
  torsoBreath: number;
  headLagX: number;
  headBobY: number;
  headTilt: number;
  armSwing: number;
  // Walk phase tracker
  walkPhase: number;
  // Digits (transform & opacity only)
  d0x: number; d0y: number; d0sx: number; d0sy: number; d0r: number;
  d1x: number; d1y: number; d1sx: number; d1sy: number; d1r: number;
  d2x: number; d2y: number; d2sx: number; d2sy: number; d2r: number;
  d6x: number; d6y: number; d6sx: number; d6sy: number; d6r: number; d6o: number; d6w: number;
  d7x: number; d7y: number; d7sx: number; d7sy: number; d7r: number; d7o: number;
}

function createInitialRigState(): ShowRigState {
  return {
    charX: 0, charY: 0, scaleX: 1, scaleY: 1, rot: 0, skewX: 0,
    shadowScale: 1, shadowOpacity: 0.54,
    camScale: 1, shakeX: 0, shakeY: 0,
    flash: 0, starFlash: 0,
    torsoX: 0, torsoBreath: 0, headLagX: 0, headBobY: 0, headTilt: 0, armSwing: 0,
    walkPhase: 0,
    d0x: 0, d0y: 0, d0sx: 1, d0sy: 1, d0r: 0,
    d1x: 0, d1y: 0, d1sx: 1, d1sy: 1, d1r: 0,
    d2x: 0, d2y: 0, d2sx: 1, d2sy: 1, d2r: 0,
    d6x: 0, d6y: 0, d6sx: 1, d6sy: 1, d6r: 0, d6o: 1, d6w: 0,
    d7x: 0, d7y: 0, d7sx: 0, d7sy: 0, d7r: 0, d7o: 0,
  };
}

export default function App() {
  const [poses, setPoses] = useState<Record<PoseKey, PoseAsset> | null>(null);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [mode, setMode] = useState<StageMode>('loading');
  const [nameInput, setNameInput] = useState('');
  const [activeName, setActiveName] = useState('');
  const [inputShake, setInputShake] = useState(false);
  const [inputError, setInputError] = useState(false);
  const [muted, setMuted] = useState(false);
  // Hidden 0.25x inspection speed mode (triple-tap mute button)
  const [slowDebug, setSlowDebug] = useState(false);

  const [cardDataUrl, setCardDataUrl] = useState<string | null>(null);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [vpHeight, setVpHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800
  );
  const [vpWidth, setVpWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 390
  );
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const bgParallaxRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const charWrapRef = useRef<HTMLDivElement | null>(null);
  const meshRigRef = useRef<CharacterMeshRigHandle | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const contactShadowRef = useRef<HTMLDivElement | null>(null);
  const flashOverlayRef = useRef<HTMLDivElement | null>(null);
  const balloonRef = useRef<BalloonDigitsHandle | null>(null);
  const fxRef = useRef<EffectsCanvasHandle | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const masterTlRef = useRef<gsap.core.Timeline | null>(null);
  const hitstopTimerRef = useRef<number | null>(null);
  const slowDebugRef = useRef(false);
  slowDebugRef.current = slowDebug;
  const activePoseRef = useRef<PoseKey>('front');
  const modeRef = useRef<StageMode>('loading');
  modeRef.current = mode;

  // Triple-tap detection on mute button
  const tapTimesRef = useRef<number[]>([]);

  // Per-digit interactive jiggle timestamps
  const jiggleRef = useRef<Record<DigitSlot, number>>({
    d0: -99,
    d1: -99,
    d2: -99,
    d6: -99,
    d7: -99,
  });
  const pointerParallaxRef = useRef({ tx: 0, ty: 0, cx: 0, cy: 0 });
  const writeTimeoutRef = useRef<number | null>(null);
  const idleRafRef = useRef<number>(0);

  // Track prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Track visual viewport for mobile soft keyboard
  useEffect(() => {
    const update = () => {
      const vv = window.visualViewport;
      const h = vv ? vv.height : window.innerHeight;
      const w = vv ? vv.width : window.innerWidth;
      setVpHeight(h);
      setVpWidth(w);
      setKeyboardOpen(window.innerHeight - h > 130);
    };
    update();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
    };
  }, []);

  // Subtle pointer parallax
  useEffect(() => {
    if (reducedMotion) return;
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      pointerParallaxRef.current.tx = nx * 18;
      pointerParallaxRef.current.ty = ny * 14;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reducedMotion]);

  // Preload, decode & chroma-key all 6 poses + fonts before showing screen
  useEffect(() => {
    let cancelled = false;
    preloadAndKeyAllPoses((p) => {
      if (!cancelled) setLoadProgress(p);
    })
      .then((keyed) => {
        if (cancelled) return;
        setPoses(keyed);
        setMode('idle');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load character images.');
      });
    return () => {
      cancelled = true;
      masterTlRef.current?.kill();
      cancelAnimationFrame(idleRafRef.current);
      if (hitstopTimerRef.current !== null) window.clearTimeout(hitstopTimerRef.current);
      if (writeTimeoutRef.current !== null) window.clearTimeout(writeTimeoutRef.current);
      sound.stopCelebrationLoop();
    };
  }, []);

  const baseCharHeight = Math.round(
    Math.min(
      Math.max(vpHeight * (keyboardOpen ? 0.30 : 0.365), 165),
      Math.min(vpWidth * 0.62, 365)
    )
  );

  const groundBottomPx = keyboardOpen
    ? Math.max(76, Math.round(vpHeight * 0.16))
    : Math.max(92, Math.round(vpHeight * 0.125));

  const switchPoseOpacity = useCallback((next: PoseKey) => {
    activePoseRef.current = next;
    meshRigRef.current?.setActivePose(next);
  }, []);

  const applyRigToDOM = useCallback(
    (s: ShowRigState, camOriginX = 50, camOriginY = 50) => {
      if (stageRef.current) {
        stageRef.current.style.transformOrigin = `${camOriginX.toFixed(1)}% ${camOriginY.toFixed(1)}%`;
        stageRef.current.style.transform = `translate3d(${s.shakeX.toFixed(1)}px, ${s.shakeY.toFixed(1)}px, 0) scale(${s.camScale.toFixed(3)})`;
      }
      if (charWrapRef.current) {
        charWrapRef.current.style.transform = `translate3d(${s.charX.toFixed(1)}px, ${s.charY.toFixed(1)}px, 0) scale(${s.scaleX.toFixed(3)}, ${s.scaleY.toFixed(3)}) rotate(${s.rot.toFixed(2)}deg) skewX(${s.skewX.toFixed(2)}deg)`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = `translate3d(${s.charX.toFixed(1)}px, 0, 0) scale(${s.shadowScale.toFixed(3)}, 1)`;
        shadowRef.current.style.opacity = String(s.shadowOpacity.toFixed(2));
      }
      if (contactShadowRef.current) {
        contactShadowRef.current.style.transform = `translate3d(${s.charX.toFixed(1)}px, 0, 0) scale(${(s.shadowScale * 0.9).toFixed(3)}, 1)`;
        contactShadowRef.current.style.opacity = String(Math.max(0.14, s.shadowOpacity * 1.25).toFixed(2));
      }
      if (flashOverlayRef.current) {
        flashOverlayRef.current.style.opacity = String(s.flash.toFixed(3));
      }
      balloonRef.current?.setFlash(s.starFlash);

      const warp: MeshWarpParams = {
        torsoX: s.torsoX,
        torsoBreath: s.torsoBreath,
        headLagX: s.headLagX,
        headBobY: s.headBobY,
        headTilt: s.headTilt,
        armSwing: s.armSwing,
      };
      meshRigRef.current?.renderPose(activePoseRef.current, warp);

      balloonRef.current?.setDigitTransform(
        'd0',
        `translate3d(${s.d0x.toFixed(1)}px, ${s.d0y.toFixed(1)}px, 0) scale(${s.d0sx.toFixed(3)}, ${s.d0sy.toFixed(3)}) rotate(${s.d0r.toFixed(2)}deg)`,
        1
      );
      balloonRef.current?.setDigitTransform(
        'd1',
        `translate3d(${s.d1x.toFixed(1)}px, ${s.d1y.toFixed(1)}px, 0) scale(${s.d1sx.toFixed(3)}, ${s.d1sy.toFixed(3)}) rotate(${s.d1r.toFixed(2)}deg)`,
        1
      );
      balloonRef.current?.setDigitTransform(
        'd2',
        `translate3d(${s.d2x.toFixed(1)}px, ${s.d2y.toFixed(1)}px, 0) scale(${s.d2sx.toFixed(3)}, ${s.d2sy.toFixed(3)}) rotate(${s.d2r.toFixed(2)}deg)`,
        1
      );
      balloonRef.current?.setDigitTransform(
        'd6',
        `translate3d(${s.d6x.toFixed(1)}px, ${s.d6y.toFixed(1)}px, 0) scale(${s.d6sx.toFixed(3)}, ${s.d6sy.toFixed(3)}) rotate(${s.d6r.toFixed(2)}deg)`,
        s.d6o
      );
      balloonRef.current?.setDigitWrinkle('d6', s.d6w);
      balloonRef.current?.setDigitTransform(
        'd7',
        `translate3d(${s.d7x.toFixed(1)}px, ${s.d7y.toFixed(1)}px, 0) scale(${s.d7sx.toFixed(3)}, ${s.d7sy.toFixed(3)}) rotate(${s.d7r.toFixed(2)}deg)`,
        s.d7o
      );
    },
    []
  );

  // Sync debug 0.25x speed live onto active GSAP master timeline
  useEffect(() => {
    if (masterTlRef.current && modeRef.current === 'playing') {
      masterTlRef.current.timeScale(slowDebug ? 0.25 : 1.0);
    }
  }, [slowDebug]);

  // Interactive tap on any balloon digit -> jiggle + squeak!
  const handleDigitTap = useCallback((slot: DigitSlot) => {
    sound.unlock();
    const idxMap: Record<DigitSlot, number> = { d0: 0, d1: 1, d2: 2, d6: 3, d7: 4 };
    sound.playBalloonSqueak(idxMap[slot]);
    jiggleRef.current[slot] = performance.now() / 1000;
  }, []);

  // Tap sky after the show to launch layered fireworks!
  const handleSkyTap = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (modeRef.current !== 'sky') return;
    sound.unlock();
    sound.playFirework(0.92 + Math.random() * 0.25);
    fxRef.current?.spawnFirework(e.clientX, e.clientY);
    if (Math.random() > 0.45) {
      fxRef.current?.spawnFallingConfetti(14);
    }
  }, []);

  const getJiggle = (slot: DigitSlot, nowSec: number) => {
    const dt = nowSec - jiggleRef.current[slot];
    if (dt < 0 || dt > 0.9 || reducedMotion) return { sx: 1, sy: 1, rot: 0 };
    const decay = Math.exp(-dt * 5.2);
    const osc = Math.sin(dt * 30);
    return {
      sx: 1 + osc * 0.16 * decay,
      sy: 1 - osc * 0.14 * decay,
      rot: Math.sin(dt * 22) * 8 * decay,
    };
  };

  // Layered non-repeating idle / sky / writing animation on different irrational rhythms
  useEffect(() => {
    if ((mode !== 'idle' && mode !== 'sky' && mode !== 'card' && mode !== 'writing') || !poses) {
      return;
    }

    const base = createInitialRigState();
    if (mode === 'idle') {
      switchPoseOpacity('front');
      base.d6o = 1;
      base.d7o = 0;
    } else {
      switchPoseOpacity('party');
      base.d6o = 0;
      base.d6x = 260;
      base.d6y = -260;
      base.d7o = 1;
      base.d7sx = 1;
      base.d7sy = 1;
    }

    const start = performance.now();

    const tick = (now: number) => {
      const m = modeRef.current;
      if (m !== 'idle' && m !== 'sky' && m !== 'card' && m !== 'writing') return;

      const t = ((now - start) / 1000) * (slowDebugRef.current ? 0.25 : 1.0);
      const nowSec = now / 1000;

      // Smooth pointer parallax
      const pp = pointerParallaxRef.current;
      pp.cx = lerp(pp.cx, pp.tx, 0.06);
      pp.cy = lerp(pp.cy, pp.ty, 0.06);
      if (bgParallaxRef.current && !reducedMotion) {
        bgParallaxRef.current.style.transform = `translate3d(${pp.cx.toFixed(1)}px, ${pp.cy.toFixed(1)}px, 0)`;
      }

      // Layered irrational-ratio rhythms so idle NEVER looks looped!
      const breath = reducedMotion ? 0 : Math.sin(t * 1.93) * 0.65 + Math.sin(t * 0.83 + 1.1) * 0.35;
      const sway = reducedMotion ? 0 : Math.sin(t * 0.79 + 0.4) * 0.62 + Math.sin(t * 1.27 + 2.5) * 0.38;
      const headLag = reducedMotion ? 0 : Math.sin(t * 0.79 - 0.35) * 0.62 + Math.sin(t * 1.27 + 1.65) * 0.38;
      const armRhythm = reducedMotion ? 0 : Math.sin(t * 1.13 + 0.9) * 0.6 + Math.sin(t * 0.53 + 2.2) * 0.4;

      base.scaleY = 1 + breath * 0.014;
      base.scaleX = 1 - breath * 0.008;
      base.charX = sway * 4.5;
      base.rot = sway * 1.25;
      base.torsoX = sway * 0.014;
      base.torsoBreath = breath * 0.018;
      base.headLagX = headLag * 0.012;
      base.headBobY = Math.sin(t * 1.93 - 0.55) * (reducedMotion ? 0 : 0.008);
      base.headTilt = headLag * 0.042;
      base.armSwing = armRhythm * 0.018;
      base.shadowScale = 1 + breath * 0.025;
      base.shadowOpacity = 0.52;

      const setFloat = (
        prefix: 'd0' | 'd1' | 'd2' | 'd6' | 'd7',
        phase: number,
        ampY: number,
        ampR: number
      ) => {
        const j = getJiggle(prefix, nowSec);
        base[`${prefix}y`] = reducedMotion
          ? 0
          : Math.sin(t * 1.31 + phase) * ampY + Math.sin(t * 0.67 + phase * 1.7) * (ampY * 0.35);
        base[`${prefix}r`] = (reducedMotion ? 0 : Math.cos(t * 0.91 + phase) * ampR) + j.rot;
        base[`${prefix}sx`] = j.sx;
        base[`${prefix}sy`] = j.sy;
      };

      setFloat('d0', 0.0, 3.8, 1.5);
      setFloat('d1', 1.1, 4.4, 1.3);
      setFloat('d2', 2.2, 3.8, 1.6);
      if (m === 'idle') {
        setFloat('d6', 3.1, 4.8, 1.7);
      } else {
        setFloat('d7', 3.1, 4.8, 1.7);
      }

      applyRigToDOM(base);
      idleRafRef.current = requestAnimationFrame(tick);
    };

    idleRafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(idleRafRef.current);
  }, [applyRigToDOM, mode, poses, reducedMotion, switchPoseOpacity]);

  /**
   * Builds and plays the ENTIRE show on ONE GSAP master timeline!
   * Only GPU transform + opacity + canvas mesh-warp secondary motion.
   */
  const runMasterTimeline = useCallback(
    (playerName: string) => {
      if (!poses) return;

      cancelAnimationFrame(idleRafRef.current);
      masterTlRef.current?.kill();
      if (hitstopTimerRef.current !== null) window.clearTimeout(hitstopTimerRef.current);
      if (writeTimeoutRef.current !== null) window.clearTimeout(writeTimeoutRef.current);
      fxRef.current?.clearParticles();

      const s = createInitialRigState();
      switchPoseOpacity('front');
      applyRigToDOM(s);

      sound.startCelebrationLoop(0.24);

      // Pre-render the 1080x1920 PNG card in background for instant display
      setCardDataUrl(null);
      setCardBlob(null);
      void generateGreetingCard(playerName, poses.party)
        .then(({ blob, dataUrl }) => {
          setCardBlob(blob);
          setCardDataUrl(dataUrl);
        })
        .catch(() => {
          // silently recover on modal display
        });

      const centerX = window.innerWidth * 0.5;
      const groundY = window.innerHeight - groundBottomPx;

      const sixLeftPt = balloonRef.current?.getDigitScreenPoint('d6', 0.13, 0.55) ?? {
        x: window.innerWidth * 0.72,
        y: window.innerHeight * 0.36,
      };
      const sixCenterPt = balloonRef.current?.getDigitScreenPoint('d6', 0.5, 0.54) ?? {
        x: window.innerWidth * 0.79,
        y: window.innerHeight * 0.36,
      };
      const sevenLeftPt = balloonRef.current?.getDigitScreenPoint('d7', 0.12, 0.52) ?? {
        x: window.innerWidth * 0.72,
        y: window.innerHeight * 0.36,
      };
      const sevenCenterPt = balloonRef.current?.getDigitScreenPoint('d7', 0.5, 0.5) ?? {
        x: window.innerWidth * 0.79,
        y: window.innerHeight * 0.36,
      };

      const popPose = poses.pop;
      const popDrawH = baseCharHeight * popPose.relativeHeight;
      const popDrawW = popDrawH * popPose.aspect;
      const pinOffsetFromAnchorX = (popPose.pinTipX - popPose.anchorX) * popDrawW;
      const pinTipScreenY = groundY - popDrawH + popPose.pinTipY * popDrawH;

      const maxLungeX = clampOffset(
        sixLeftPt.x - pinOffsetFromAnchorX - centerX + 6,
        -window.innerWidth * 0.16,
        window.innerWidth * 0.30
      );
      const popRestX = maxLungeX - Math.min(34, window.innerWidth * 0.075);

      const pumpStandX = clampOffset(
        sevenLeftPt.x - centerX - Math.max(54, baseCharHeight * 0.28),
        -window.innerWidth * 0.18,
        window.innerWidth * 0.20
      );

      const camOriginX = clampOffset((sixLeftPt.x / Math.max(1, window.innerWidth)) * 100, 48, 86);
      const camOriginY = clampOffset((sixCenterPt.y / Math.max(1, window.innerHeight)) * 100, 28, 62);

      // Helper to add a crisp squash -> thin-slice -> swap -> unfold bounce turn
      const addTurn = (
        tl: gsap.core.Timeline,
        targetPose: PoseKey,
        pitch: number,
        position?: string | number
      ) => {
        const turnTl = gsap.timeline();
        // Anticipation squash
        turnTl.to(s, {
          scaleX: 1.07,
          scaleY: 0.93,
          headLagX: 0.02,
          armSwing: -0.025,
          duration: 0.08,
          ease: 'power2.out',
        });
        // Rotate/slice thin
        turnTl.to(s, {
          scaleX: 0.04,
          scaleY: 1.05,
          skewX: 4,
          headLagX: -0.015,
          duration: 0.11,
          ease: 'power3.in',
          onComplete: () => {
            switchPoseOpacity(targetPose);
            sound.playWhoosh(pitch);
            fxRef.current?.spawnDustPuff(centerX + s.charX, groundY - 4, 8, 28);
          },
        });
        // Unfold with bouncy overshoot
        turnTl.to(s, {
          scaleX: 1,
          scaleY: 1,
          skewX: 0,
          headLagX: 0,
          armSwing: 0,
          duration: 0.24,
          ease: 'back.out(1.9)',
        });
        tl.add(turnTl, position);
      };

      // Helper to add damped jelly-jiggle on the 7 after each pump
      const addJellyJiggle = (
        tl: gsap.core.Timeline,
        baseSize: number,
        intensity: number,
        position?: string | number
      ) => {
        const jTl = gsap.timeline();
        jTl
          .to(s, {
            d7sx: baseSize * (1 - intensity),
            d7sy: baseSize * (1 + intensity * 1.15),
            d7r: -intensity * 36,
            duration: 0.09,
            ease: 'power2.out',
          })
          .to(s, {
            d7sx: baseSize * (1 + intensity * 0.72),
            d7sy: baseSize * (1 - intensity * 0.65),
            d7r: intensity * 24,
            duration: 0.1,
            ease: 'power1.inOut',
          })
          .to(s, {
            d7sx: baseSize * (1 - intensity * 0.34),
            d7sy: baseSize * (1 + intensity * 0.32),
            d7r: -intensity * 11,
            duration: 0.11,
            ease: 'power1.inOut',
          })
          .to(s, {
            d7sx: baseSize,
            d7sy: baseSize,
            d7r: 0,
            duration: 0.14,
            ease: 'sine.out',
          });
        tl.add(jTl, position);
      };

      // ============================================================
      // ONE MASTER GSAP TIMELINE FOR THE ENTIRE SHOW
      // ============================================================
      const tl = gsap.timeline({
        defaults: { overwrite: 'auto' },
        onUpdate: () => {
          applyRigToDOM(s, camOriginX, camOriginY);
        },
        onComplete: () => {
          setMode('writing');
          sound.playLockChime();
          writeTimeoutRef.current = window.setTimeout(() => {
            setMode('card');
          }, reducedMotion ? 900 : 1550);
        },
      });

      // Set base time scale (respects hidden 0.25x inspection mode!)
      tl.timeScale(slowDebugRef.current ? 0.25 : 1.0);
      masterTlRef.current = tl;

      // 1. Turn front -> back & admire 2026 (overlapping wave ripple)
      addTurn(tl, 'back', 1.0, 0);

      tl.to(
        s,
        {
          scaleY: 1.045,
          scaleX: 0.975,
          charY: -6,
          headBobY: -0.025,
          headTilt: -0.06,
          torsoBreath: 0.024,
          duration: 0.38,
          ease: 'power2.out',
        },
        '-=0.06'
      ).to(
        s,
        {
          scaleY: 1,
          scaleX: 1,
          charY: 0,
          headBobY: 0,
          headTilt: 0,
          torsoBreath: 0,
          duration: 0.26,
          ease: 'power2.inOut',
        },
        '>-0.02'
      );

      // Wave across 2026 digits while looking up
      (['d0', 'd1', 'd2', 'd6'] as const).forEach((d, idx) => {
        tl.to(
          s,
          {
            [`${d}y`]: -12,
            [`${d}sx`]: 1.04,
            [`${d}sy`]: 1.04,
            duration: 0.24,
            ease: 'power2.out',
          },
          0.42 + idx * 0.09
        ).to(
          s,
          {
            [`${d}y`]: 0,
            [`${d}sx`]: 1,
            [`${d}sy`]: 1,
            duration: 0.32,
            ease: 'elastic.out(1, 0.5)',
          },
          0.66 + idx * 0.09
        );
      });

      // 2. Turn back -> side & bouncy weight-shifted walk to the 6 (NO sliding!)
      addTurn(tl, 'side', 1.18, '-=0.18');

      const firedSteps = new Set<number>();
      tl.to(
        s,
        {
          charX: popRestX,
          walkPhase: 4,
          duration: 1.24,
          ease: 'power2.inOut',
          onUpdate: () => {
            const p = s.walkPhase; // 0..4 steps
            const strideFade = Math.min(1, Math.min(p * 1.4, (4 - p) * 1.4));
            const bounce = Math.abs(Math.sin(p * Math.PI));
            const weight = Math.sin(p * Math.PI);
            const lagWave = Math.sin(p * Math.PI - 0.32);

            s.charY = -bounce * 20 * strideFade;
            s.rot = 4.2 * strideFade + Math.sin(p * Math.PI * 2) * 3.0 * strideFade;
            s.torsoX = weight * 0.022 * strideFade;
            s.headLagX = -lagWave * 0.018 * strideFade;
            s.headBobY = Math.sin(p * Math.PI * 2 - 0.5) * 0.014 * strideFade;
            s.headTilt = Math.sin(p * Math.PI * 2 - 0.4) * 0.045 * strideFade;
            s.armSwing = weight * 0.032 * strideFade;
            s.scaleY = 1 + (bounce - 0.45) * 0.055 * strideFade;
            s.scaleX = 1 - (bounce - 0.45) * 0.032 * strideFade;
            s.shadowScale = 1 - bounce * 0.22 * strideFade;
            s.shadowOpacity = 0.56 - bounce * 0.22 * strideFade;

            const stepIdx = Math.floor(p);
            if (stepIdx >= 0 && stepIdx <= 3 && !firedSteps.has(stepIdx)) {
              firedSteps.add(stepIdx);
              sound.playFootstep(stepIdx);
              fxRef.current?.spawnDustPuff(centerX + s.charX - 10, groundY - 2, 5, 18);
            }
          },
        },
        '-=0.10'
      );

      // 3. Swap to POP, anticipation coil, tense hold, explosive lunge!
      addTurn(tl, 'pop', 1.28, '-=0.12');

      // Anticipation: pull back left, coil down, lean back
      tl.call(
        () => {
          sound.setMusicLevel(0.06, 0.22);
          sound.playAnticipation();
        },
        undefined,
        '-=0.14'
      );
      tl.to(
        s,
        {
          charX: popRestX - 28,
          scaleX: 1.09,
          scaleY: 0.89,
          rot: -9.5,
          torsoX: -0.025,
          headLagX: 0.02,
          headTilt: -0.08,
          armSwing: -0.03,
          camScale: reducedMotion ? 1 : 1.11,
          duration: 0.34,
          ease: 'power2.out',
        },
        '-=0.10'
      );

      // Brief tense coil hold
      tl.to(s, {
        charX: popRestX - 30,
        scaleX: 1.1,
        scaleY: 0.88,
        duration: 0.14,
        ease: 'sine.inOut',
      });

      // Explosive spring lunge straight so golden pin touches the 6!
      tl.to(s, {
        charX: maxLungeX,
        scaleX: 1.12,
        scaleY: 0.96,
        rot: 7,
        torsoX: 0.028,
        headLagX: -0.022,
        headTilt: 0.06,
        camScale: reducedMotion ? 1 : 1.18,
        duration: 0.15,
        ease: 'power3.in',
      });

      // === 80ms HITSTOP FREEZE FRAME ON PIN IMPACT ===
      tl.call(() => {
        sound.playPop();
        try {
          navigator.vibrate?.([35, 30, 80]);
        } catch {
          // ignore
        }
        const hitX = centerX + maxLungeX + pinOffsetFromAnchorX;
        const hitY = clampOffset(pinTipScreenY, sixCenterPt.y - 40, sixCenterPt.y + 45);
        fxRef.current?.spawnPopSparks(hitX, hitY);
        fxRef.current?.spawnConfettiBurst(sixCenterPt.x, sixCenterPt.y, 92);
        fxRef.current?.spawnAirJet(hitX, hitY, -0.85, 0.15, 16);

        s.flash = reducedMotion ? 0 : 0.9;
        s.starFlash = reducedMotion ? 0 : 1;
        s.d6sx = 1.24;
        s.d6sy = 0.78;
        s.d6r = 12;
        s.d6w = 22;
        applyRigToDOM(s, camOriginX, camOriginY);

        if (!reducedMotion) {
          // Freeze the master timeline for exactly 80ms real time, then drop into dramatic slow-motion!
          tl.pause();
          hitstopTimerRef.current = window.setTimeout(() => {
            if (modeRef.current !== 'playing') return;
            const baseScale = slowDebugRef.current ? 0.25 : 1.0;
            tl.resume();
            tl.timeScale(0.28 * baseScale);
            hitstopTimerRef.current = window.setTimeout(() => {
              if (modeRef.current !== 'playing') return;
              tl.timeScale(slowDebugRef.current ? 0.25 : 1.0);
            }, 260);
          }, 80);
        }
      });

      // Shake + flash fade + shockwave recoil on remaining digits
      if (!reducedMotion) {
        tl.to(s, { flash: 0, starFlash: 0, duration: 0.22, ease: 'power2.out' }, '>');
        const shakeSeq = gsap.timeline();
        [
          { x: -14, y: 10 },
          { x: 13, y: -9 },
          { x: -9, y: 6 },
          { x: 6, y: -4 },
          { x: 0, y: 0 },
        ].forEach((pt) => {
          shakeSeq.to(s, { shakeX: pt.x, shakeY: pt.y, duration: 0.045, ease: 'none' });
        });
        tl.add(shakeSeq, '<');
      }

      // Digits recoil from pop blast
      tl.to(
        s,
        { d0x: -8, d0r: -5, d1x: -10, d1r: 4, d2x: -14, d2r: -6, duration: 0.09, ease: 'power2.out' },
        '<'
      ).to(
        s,
        { d0x: 0, d0r: 0, d1x: 0, d1r: 0, d2x: 0, d2r: 0, duration: 0.45, ease: 'elastic.out(1, 0.42)' },
        '>'
      );

      // Character follow-through recoil & settle
      tl.to(
        s,
        {
          charX: popRestX + 10,
          scaleX: 1,
          scaleY: 1,
          rot: -1.5,
          torsoX: 0,
          headLagX: 0,
          headTilt: 0,
          duration: 0.34,
          ease: 'elastic.out(1, 0.5)',
        },
        '<0.02'
      );

      // 4. Camera zooms back + 6 deflates along a SPRINGY WOBBLING PATH with rubber wrinkles & air puff!
      tl.call(
        () => {
          sound.playAirHiss(0.84);
          fxRef.current?.spawnAirJet(sixCenterPt.x - 16, sixCenterPt.y, -0.95, 0.2, 24);
        },
        undefined,
        '<0.04'
      );

      tl.to(
        s,
        {
          camScale: 1,
          duration: 0.55,
          ease: 'power2.out',
        },
        '<'
      );

      // Expressive springy wobbling deflation flight path
      const deflateTl = gsap.timeline();
      deflateTl
        .to(s, {
          d6x: -36, d6y: -48, d6sx: 0.72, d6sy: 1.15, d6r: -65, d6w: 28,
          duration: 0.14, ease: 'power1.out',
        })
        .to(s, {
          d6x: 42, d6y: -120, d6sx: 0.92, d6sy: 0.42, d6r: 95, d6w: 24,
          duration: 0.16, ease: 'power1.inOut',
        })
        .to(s, {
          d6x: -18, d6y: -195, d6sx: 0.32, d6sy: 0.72, d6r: 260, d6w: 20, d6o: 0.85,
          duration: 0.18, ease: 'power1.inOut',
        })
        .to(s, {
          d6x: 210, d6y: -290, d6sx: 0.05, d6sy: 0.14, d6r: 560, d6w: 12, d6o: 0,
          duration: 0.24, ease: 'power2.in',
        });
      tl.add(deflateTl, '<0.04');

      // Glide smoothly left toward pump stance while 6 zips away (no dead pause!)
      tl.to(
        s,
        { charX: pumpStandX, rot: 0, duration: 0.52, ease: 'power2.inOut' },
        '<0.16'
      );

      // 5. Turn to PUMP & three squash-and-stretch pumps; 7 JIGGLES LIKE JELLY after EACH pump!
      addTurn(tl, 'pump', 0.95, '-=0.14');
      tl.call(
        () => {
          sound.setMusicLevel(0.09, 0.2);
        },
        undefined,
        '<'
      );

      const pumpSpecs: Array<{ target: number; jelly: number; num: 1 | 2 | 3 }> = [
        { target: 0.44, jelly: 0.22, num: 1 },
        { target: 0.78, jelly: 0.19, num: 2 },
        { target: 1.0, jelly: 0.24, num: 3 },
      ];

      pumpSpecs.forEach(({ target, jelly, num }) => {
        // Rise anticipation
        tl.to(
          s,
          {
            scaleY: 1.1,
            scaleX: 0.93,
            charY: -8,
            rot: -3,
            torsoBreath: 0.025,
            headBobY: -0.02,
            headTilt: -0.05,
            duration: 0.22,
            ease: 'power2.out',
          },
          num === 1 ? '-=0.06' : '-=0.12'
        );

        // Forceful downstroke squash
        tl.to(s, {
          scaleY: 0.84,
          scaleX: 1.14,
          charY: 4,
          rot: 5,
          torsoBreath: -0.024,
          headBobY: 0.024,
          headTilt: 0.07,
          duration: 0.18,
          ease: 'power3.in',
          onStart: () => {
            sound.playPump(num);
            fxRef.current?.spawnDustPuff(centerX + pumpStandX + 36, groundY - 2, 7, 22);
          },
        });

        // Inflate the 7 bigger (stretch overshoot -> jelly jiggle!)
        tl.to(
          s,
          {
            d7o: 1,
            d7sx: target * 0.94,
            d7sy: target * (num === 3 ? 1.24 : 1.14),
            d7y: num === 3 ? -22 : -8,
            duration: 0.19,
            ease: 'power2.out',
          },
          '<0.06'
        );

        // Character rebound while 7 jelly-jiggles!
        tl.to(
          s,
          {
            scaleY: 1,
            scaleX: 1,
            charY: 0,
            rot: 0,
            torsoBreath: 0,
            headBobY: 0,
            headTilt: 0,
            duration: 0.28,
            ease: 'elastic.out(1, 0.48)',
          },
          '<0.08'
        );
        tl.to(s, { d7y: 0, duration: 0.34, ease: 'bounce.out' }, '<');
        addJellyJiggle(tl, target, jelly, '<');

        if (num === 3) {
          tl.call(
            () => {
              sound.playLockChime();
              sound.setMusicLevel(0.28, 0.35);
              fxRef.current?.spawnPopSparks(sevenCenterPt.x, sevenCenterPt.y);
              fxRef.current?.spawnDustPuff(sevenCenterPt.x, sevenCenterPt.y + 42, 12, 50);
            },
            undefined,
            '<0.08'
          );
          // Sympathetic joyful hop across 2-0-2 as 7 locks in!
          (['d0', 'd1', 'd2'] as const).forEach((d, idx) => {
            tl.to(s, { [`${d}y`]: -14, duration: 0.14, ease: 'power2.out' }, `<${idx * 0.03}`).to(
              s,
              { [`${d}y`]: 0, duration: 0.32, ease: 'elastic.out(1, 0.45)' },
              '>'
            );
          });
        }
      });

      // 6. Overlapping glide & turn to PARTY + two big jumps (crouch -> stretch -> hang -> squash!)
      tl.to(s, { charX: 0, duration: 0.38, ease: 'power2.inOut' }, '-=0.14');
      addTurn(tl, 'party', 1.22, '-=0.34');
      tl.call(
        () => {
          fxRef.current?.spawnFallingConfetti(42);
        },
        undefined,
        '-=0.12'
      );

      const addJump = (peakHeight: number, isHigh: boolean, position?: string | number) => {
        const jTl = gsap.timeline();
        // Crouch anticipation
        jTl.to(s, {
          scaleY: 0.81,
          scaleX: 1.15,
          charY: 4,
          torsoBreath: -0.025,
          headBobY: 0.02,
          armSwing: -0.035,
          duration: 0.16,
          ease: 'power2.out',
        });
        // Explosive stretch upward
        jTl.to(s, {
          charY: -peakHeight,
          scaleY: 1.15,
          scaleX: 0.88,
          rot: isHigh ? -4 : 3.5,
          torsoBreath: 0.022,
          headBobY: -0.02,
          armSwing: 0.04,
          shadowScale: isHigh ? 0.5 : 0.58,
          shadowOpacity: isHigh ? 0.2 : 0.25,
          duration: isHigh ? 0.26 : 0.23,
          ease: 'power2.out',
          onStart: () => {
            sound.playJump(isHigh);
            fxRef.current?.spawnDustPuff(centerX, groundY - 2, 12, 38);
            sound.playFirework(isHigh ? 1.12 : 0.96);
            fxRef.current?.spawnFirework(
              window.innerWidth * (isHigh ? 0.5 : 0.22),
              window.innerHeight * (isHigh ? 0.15 : 0.22)
            );
            if (isHigh) {
              fxRef.current?.spawnFallingConfetti(32);
            }
          },
        });
        // Floaty hang time at apex!
        jTl.to(s, {
          charY: -peakHeight - 6,
          scaleY: 1.0,
          scaleX: 1.0,
          rot: isHigh ? 2.5 : -2,
          headBobY: 0.008,
          armSwing: -0.02,
          duration: 0.13,
          ease: 'sine.inOut',
        });
        // Accelerated drop stretching down
        jTl.to(s, {
          charY: 0,
          scaleY: 1.12,
          scaleX: 0.9,
          rot: 0,
          shadowScale: 1,
          shadowOpacity: 0.54,
          duration: isHigh ? 0.24 : 0.21,
          ease: 'power2.in',
        });
        // Deep squash on landing -> elastic settle!
        jTl.to(s, {
          scaleY: 0.79,
          scaleX: 1.18,
          charY: 3,
          headBobY: 0.025,
          armSwing: 0.032,
          duration: 0.08,
          ease: 'power2.out',
          onStart: () => {
            fxRef.current?.spawnDustPuff(centerX, groundY - 2, 12, 40);
          },
        });
        jTl.to(s, {
          scaleY: 1,
          scaleX: 1,
          charY: 0,
          headBobY: 0,
          armSwing: 0,
          duration: 0.28,
          ease: 'elastic.out(1, 0.45)',
        });
        tl.add(jTl, position);
      };

      addJump(Math.min(115, window.innerHeight * 0.13), false, '-=0.10');
      tl.call(
        () => {
          sound.playFirework(0.9);
          fxRef.current?.spawnFirework(window.innerWidth * 0.82, window.innerHeight * 0.18);
        },
        undefined,
        '-=0.58'
      );

      addJump(Math.min(142, window.innerHeight * 0.165), true, '-=0.16');
      tl.call(
        () => {
          sound.playFirework(0.95);
          fxRef.current?.spawnFirework(window.innerWidth * 0.16, window.innerHeight * 0.34);
        },
        undefined,
        '-=0.62'
      );
      tl.call(
        () => {
          sound.playFirework(1.0);
          fxRef.current?.spawnFirework(window.innerWidth * 0.85, window.innerHeight * 0.31);
        },
        undefined,
        '-=0.42'
      );

      // Joyful 2027 bounce wave during the party jumps
      (['d0', 'd1', 'd2', 'd7'] as const).forEach((d, idx) => {
        tl.to(
          s,
          { [`${d}y`]: -10, [`${d}r`]: idx % 2 === 0 ? 3 : -3, duration: 0.22, yoyo: true, repeat: 5, ease: 'sine.inOut' },
          '-=1.65'
        );
      });
    },
    [applyRigToDOM, baseCharHeight, groundBottomPx, poses, reducedMotion, switchPoseOpacity]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim().slice(0, 20);
    if (!cleaned) {
      setInputError(true);
      setInputShake(false);
      requestAnimationFrame(() => setInputShake(true));
      window.setTimeout(() => setInputShake(false), 450);
      inputRef.current?.focus();
      return;
    }

    sound.unlock();
    inputRef.current?.blur();
    setInputError(false);
    setActiveName(cleaned);
    setMode('playing');
    window.setTimeout(() => {
      runMasterTimeline(cleaned);
    }, 60);
  };

  const handleReplay = () => {
    sound.unlock();
    sound.stopCelebrationLoop();
    masterTlRef.current?.kill();
    if (hitstopTimerRef.current !== null) window.clearTimeout(hitstopTimerRef.current);
    if (writeTimeoutRef.current !== null) window.clearTimeout(writeTimeoutRef.current);
    fxRef.current?.clearParticles();
    setMode('idle');
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
  };

  const handleWatchSky = () => {
    sound.unlock();
    sound.setMusicLevel(0.24, 0.35);
    setMode('sky');
    fxRef.current?.spawnFirework(window.innerWidth * 0.3, window.innerHeight * 0.24);
    sound.playFirework(0.95);
  };

  // Single tap mutes/unmutes; triple-tap within 700ms toggles hidden 0.25x inspection speed!
  const handleMuteButtonClick = () => {
    sound.unlock();
    const now = performance.now();
    const recent = tapTimesRef.current.filter((ts) => now - ts < 700);
    recent.push(now);
    tapTimesRef.current = recent;

    if (recent.length >= 3) {
      tapTimesRef.current = [];
      setSlowDebug((prev) => !prev);
      return;
    }

    setMuted(sound.toggleMute());
  };

  return (
    <div
      className="relative w-full overflow-hidden bg-festive-base select-none"
      style={{ height: `${vpHeight}px` }}
      onPointerDown={handleSkyTap}
    >
      {/* Slowly drifting organic gradient layers with subtle parallax */}
      <div
        ref={bgParallaxRef}
        className="absolute -inset-8 pointer-events-none overflow-hidden"
        style={{ willChange: 'transform' }}
        aria-hidden="true"
      >
        <div
          className="absolute -top-[18%] -left-[22%] w-[90vw] h-[65vh] rounded-full aurora-drift-a"
          style={{
            background:
              'radial-gradient(circle, rgba(46,61,16,0.68) 0%, rgba(27,31,24,0.32) 48%, rgba(10,12,8,0) 76%)',
            filter: 'blur(42px)',
          }}
        />
        <div
          className="absolute top-[18%] -right-[24%] w-[95vw] h-[72vh] rounded-full aurora-drift-b"
          style={{
            background:
              'radial-gradient(circle, rgba(141,177,32,0.46) 0%, rgba(46,61,16,0.30) 45%, rgba(10,12,8,0) 74%)',
            filter: 'blur(52px)',
          }}
        />
        <div
          className="absolute -bottom-[20%] left-[6%] w-[105vw] h-[55vh] rounded-full aurora-drift-c"
          style={{
            background:
              'radial-gradient(circle, rgba(186,232,52,0.56) 0%, rgba(141,177,32,0.36) 42%, rgba(46,61,16,0) 76%)',
            filter: 'blur(46px)',
          }}
        />
      </div>

      <EffectsCanvas ref={fxRef} reducedMotion={reducedMotion} />

      <div
        ref={flashOverlayRef}
        className="fixed inset-0 pointer-events-none z-40 opacity-0"
        style={{
          background:
            'radial-gradient(circle at 72% 38%, rgba(255,255,255,0.95) 0%, rgba(215,255,104,0.52) 38%, rgba(141,177,32,0) 75%)',
          willChange: 'opacity',
        }}
        aria-hidden="true"
      />

      {/* Compact single-row top bar */}
      <header
        className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-4 sm:px-6 pointer-events-none"
        style={{
          paddingTop: 'max(14px, env(safe-area-inset-top))',
          height: 'calc(56px + env(safe-area-inset-top))',
        }}
      >
        <h1 className="font-display text-[15px] sm:text-base font-bold tracking-tight text-[#ECF6D2]/92 whitespace-nowrap truncate pr-3 drop-shadow-[0_1px_10px_rgba(0,0,0,0.65)]">
          Happy New Year from Philip
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          {slowDebug && (
            <span className="text-[11px] font-semibold tabular-nums text-[#E8FF99] bg-[#141A0C]/80 px-2 py-0.5 rounded-md ring-1 ring-[#C9F24D]/40">
              0.25×
            </span>
          )}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handleMuteButtonClick}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            className="pointer-events-auto min-w-[44px] min-h-[44px] rounded-full bg-[#12170C]/68 hover:bg-[#1E2712]/88 active:scale-95 text-[#E8F6C8] ring-1 ring-[#C6F440]/28 backdrop-blur-md flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-5 h-5 text-[#B4C495]" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Main GPU-accelerated stage */}
      <main
        ref={stageRef}
        className="relative w-full h-full overflow-hidden"
        style={{ willChange: 'transform' }}
      >
        <div
          className="absolute left-1/2 -translate-x-1/2 z-10 flex items-center justify-center pointer-events-none"
          style={{
            top: keyboardOpen ? '9%' : vpWidth < 640 ? '14%' : '8%',
            width: vpWidth < 640 ? '96vw' : 'min(92vw, 980px)',
            height: keyboardOpen ? '50%' : vpWidth < 640 ? '58%' : '64%',
          }}
        >
          <div
            className="w-full h-full"
            style={{
              transform:
                vpWidth < 640
                  ? 'scaleY(1.88)'
                  : vpWidth < 1024
                  ? 'scaleY(1.42)'
                  : 'scaleY(1.24)',
              transformOrigin: 'center center',
            }}
          >
            <BalloonDigits
              ref={balloonRef}
              interactive={mode === 'idle' || mode === 'sky'}
              onDigitTap={handleDigitTap}
              reducedMotion={reducedMotion}
            />
          </div>
        </div>

        {/* Soft lime ground bounce light */}
        <div
          className="absolute left-1/2 -translate-x-1/2 w-[82%] max-w-[540px] h-16 pointer-events-none z-10"
          style={{
            bottom: `${groundBottomPx - 26}px`,
            background:
              'radial-gradient(ellipse at center, rgba(214,255,98,0.34) 0%, rgba(141,177,32,0) 70%)',
          }}
          aria-hidden="true"
        />

        {/* Ambient ground shadow */}
        <div
          ref={shadowRef}
          className="absolute left-1/2 pointer-events-none z-10 rounded-full"
          style={{
            bottom: `${groundBottomPx - 12}px`,
            width: `${Math.round(baseCharHeight * 0.62)}px`,
            height: `${Math.round(baseCharHeight * 0.095)}px`,
            marginLeft: `-${Math.round(baseCharHeight * 0.31)}px`,
            background:
              'radial-gradient(ellipse at center, rgba(8,12,4,0.68) 0%, rgba(16,22,8,0.26) 55%, rgba(16,22,8,0) 80%)',
            willChange: 'transform, opacity',
            opacity: mode === 'loading' ? 0 : 0.52,
          }}
          aria-hidden="true"
        />

        {/* Tight contact shadow under slides */}
        <div
          ref={contactShadowRef}
          className="absolute left-1/2 pointer-events-none z-10 rounded-full"
          style={{
            bottom: `${groundBottomPx - 5}px`,
            width: `${Math.round(baseCharHeight * 0.36)}px`,
            height: `${Math.round(baseCharHeight * 0.045)}px`,
            marginLeft: `-${Math.round(baseCharHeight * 0.18)}px`,
            background:
              'radial-gradient(ellipse at center, rgba(4,7,2,0.82) 0%, rgba(8,12,4,0) 78%)',
            willChange: 'transform, opacity',
            opacity: mode === 'loading' ? 0 : 0.68,
          }}
          aria-hidden="true"
        />

        {/* Permanently mounted 6-pose canvas mesh-warp rig (transform + opacity only!) */}
        {poses && mode !== 'loading' && (
          <div
            ref={charWrapRef}
            className="absolute left-1/2 z-20 pointer-events-none"
            style={{
              bottom: `${groundBottomPx}px`,
              width: 0,
              height: 0,
              transformOrigin: '0 0',
              willChange: 'transform',
            }}
          >
            <CharacterMeshRig
              ref={meshRigRef}
              poses={poses}
              baseCharHeight={baseCharHeight}
            />
          </div>
        )}
      </main>

      {/* Self-writing headline across the sky right before card slides up */}
      {mode === 'writing' && (
        <div
          className="fixed inset-x-0 top-[44%] -translate-y-1/2 z-40 px-6 flex items-center justify-center pointer-events-none"
          aria-live="polite"
        >
          <p
            className="font-display font-extrabold text-center tracking-tight leading-tight animate-write-reveal drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]"
            style={{
              fontSize: 'clamp(1.9rem, 7.2vw, 3.6rem)',
              background:
                'linear-gradient(90deg, #FFFFFF 0%, #ECFFAD 48%, #F6D86E 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Happy New Year, {activeName}!
          </p>
        </div>
      )}

      {/* Fixed bottom input bar */}
      {mode === 'idle' && (
        <form
          onSubmit={handleSubmit}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed bottom-0 left-0 right-0 z-40 px-4 flex flex-col items-center"
          style={{
            paddingBottom: keyboardOpen ? '12px' : 'max(20px, env(safe-area-inset-bottom))',
          }}
          noValidate
        >
          <div
            className={`w-full max-w-[420px] flex items-center gap-2 p-1.5 rounded-2xl bg-[#10150B]/84 backdrop-blur-xl ring-1 transition-colors shadow-[0_14px_42px_rgba(0,0,0,0.48)] ${
              inputError ? 'ring-[#FF6B6B]/80' : 'ring-[#C8F642]/32 focus-within:ring-[#C8F642]/78'
            } ${inputShake ? 'animate-shake' : ''}`}
          >
            <input
              ref={inputRef}
              type="text"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value.slice(0, 20));
                if (inputError) setInputError(false);
              }}
              maxLength={20}
              placeholder="Type your name"
              aria-label="Type your name"
              autoComplete="given-name"
              enterKeyHint="go"
              className="flex-1 min-w-0 h-12 px-4 bg-transparent text-[#F6FAE9] placeholder-[#A8B88A]/75 text-base font-medium outline-none"
            />
            <button
              type="submit"
              className="h-12 px-5 rounded-xl bg-gradient-to-b from-[#BCE93B] to-[#9BC720] hover:brightness-105 active:scale-[0.96] text-[#0D1306] font-display font-bold text-sm tracking-tight flex items-center justify-center gap-1.5 transition-all shadow-[0_4px_18px_rgba(141,177,32,0.42)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Enter</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {inputError && (
            <p className="mt-1.5 text-xs font-medium text-[#FFA8A8]" role="alert">
              Please enter your name first
            </p>
          )}
        </form>
      )}

      {/* Subtle floating bottom controls for sky fireworks mode */}
      {mode === 'sky' && (
        <div
          className="fixed bottom-0 left-0 right-0 z-40 px-4 flex flex-col items-center gap-2 pointer-events-none"
          style={{ paddingBottom: 'max(18px, env(safe-area-inset-bottom))' }}
        >
          <p className="text-xs font-medium text-[#E4F7A4]/85 drop-shadow-[0_1px_8px_rgba(0,0,0,0.7)]">
            Tap anywhere in the sky for fireworks
          </p>
          <div className="flex items-center gap-2.5 pointer-events-auto">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setMode('card')}
              className="min-h-[44px] px-4 rounded-xl bg-gradient-to-b from-[#BCE93B] to-[#9BC720] active:scale-95 text-[#0D1306] font-semibold text-sm flex items-center gap-1.5 shadow-[0_6px_22px_rgba(141,177,32,0.4)] cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4" />
              <span>View Card</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handleReplay}
              className="min-h-[44px] px-4 rounded-xl bg-[#181D12]/88 backdrop-blur-md active:scale-95 text-[#E6F1CD] ring-1 ring-white/15 font-semibold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Replay</span>
            </button>
          </div>
        </div>
      )}

      {mode === 'loading' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 bg-festive-base">
          <p className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F0FAD4] text-center">
            Happy New Year
          </p>
          <p className="mt-1 text-sm font-medium text-[#C5EA56]/85">from Philip</p>

          <div className="mt-7 w-52 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8DB120] to-[#E2FF7C] transition-all duration-150 ease-out"
              style={{ width: `${Math.max(6, loadProgress)}%` }}
            />
          </div>

          <p className="mt-3 text-xs font-medium text-[#C9DBA2]/75 tabular-nums">
            {loadError ? loadError : `${loadProgress}%`}
          </p>
        </div>
      )}

      {mode === 'card' && (
        <CardModal
          name={activeName}
          cardDataUrl={cardDataUrl}
          cardBlob={cardBlob}
          onReplay={handleReplay}
          onWatchSky={handleWatchSky}
        />
      )}
    </div>
  );
}
