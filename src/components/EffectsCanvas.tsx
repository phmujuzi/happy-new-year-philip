import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export interface EffectsCanvasHandle {
  spawnDustPuff: (x: number, y: number, count?: number, spread?: number) => void;
  spawnAirJet: (x: number, y: number, dirX?: number, dirY?: number, count?: number) => void;
  spawnConfettiBurst: (x: number, y: number, count?: number) => void;
  spawnFallingConfetti: (count?: number) => void;
  spawnPopSparks: (x: number, y: number) => void;
  spawnFirework: (x: number, y: number, palette?: string[]) => void;
  clearParticles: () => void;
}

interface AmbientSparkle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
}

interface BokehOrb {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  color: string;
  phase: number;
}

interface Particle {
  kind: 'dust' | 'air' | 'confetti' | 'spark' | 'firework' | 'ring';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  w?: number;
  h?: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  vr: number;
  gravity: number;
  drag: number;
  trail?: Array<{ x: number; y: number }>;
  crackle?: boolean;
}

const CONFETTI_COLORS = [
  '#C8F642',
  '#8DB120',
  '#F5FFB8',
  '#FFFFFF',
  '#F8D258',
  '#E03A3E',
  '#A5D124',
];

const FIREWORK_PALETTES = [
  ['#D9FF66', '#FFFFFF', '#8DB120', '#F5D66B'],
  ['#FFE885', '#FFFFFF', '#FFAD42', '#D4FF4F'],
  ['#FFFFFF', '#C6FF40', '#FF5A5F', '#FFE58A'],
  ['#E2FF8A', '#9CE620', '#FFFFFF', '#F7C948'],
];

const BOKEH_COLORS = [
  'rgba(182, 232, 66, ',
  'rgba(141, 177, 32, ',
  'rgba(245, 255, 198, ',
  'rgba(218, 192, 82, ',
];

interface EffectsCanvasProps {
  reducedMotion?: boolean;
}

