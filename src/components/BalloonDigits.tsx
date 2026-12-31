import React, { forwardRef, useImperativeHandle, useRef } from 'react';

export type DigitSlot = 'd0' | 'd1' | 'd2' | 'd6' | 'd7';

export interface BalloonDigitsHandle {
  setDigitTransform: (slot: DigitSlot, transform: string, opacity?: number) => void;
  setDigitWrinkle: (slot: DigitSlot, scale: number) => void;
  setFlash: (opacity: number) => void;
  getDigitScreenPoint: (slot: DigitSlot, normX: number, normY: number) => { x: number; y: number } | null;
}

/**
 * Inflated bold foil-balloon digit geometry in local 100x200 coordinate space.
 * Deeper bevels, brighter Fresnel rims, and crisp specular foil highlights.
 */
export const DIGIT_PATHS: Record<
  '2' | '0' | '6' | '7',
  {
    d: string;
    innerHole?: string;
    specularTop: string[];
    specularSide: string[];
    rimBounce: string[];
    creases: string[];
    glints: Array<{ x: number; y: number; s: number; delay: string }>;
    cx: number;
    cy: number;
  }
> = {
  '2': {
    d: 'M 14 58 C 14 22 33 8 54 8 C 77 8 92 24 92 50 C 92 74 79 94 58 118 L 43 135 L 80 135 C 91 135 96 144 96 156 C 96 170 89 180 77 180 L 18 180 C 8 180 4 172 5 160 C 6 146 14 134 26 118 L 52 84 C 60 72 64 62 64 51 C 64 40 59 34 51 34 C 43 34 39 42 38 56 C 37 68 30 74 22 73 C 16 72 14 66 14 58 Z',
    specularTop: [
      'M 23 48 C 25 27 38 16 55 16 C 67 16 75 21 79 30',
      'M 21 154 C 24 146 31 141 42 141 L 73 141',
    ],
    specularSide: [
      'M 80 42 C 83 56 79 74 67 92',
      'M 28 134 L 46 108',
    ],
    rimBounce: [
      'M 18 172 L 76 172 C 84 172 88 166 89 158',
      'M 68 58 C 68 74 58 92 42 114',
    ],
    creases: [
      'M 52 34 C 50 38 51 42 54 44',
      'M 42 135 C 45 140 44 146 40 150',
    ],
    glints: [
      { x: 35, y: 24, s: 1.05, delay: '0s' },
      { x: 76, y: 152, s: 0.72, delay: '1.1s' },
    ],
    cx: 50,
    cy: 94,
  },
  '0': {
    d: 'M 50 8 C 80 8 96 34 96 94 C 96 154 80 180 50 180 C 20 180 4 154 4 94 C 4 34 20 8 50 8 Z M 50 48 C 39 48 34 65 34 94 C 34 123 39 140 50 140 C 61 140 66 123 66 94 C 66 65 61 48 50 48 Z',
    innerHole:
      'M 50 46 C 37 46 32 64 32 94 C 32 124 37 142 50 142 C 63 142 68 124 68 94 C 68 64 63 46 50 46 Z',
    specularTop: [
      'M 20 56 C 24 27 36 16 53 16 C 65 16 74 22 79 34',
      'M 16 94 C 16 116 19 138 25 152',
    ],
    specularSide: ['M 82 54 C 86 70 86 116 80 138'],
    rimBounce: [
      'M 29 164 C 36 171 45 173 55 172 C 70 170 80 158 84 140',
      'M 34 66 C 30 78 29 108 34 122',
    ],
    creases: ['M 50 8 L 50 20', 'M 50 168 L 50 180'],
    glints: [
      { x: 28, y: 31, s: 1.15, delay: '0.6s' },
      { x: 76, y: 146, s: 0.8, delay: '1.8s' },
    ],
    cx: 50,
    cy: 94,
  },
  '6': {
    d: 'M 63 8 C 76 8 84 16 83 28 C 82 40 73 46 61 46 C 48 46 40 56 38 78 C 44 70 53 66 64 66 C 85 66 96 86 96 122 C 96 158 78 180 51 180 C 20 180 5 154 5 104 C 5 40 27 8 63 8 Z M 51 102 C 42 102 36 112 36 126 C 36 140 42 148 51 148 C 61 148 66 140 66 126 C 66 112 61 102 51 102 Z',
    innerHole:
      'M 51 100 C 40 100 34 111 34 126 C 34 141 40 150 51 150 C 62 150 68 141 68 126 C 68 111 62 100 51 100 Z',
    specularTop: [
      'M 22 68 C 28 36 42 17 62 16',
      'M 32 90 C 39 79 51 74 63 75 C 74 76 81 82 85 94',
    ],
    specularSide: [
      'M 18 106 C 17 128 21 149 29 162',
      'M 86 112 C 87 128 84 144 78 156',
    ],
    rimBounce: ['M 28 164 C 37 172 51 174 64 169 C 77 164 85 151 87 136'],
    creases: ['M 38 78 C 43 82 46 88 45 94', 'M 51 168 L 51 180'],
    glints: [
      { x: 34, y: 34, s: 1.0, delay: '0.3s' },
      { x: 75, y: 92, s: 0.9, delay: '1.5s' },
    ],
    cx: 50,
    cy: 94,
  },
  '7': {
    d: 'M 14 12 L 82 12 C 92 12 97 20 96 34 C 95 46 89 60 80 78 L 56 130 C 49 145 45 160 41 171 C 38 179 30 182 22 179 C 12 175 8 166 13 154 L 44 82 C 50 68 56 56 61 48 L 20 48 C 10 48 5 40 5 30 C 5 19 9 12 14 12 Z',
    specularTop: ['M 17 21 L 78 21 C 85 21 88 26 88 33', 'M 47 92 L 66 52'],
    specularSide: ['M 22 154 L 49 92', 'M 80 54 C 75 68 68 82 60 100'],
    rimBounce: ['M 24 170 C 31 172 35 168 38 160 L 62 102', 'M 17 42 L 54 42'],
    creases: ['M 61 48 C 56 52 54 56 55 61', 'M 34 152 C 38 156 38 160 35 164'],
    glints: [
      { x: 26, y: 24, s: 1.0, delay: '0.2s' },
      { x: 78, y: 31, s: 1.2, delay: '0.9s' },
      { x: 32, y: 158, s: 0.78, delay: '1.7s' },
    ],
    cx: 50,
    cy: 94,
  },
};