export const EffectsCanvas = forwardRef<EffectsCanvasHandle, EffectsCanvasProps>(
  ({ reducedMotion = false }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const particlesRef = useRef<Particle[]>([]);
    const sparklesRef = useRef<AmbientSparkle[]>([]);
    const bokehRef = useRef<BokehOrb[]>([]);
    const sizeRef = useRef({ w: 390, h: 844, dpr: 1 });
    // Adaptive performance multiplier (auto-reduces on low-end Android if frame drops occur)
    const qualityRef = useRef(1.0);
    const fpsAccumRef = useRef({ frames: 0, elapsed: 0 });

    const scaleCount = (n: number) => {
      const q = reducedMotion ? 0.45 : qualityRef.current;
      return Math.max(2, Math.round(n * q));
    };

    useImperativeHandle(ref, () => ({
      spawnDustPuff(x, y, count = 9, spread = 28) {
        const c = scaleCount(count);
        for (let i = 0; i < c; i++) {
          const angle = Math.PI + (Math.random() - 0.5) * Math.PI * 1.15;
          const speed = 18 + Math.random() * 68;
          particlesRef.current.push({
            kind: 'dust',
            x: x + (Math.random() - 0.5) * spread,
            y: y + (Math.random() - 0.5) * 6,
            vx: Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1) * 0.9,
            vy: -12 - Math.random() * 34,
            size: 7 + Math.random() * 14,
            color: i % 2 === 0 ? 'rgba(235, 255, 190, 0.72)' : 'rgba(176, 214, 72, 0.55)',
            alpha: 0.72,
            life: 0,
            maxLife: 0.42 + Math.random() * 0.34,
            rotation: 0,
            vr: 0,
            gravity: -18,
            drag: 0.92,
          });
        }
      },

      spawnAirJet(x, y, dirX = -1, dirY = 0.25, count = 16) {
        const c = scaleCount(count);
        const baseAngle = Math.atan2(dirY, dirX);
        for (let i = 0; i < c; i++) {
          const angle = baseAngle + (Math.random() - 0.5) * 0.72;
          const speed = 120 + Math.random() * 210;
          particlesRef.current.push({
            kind: 'air',
            x: x + (Math.random() - 0.5) * 10,
            y: y + (Math.random() - 0.5) * 10,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 8 + Math.random() * 18,
            color: i % 2 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(218, 255, 130, 0.65)',
            alpha: 0.78,
            life: 0,
            maxLife: 0.36 + Math.random() * 0.28,
            rotation: 0,
            vr: 0,
            gravity: -28,
            drag: 0.91,
          });
        }
      },

      spawnPopSparks(x, y) {
        particlesRef.current.push({
          kind: 'ring',
          x,
          y,
          vx: 0,
          vy: 0,
          size: 14,
          color: '#F3FFB5',
          alpha: 0.95,
          life: 0,
          maxLife: 0.46,
          rotation: 0,
          vr: 0,
          gravity: 0,
          drag: 1,
        });

        const c = scaleCount(30);
        for (let i = 0; i < c; i++) {
          const angle = (Math.PI * 2 * i) / c + (Math.random() - 0.5) * 0.25;
          const speed = 170 + Math.random() * 340;
          particlesRef.current.push({
            kind: 'spark',
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2.8 + Math.random() * 3.5,
            color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#F9DC67' : '#C8F642',
            alpha: 1,
            life: 0,
            maxLife: 0.42 + Math.random() * 0.34,
            rotation: angle,
            vr: 0,
            gravity: 230,
            drag: 0.94,
            trail: qualityRef.current > 0.65 ? [{ x, y }] : undefined,
          });
        }
      },

      spawnConfettiBurst(x, y, count = 88) {
        const c = scaleCount(count);
        for (let i = 0; i < c; i++) {
          const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.45;
          const speed = 120 + Math.random() * 430;
          const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
          particlesRef.current.push({
            kind: 'confetti',
            x: x + (Math.random() - 0.5) * 32,
            y: y + (Math.random() - 0.5) * 32,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 65,
            size: 6,
            w: 7 + Math.random() * 8,
            h: 4 + Math.random() * 5,
            color,
            alpha: 1,
            life: 0,
            maxLife: 2.0 + Math.random() * 1.6,
            rotation: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 14,
            gravity: 310 + Math.random() * 130,
            drag: 0.978,
          });
        }
      },

      spawnFallingConfetti(count = 42) {
        const { w } = sizeRef.current;
        const c = scaleCount(count);
        for (let i = 0; i < c; i++) {
          const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
          particlesRef.current.push({
            kind: 'confetti',
            x: Math.random() * w,
            y: -15 - Math.random() * 160,
            vx: (Math.random() - 0.5) * 65,
            vy: 60 + Math.random() * 110,
            size: 6,
            w: 7 + Math.random() * 8,
            h: 4 + Math.random() * 5,
            color,
            alpha: 0.95,
            life: 0,
            maxLife: 3.4 + Math.random() * 1.8,
            rotation: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 9,
            gravity: 65 + Math.random() * 45,
            drag: 0.992,
          });
        }
      },

      spawnFirework(x, y, palette) {
        const colors =
          palette ?? FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
        const q = reducedMotion ? 0.5 : qualityRef.current;

        // Expanding glowing shock ring
        particlesRef.current.push({
          kind: 'ring',
          x,
          y,
          vx: 0,
          vy: 0,
          size: 8,
          color: colors[0],
          alpha: 0.82,
          life: 0,
          maxLife: 0.52,
          rotation: 0,
          vr: 0,
          gravity: 0,
          drag: 1,
        });

        // Layered dual-shell chrysanthemum burst (inner gold core + outer long willow trails)
        const outerCount = Math.max(18, Math.round(36 * q));
        for (let i = 0; i < outerCount; i++) {
          const angle = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.12;
          const speed = 155 + Math.random() * 145;
          particlesRef.current.push({
            kind: 'firework',
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2.3 + Math.random() * 2.5,
            color: colors[i % colors.length],
            alpha: 1,
            life: 0,
            maxLife: 1.05 + Math.random() * 0.55,
            rotation: 0,
            vr: 0,
            gravity: 130,
            drag: 0.96,
            trail: q > 0.6 ? [{ x, y }] : undefined,
            crackle: i % 5 === 0 && q > 0.65,
          });
        }

        const innerCount = Math.max(10, Math.round(18 * q));
        for (let i = 0; i < innerCount; i++) {
          const angle = (Math.PI * 2 * i) / innerCount + (Math.random() - 0.5) * 0.2;
          const speed = 62 + Math.random() * 68;
          particlesRef.current.push({
            kind: 'firework',
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 1.9 + Math.random() * 1.9,
            color: '#FFFFFF',
            alpha: 0.95,
            life: 0,
            maxLife: 0.72 + Math.random() * 0.35,
            rotation: 0,
            vr: 0,
            gravity: 95,
            drag: 0.955,
            trail: q > 0.65 ? [{ x, y }] : undefined,
          });
        }
      },

      clearParticles() {
        particlesRef.current = [];
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = window.innerWidth;
        const h = window.innerHeight;
        sizeRef.current = { w, h, dpr };
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (sparklesRef.current.length === 0) {
          const count = Math.min(40, Math.max(20, Math.floor((w * h) / 16000)));
          sparklesRef.current = Array.from({ length: count }, () => ({
            x: Math.random() * w,
            y: Math.random() * h,
            r: 0.9 + Math.random() * 2.0,
            vx: (Math.random() - 0.5) * 8,
            vy: -5 - Math.random() * 13,
            phase: Math.random() * Math.PI * 2,
            speed: 1.2 + Math.random() * 2.1,
          }));
        }

        if (bokehRef.current.length === 0) {
          const bokehCount = Math.min(14, Math.max(8, Math.floor(w / 70)));
          bokehRef.current = Array.from({ length: bokehCount }, (_, idx) => ({
            x: Math.random() * w,
            y: Math.random() * h,
            r: 22 + Math.random() * 52,
            vx: (Math.random() - 0.5) * 6,
            vy: -3 - Math.random() * 7,
            alpha: 0.045 + Math.random() * 0.06,
            color: BOKEH_COLORS[idx % BOKEH_COLORS.length],
            phase: Math.random() * Math.PI * 2,
          }));
        }
      };

      resize();
      window.addEventListener('resize', resize);

      let rafId = 0;
      let last = performance.now();

      const loop = (now: number) => {
        const dtRaw = (now - last) / 1000;
        const dt = Math.min(0.05, Math.max(0.001, dtRaw));
        last = now;

        // Rolling adaptive quality monitor (smoothly throttles particles on low-end Android)
        const acc = fpsAccumRef.current;
        acc.frames++;
        acc.elapsed += dtRaw;
        if (acc.elapsed >= 0.8) {
          const fps = acc.frames / acc.elapsed;
          if (fps < 42 && qualityRef.current > 0.52) {
            qualityRef.current = Math.max(0.5, qualityRef.current - 0.14);
          } else if (fps > 56 && qualityRef.current < 1.0) {
            qualityRef.current = Math.min(1.0, qualityRef.current + 0.08);
          }
          acc.frames = 0;
          acc.elapsed = 0;
        }

        const { w, h } = sizeRef.current;
        const timeSec = now / 1000;

        ctx.clearRect(0, 0, w, h);

        // 1. Soft drifting bokeh depth orbs
        const bokehLimit = Math.ceil(bokehRef.current.length * qualityRef.current);
        for (let i = 0; i < bokehLimit; i++) {
          const b = bokehRef.current[i];
          if (!reducedMotion) {
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            if (b.y < -b.r * 2) {
              b.y = h + b.r * 2;
              b.x = Math.random() * w;
            }
            if (b.x < -b.r * 2) b.x = w + b.r * 2;
            if (b.x > w + b.r * 2) b.x = -b.r * 2;
          }
          const pulse = 0.78 + 0.22 * Math.sin(timeSec * 0.7 + b.phase);
          const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
          grad.addColorStop(0, `${b.color}${(b.alpha * pulse).toFixed(3)})`);
          grad.addColorStop(0.65, `${b.color}${(b.alpha * pulse * 0.35).toFixed(3)})`);
          grad.addColorStop(1, `${b.color}0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 2. Ambient floating sparkles
        const sparkleLimit = Math.ceil(sparklesRef.current.length * qualityRef.current);
        for (let i = 0; i < sparkleLimit; i++) {
          const s = sparklesRef.current[i];
          if (!reducedMotion) {
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            if (s.y < -10) {
              s.y = h + 10;
              s.x = Math.random() * w;
            }
            if (s.x < -10) s.x = w + 10;
            if (s.x > w + 10) s.x = -10;
          }

          const twinkle =
            0.25 + 0.75 * (0.5 + 0.5 * Math.sin(timeSec * s.speed + s.phase));
          const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3.4);
          grad.addColorStop(0, `rgba(248, 255, 200, ${twinkle * 0.85})`);
          grad.addColorStop(0.4, `rgba(176, 224, 68, ${twinkle * 0.35})`);
          grad.addColorStop(1, 'rgba(141, 177, 32, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3. Active particles (cap hard limit for low-end stability)
        const arr = particlesRef.current;
        if (arr.length > 340) {
          arr.splice(0, arr.length - 340);
        }

        for (let i = arr.length - 1; i >= 0; i--) {
          const p = arr[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            // Subtle end-of-life crackle flicker on firework tips
            if (p.crackle && arr.length < 280) {
              for (let c = 0; c < 3; c++) {
                const a = Math.random() * Math.PI * 2;
                const sp = 28 + Math.random() * 44;
                arr.push({
                  kind: 'spark',
                  x: p.x,
                  y: p.y,
                  vx: Math.cos(a) * sp,
                  vy: Math.sin(a) * sp,
                  size: 1.6,
                  color: '#FFFFFF',
                  alpha: 0.9,
                  life: 0,
                  maxLife: 0.22 + Math.random() * 0.14,
                  rotation: 0,
                  vr: 0,
                  gravity: 80,
                  drag: 0.92,
                });
              }
            }
            arr.splice(i, 1);
            continue;
          }

          const t = p.life / p.maxLife;
          const fade = 1 - t;

          if (p.kind === 'ring') {
            const radius = p.size + t * 155;
            ctx.save();
            ctx.globalAlpha = fade * p.alpha;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1, 6 * fade);
            ctx.beginPath();
            ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            continue;
          }

          const dragStep = Math.pow(p.drag, dt * 60);
          p.vx *= dragStep;
          p.vy *= dragStep;
          p.vy += p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rotation += p.vr * dt;

          if (p.kind === 'dust' || p.kind === 'air') {
            ctx.save();
            ctx.globalAlpha = fade * fade * p.alpha;
            const r = p.size * (0.65 + t * (p.kind === 'air' ? 1.55 : 1.15));
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
            g.addColorStop(0, p.color);
            g.addColorStop(1, 'rgba(141, 177, 32, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (p.kind === 'confetti') {
            ctx.save();
            ctx.globalAlpha = (t > 0.72 ? (1 - t) / 0.28 : 1) * p.alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            const flip = Math.cos(p.life * 9.5 + p.rotation);
            ctx.scale(1, Math.max(0.18, Math.abs(flip)));
            ctx.fillStyle = p.color;
            ctx.fillRect(-(p.w || 8) / 2, -(p.h || 5) / 2, p.w || 8, p.h || 5);
            ctx.restore();
          } else if (p.kind === 'spark' || p.kind === 'firework') {
            if (p.trail) {
              p.trail.push({ x: p.x, y: p.y });
              const maxTrail = p.kind === 'firework' ? 10 : 5;
              if (p.trail.length > maxTrail) {
                p.trail.shift();
              }
              ctx.save();
              ctx.strokeStyle = p.color;
              ctx.lineCap = 'round';
              for (let k = 1; k < p.trail.length; k++) {
                const frac = k / p.trail.length;
                ctx.globalAlpha = fade * frac * 0.82;
                ctx.lineWidth = p.size * frac;
                ctx.beginPath();
                ctx.moveTo(p.trail[k - 1].x, p.trail[k - 1].y);
                ctx.lineTo(p.trail[k].x, p.trail[k].y);
                ctx.stroke();
              }
              ctx.restore();
            }

            ctx.save();
            ctx.globalAlpha = fade * p.alpha;
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (0.6 + fade * 0.5), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }, [reducedMotion]);

    return (
      <canvas
        ref={canvasRef}
        className="fixed inset-0 w-full h-full pointer-events-none z-30"
        aria-hidden="true"
      />
    );
  }
);

EffectsCanvas.displayName = 'EffectsCanvas';