const SLOT_OFFSET_X: Record<DigitSlot, number> = {
  d0: 10,
  d1: 112,
  d2: 214,
  d6: 316,
  d7: 316,
};

interface DigitGroupProps {
  glyph: '2' | '0' | '6' | '7';
  slot: DigitSlot;
  offsetX: number;
  visibleInitially?: boolean;
  setRef: (el: SVGGElement | null) => void;
  setWrinkleRef?: (el: SVGGElement | null) => void;
  onTap?: (slot: DigitSlot) => void;
  interactive?: boolean;
}

const DigitGroup: React.FC<DigitGroupProps> = ({
  glyph,
  slot,
  offsetX,
  visibleInitially = true,
  setRef,
  setWrinkleRef,
  onTap,
  interactive = false,
}) => {
  const data = DIGIT_PATHS[glyph];
  return (
    <g transform={`translate(${offsetX}, 26)`}>
      <g
        ref={setRef}
        style={{
          transformOrigin: `${data.cx}px ${data.cy}px`,
          opacity: visibleInitially ? 1 : 0,
          willChange: 'transform, opacity',
        }}
      >
        <g ref={setWrinkleRef}>
          {/* Soft wide ambient lime aura */}
          <path
            d={data.d}
            fillRule="evenodd"
            fill="#9BD126"
            opacity="0.28"
            filter="url(#balloonOuterGlow)"
          />

          {/* Deeper 3D double-bevel extrusion shadow */}
          <path
            d={data.d}
            fillRule="evenodd"
            fill="#111805"
            transform="translate(3.8, 7.2)"
            opacity="0.88"
          />
          <path
            d={data.d}
            fillRule="evenodd"
            fill="#24310C"
            transform="translate(2.0, 3.8)"
            opacity="0.92"
          />

          {/* Main chrome-balloon body */}
          <path
            d={data.d}
            fillRule="evenodd"
            fill={`url(#foilGrad-${slot})`}
            stroke="url(#rimStroke)"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />

          {/* Moving sweeping foil reflection band */}
          <path
            d={data.d}
            fillRule="evenodd"
            fill="url(#movingSheen)"
            opacity="0.52"
          />

          {/* Vertical metallic horizon reflection */}
          <path
            d={data.d}
            fillRule="evenodd"
            fill="url(#chromeSheen)"
            opacity="0.62"
          />

          {/* Inflated radial pillow dome */}
          <path
            d={data.d}
            fillRule="evenodd"
            fill="url(#pillowGlow)"
            opacity="0.58"
          />

          {/* Inner-hole deep bevel contour (0 and 6) */}
          {data.innerHole && (
            <>
              <path
                d={data.innerHole}
                fill="none"
                stroke="#101604"
                strokeWidth="4.8"
                opacity="0.65"
              />
              <path
                d={data.innerHole}
                fill="none"
                stroke="#D8FF6B"
                strokeWidth="1.2"
                transform="translate(-1, -1)"
                opacity="0.35"
              />
            </>
          )}

          {/* Foil pinch crease dimples */}
          {data.creases.map((c, idx) => (
            <path
              key={idx}
              d={c}
              fill="none"
              stroke="#141C06"
              strokeWidth="2.6"
              strokeLinecap="round"
              opacity="0.46"
            />
          ))}

          {/* Bottom-right warm lime rim bounce light */}
          {data.rimBounce.map((r, idx) => (
            <path
              key={idx}
              d={r}
              fill="none"
              stroke="#DDFF72"
              strokeWidth="4.6"
              strokeLinecap="round"
              opacity="0.56"
              filter="url(#softBlur)"
            />
          ))}

          {/* Secondary soft reflection streak */}
          {data.specularSide.map((s, idx) => (
            <path
              key={idx}
              d={s}
              fill="none"
              stroke="#EBFFAD"
              strokeWidth="6.8"
              strokeLinecap="round"
              opacity="0.42"
              filter="url(#softBlur)"
            />
          ))}

          {/* Primary sharp glossy balloon specular highlight ribbons */}
          {data.specularTop.map((s, idx) => (
            <g key={idx}>
              <path
                d={s}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="6.8"
                strokeLinecap="round"
                opacity="0.48"
                filter="url(#softBlur)"
              />
              <path
                d={s}
                fill="none"
                stroke="#FBFFEA"
                strokeWidth="3.2"
                strokeLinecap="round"
                opacity="0.96"
              />
            </g>
          ))}

          {/* Twinkling 4-point star glints */}
          {data.glints.map((g, idx) => (
            <g key={idx} transform={`translate(${g.x}, ${g.y}) scale(${g.s})`}>
              <g className="glint-twinkle" style={{ animationDelay: g.delay }}>
                <path
                  d="M 0 -10 C 0.8 -2.5 2.5 -0.8 10 0 C 2.5 0.8 0.8 2.5 0 10 C -0.8 2.5 -2.5 0.8 -10 0 C -2.5 -0.8 -0.8 -2.5 0 -10 Z"
                  fill="#FFFFFF"
                  filter="url(#glintGlow)"
                />
                <circle cx="0" cy="0" r="2.2" fill="#FFFFFF" />
              </g>
            </g>
          ))}
        </g>

        {/* Comfortable invisible tap target so users can jiggle & squeak each balloon */}
        {interactive && (
          <path
            d={data.d}
            fill="transparent"
            className="pointer-events-auto cursor-pointer"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTap?.(slot);
            }}
          />
        )}
      </g>
    </g>
  );
};

interface BalloonDigitsProps {
  className?: string;
  interactive?: boolean;
  onDigitTap?: (slot: DigitSlot) => void;
  reducedMotion?: boolean;
}

export const BalloonDigits = forwardRef<BalloonDigitsHandle, BalloonDigitsProps>(
  ({ className = '', interactive = false, onDigitTap, reducedMotion = false }, ref) => {
    const svgRef = useRef<SVGSVGElement | null>(null);
    const groupRefs = useRef<Record<DigitSlot, SVGGElement | null>>({
      d0: null,
      d1: null,
      d2: null,
      d6: null,
      d7: null,
    });
    const wrinkleGroupRef = useRef<SVGGElement | null>(null);
    const displacementRef = useRef<SVGFEDisplacementMapElement | null>(null);
    const flashRef = useRef<SVGPolygonElement | null>(null);

    useImperativeHandle(ref, () => ({
      setDigitTransform(slot, transform, opacity) {
        const el = groupRefs.current[slot];
        if (!el) return;
        el.style.transform = transform;
        if (opacity !== undefined) {
          el.style.opacity = String(opacity);
        }
      },
      setDigitWrinkle(slot, scale) {
        if (slot !== 'd6') return;
        const g = wrinkleGroupRef.current;
        const disp = displacementRef.current;
        if (!g || !disp) return;
        if (scale <= 0.2 || reducedMotion) {
          g.removeAttribute('filter');
        } else {
          disp.setAttribute('scale', scale.toFixed(1));
          g.setAttribute('filter', 'url(#rubberWrinkle)');
        }
      },
      setFlash(opacity) {
        if (flashRef.current) {
          flashRef.current.style.opacity = String(opacity);
        }
      },
      getDigitScreenPoint(slot, normX, normY) {
        const svg = svgRef.current;
        if (!svg) return null;
        const rect = svg.getBoundingClientRect();
        const vbW = 426;
        const vbH = 240;
        const scaleX = rect.width / vbW;
        const scaleY = rect.height / vbH;
        const renderScale = Math.min(scaleX, scaleY);
        const renderW = vbW * renderScale;
        const originX = rect.left + (rect.width - renderW) / 2;

        // Account cleanly for vertical stretch transforms on the outer wrapper
        const svgX = SLOT_OFFSET_X[slot] + normX * 100;
        const svgY = 26 + normY * 200;
        return {
          x: originX + svgX * renderScale,
          y: rect.top + (svgY / vbH) * rect.height,
        };
      },
    }));

    return (
      <svg
        ref={svgRef}
        viewBox="0 0 426 240"
        preserveAspectRatio="xMidYMid meet"
        className={`w-full h-full overflow-visible select-none pointer-events-none ${className}`}
        aria-label="New Year balloons"
      >
        <defs>
          <filter id="balloonOuterGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <filter id="softBlur" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.4" />
          </filter>
          <filter id="glintGlow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="2.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Rubber deflation wrinkle filter (only attached to digit 6 during deflation) */}
          <filter id="rubberWrinkle" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence
              type="turbulence"
              baseFrequency="0.06 0.14"
              numOctaves="2"
              seed="4"
              result="turb"
            />
            <feDisplacementMap
              ref={displacementRef}
              in="SourceGraphic"
              in2="turb"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          {/* Distinct slightly-shifted foil gradients per digit */}
          {(['d0', 'd1', 'd2', 'd6', 'd7'] as DigitSlot[]).map((slot, idx) => (
            <linearGradient
              key={slot}
              id={`foilGrad-${slot}`}
              x1={`${10 + idx * 4}%`}
              y1="0%"
              x2={`${85 - idx * 3}%`}
              y2="100%"
            >
              <stop offset="0%" stopColor="#F8FFC4" />
              <stop offset="15%" stopColor="#C9F73E" />
              <stop offset="33%" stopColor="#8DB120" />
              <stop offset="50%" stopColor="#354A0F" />
              <stop offset="68%" stopColor="#9EC928" />
              <stop offset="85%" stopColor="#DCFF6B" />
              <stop offset="100%" stopColor="#26340C" />
            </linearGradient>
          ))}

          {/* Moving sweeping foil reflection */}
          <linearGradient id="movingSheen" x1="-100%" y1="0%" x2="20%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="44%" stopColor="#F7FFE0" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.68" />
            <stop offset="56%" stopColor="#D7FF68" stopOpacity="0" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            {!reducedMotion && (
              <animateTransform
                attributeName="gradientTransform"
                type="translate"
                values="-1.2 0; 2.2 0; -1.2 0"
                dur="6.8s"
                repeatCount="indefinite"
              />
            )}
          </linearGradient>

          <linearGradient id="chromeSheen" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop offset="20%" stopColor="#E4FF8F" stopOpacity="0.24" />
            <stop offset="46%" stopColor="#141D06" stopOpacity="0.52" />
            <stop offset="55%" stopColor="#C0F034" stopOpacity="0.56" />
            <stop offset="76%" stopColor="#28370E" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#D2FB5B" stopOpacity="0.62" />
          </linearGradient>

          <radialGradient id="pillowGlow" cx="32%" cy="26%" r="68%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
            <stop offset="36%" stopColor="#D0F958" stopOpacity="0.28" />
            <stop offset="80%" stopColor="#192309" stopOpacity="0.44" />
            <stop offset="100%" stopColor="#0A0C08" stopOpacity="0.62" />
          </radialGradient>

          <linearGradient id="rimStroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FAFFD2" stopOpacity="0.98" />
            <stop offset="35%" stopColor="#A5D624" stopOpacity="0.78" />
            <stop offset="70%" stopColor="#202D09" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#E2FF7C" stopOpacity="0.94" />
          </linearGradient>
        </defs>

        <DigitGroup
          glyph="2"
          slot="d0"
          offsetX={SLOT_OFFSET_X.d0}
          interactive={interactive}
          onTap={onDigitTap}
          setRef={(el) => {
            groupRefs.current.d0 = el;
          }}
        />
        <DigitGroup
          glyph="0"
          slot="d1"
          offsetX={SLOT_OFFSET_X.d1}
          interactive={interactive}
          onTap={onDigitTap}
          setRef={(el) => {
            groupRefs.current.d1 = el;
          }}
        />
        <DigitGroup
          glyph="2"
          slot="d2"
          offsetX={SLOT_OFFSET_X.d2}
          interactive={interactive}
          onTap={onDigitTap}
          setRef={(el) => {
            groupRefs.current.d2 = el;
          }}
        />
        <DigitGroup
          glyph="6"
          slot="d6"
          offsetX={SLOT_OFFSET_X.d6}
          visibleInitially
          interactive={interactive}
          onTap={onDigitTap}
          setWrinkleRef={(el) => {
            wrinkleGroupRef.current = el;
          }}
          setRef={(el) => {
            groupRefs.current.d6 = el;
          }}
        />
        <DigitGroup
          glyph="7"
          slot="d7"
          offsetX={SLOT_OFFSET_X.d7}
          visibleInitially={false}
          interactive={interactive}
          onTap={onDigitTap}
          setRef={(el) => {
            groupRefs.current.d7 = el;
          }}
        />

        {/* Quick pop flash starburst */}
        <polygon
          ref={flashRef}
          points="332,96 346,120 374,116 352,132 362,158 338,140 314,158 324,132 302,116 330,120"
          fill="#FFFFFF"
          opacity="0"
          filter="url(#glintGlow)"
        />
      </svg>
    );
  }
);

BalloonDigits.displayName = 'BalloonDigits';
