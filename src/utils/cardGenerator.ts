import { DIGIT_PATHS } from '../components/BalloonDigits';
import type { PoseAsset } from './chromaKey';

function drawStarGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha = 0.95
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;

  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 2.2);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  halo.addColorStop(0.35, 'rgba(215, 255, 104, 0.55)');
  halo.addColorStop(1, 'rgba(141, 177, 32, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, size * 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  const s = size;
  const i = s * 0.2;
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(i, -i, s, 0);
  ctx.quadraticCurveTo(i, i, 0, s);
  ctx.quadraticCurveTo(-i, i, -s, 0);
  ctx.quadraticCurveTo(-i, -i, 0, -s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFireworkGraphic(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  colors: string[]
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const rays = 36;
  for (let i = 0; i < rays; i++) {
    const angle = (Math.PI * 2 * i) / rays + (i % 2 === 0 ? 0.03 : -0.02);
    const len = radius * (i % 3 === 0 ? 0.6 : 1.0);
    const color = colors[i % colors.length];
    const ex = Math.cos(angle) * len;
    const ey = Math.sin(angle) * len;

    const grad = ctx.createLinearGradient(0, 0, ex, ey);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.45, `${color}88`);
    grad.addColorStop(1, color);

    ctx.strokeStyle = grad;
    ctx.lineWidth = i % 3 === 0 ? 2.6 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * len * 0.16, Math.sin(angle) * len * 0.16);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex, ey, i % 3 === 0 ? 2.8 : 4.0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGlossyDigit(
  ctx: CanvasRenderingContext2D,
  glyph: '2' | '0' | '7',
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  idx: number
): void {
  const data = DIGIT_PATHS[glyph];
  const bodyPath = new Path2D(data.d);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);

  // Soft wide lime atmospheric aura
  ctx.save();
  ctx.shadowColor = 'rgba(155, 209, 38, 0.62)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = 'rgba(141, 177, 32, 0.28)';
  ctx.fill(bodyPath, 'evenodd');
  ctx.restore();

  // Deeper double-bevel 3D extrusion shadows
  ctx.save();
  ctx.translate(3.8, 7.2);
  ctx.fillStyle = 'rgba(12, 18, 4, 0.88)';
  ctx.fill(bodyPath, 'evenodd');
  ctx.restore();

  ctx.save();
  ctx.translate(2.0, 3.8);
  ctx.fillStyle = 'rgba(28, 40, 10, 0.92)';
  ctx.fill(bodyPath, 'evenodd');
  ctx.restore();

  // Main metallic chrome-balloon foil gradient
  const foil = ctx.createLinearGradient(10 + idx * 4, 0, 90 - idx * 3, 185);
  foil.addColorStop(0.0, '#F8FFC4');
  foil.addColorStop(0.15, '#C9F73E');
  foil.addColorStop(0.33, '#8DB120');
  foil.addColorStop(0.5, '#354A0F');
  foil.addColorStop(0.68, '#9EC928');
  foil.addColorStop(0.85, '#DCFF6B');
  foil.addColorStop(1.0, '#26340C');

  ctx.fillStyle = foil;
  ctx.fill(bodyPath, 'evenodd');

  // Vertical metallic horizon sheen clipped inside balloon silhouette
  ctx.save();
  ctx.clip(bodyPath, 'evenodd');

  const sheen = ctx.createLinearGradient(0, 0, 0, 188);
  sheen.addColorStop(0.0, 'rgba(255,255,255,0.48)');
  sheen.addColorStop(0.22, 'rgba(228,255,143,0.18)');
  sheen.addColorStop(0.46, 'rgba(20,29,6,0.38)');
  sheen.addColorStop(0.55, 'rgba(192,240,52,0.38)');
  sheen.addColorStop(0.76, 'rgba(40,55,14,0.25)');
  sheen.addColorStop(1.0, 'rgba(210,251,91,0.44)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 105, 195);

  const pillow = ctx.createRadialGradient(32, 48, 4, 50, 94, 76);
  pillow.addColorStop(0.0, 'rgba(255,255,255,0.48)');
  pillow.addColorStop(0.38, 'rgba(208,249,88,0.16)');
  pillow.addColorStop(0.84, 'rgba(25,35,9,0.30)');
  pillow.addColorStop(1.0, 'rgba(10,12,8,0.50)');
  ctx.fillStyle = pillow;
  ctx.fillRect(0, 0, 105, 195);

  ctx.restore();

  // Bright metallic rim stroke
  const rim = ctx.createLinearGradient(0, 0, 100, 185);
  rim.addColorStop(0, '#FAFFD2');
  rim.addColorStop(0.35, '#A5D624');
  rim.addColorStop(0.7, '#202D09');
  rim.addColorStop(1, '#E2FF7C');
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.stroke(bodyPath);

  if (data.innerHole) {
    ctx.strokeStyle = 'rgba(16, 22, 4, 0.65)';
    ctx.lineWidth = 4.6;
    ctx.stroke(new Path2D(data.innerHole));
  }

  ctx.strokeStyle = 'rgba(20, 28, 6, 0.46)';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (const c of data.creases) {
    ctx.stroke(new Path2D(c));
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(221, 255, 114, 0.62)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(217, 255, 110, 0.78)';
  ctx.shadowBlur = 5;
  for (const r of data.rimBounce) {
    ctx.stroke(new Path2D(r));
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(235, 255, 173, 0.42)';
  ctx.lineWidth = 6.0;
  ctx.lineCap = 'round';
  for (const s of data.specularSide) {
    ctx.stroke(new Path2D(s));
  }
  ctx.restore();

  for (const s of data.specularTop) {
    const p = new Path2D(s);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#FFFFFF';
    ctx.shadowBlur = 6;
    ctx.stroke(p);
    ctx.restore();

    ctx.strokeStyle = 'rgba(251, 255, 234, 0.96)';
    ctx.lineWidth = 2.9;
    ctx.lineCap = 'round';
    ctx.stroke(p);
  }

  for (const g of data.glints) {
    drawStarGlint(ctx, g.x, g.y, 11 * g.s, 0.98);
  }

  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a premium 1080x1920 PNG greeting card with gold-lime double frame,
 * layered fireworks, confetti, glossy chrome 2027, lime-rimmed party character,
 * and crisp typographic hierarchy. Preview renders this exact PNG byte-for-byte.
 */
export async function generateGreetingCard(
  name: string,
  partyPose: PoseAsset
): Promise<{ blob: Blob; dataUrl: string }> {
  const W = 1080;
  const H = 1920;
  const safeName = name.trim().slice(0, 20);

  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize card canvas');

  // 1. Blended background matching app palette
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0.0, '#0A0C08');
  bgGrad.addColorStop(0.24, '#131710');
  bgGrad.addColorStop(0.46, '#1B1F18');
  bgGrad.addColorStop(0.68, '#2E3D10');
  bgGrad.addColorStop(0.86, '#567016');
  bgGrad.addColorStop(1.0, '#8DB120');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Soft depth glow blooms
  const glowA = ctx.createRadialGradient(220, 420, 20, 220, 420, 560);
  glowA.addColorStop(0, 'rgba(141, 177, 32, 0.28)');
  glowA.addColorStop(1, 'rgba(141, 177, 32, 0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, W, H);

  const glowB = ctx.createRadialGradient(860, 560, 20, 860, 560, 520);
  glowB.addColorStop(0, 'rgba(202, 245, 78, 0.22)');
  glowB.addColorStop(1, 'rgba(46, 61, 16, 0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, W, H);

  const glowFloor = ctx.createRadialGradient(540, 1260, 40, 540, 1260, 620);
  glowFloor.addColorStop(0, 'rgba(195, 242, 68, 0.36)');
  glowFloor.addColorStop(1, 'rgba(141, 177, 32, 0)');
  ctx.fillStyle = glowFloor;
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle bokeh & layered fireworks
  const seeded = (n: number) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < 14; i++) {
    const bx = seeded(i * 5 + 3) * W;
    const by = seeded(i * 5 + 7) * 1400;
    const br = 55 + seeded(i * 5 + 9) * 95;
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    g.addColorStop(0, 'rgba(218, 255, 118, 0.08)');
    g.addColorStop(1, 'rgba(141, 177, 32, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  drawFireworkGraphic(ctx, 185, 225, 148, ['#E5FF8E', '#FFFFFF', '#F7D25E']);
  drawFireworkGraphic(ctx, 905, 250, 134, ['#FFFFFF', '#C6F440', '#FFD86B']);
  drawFireworkGraphic(ctx, 845, 765, 92, ['#E5FF8E', '#FF857D', '#FFFFFF']);
  drawFireworkGraphic(ctx, 210, 790, 86, ['#FFFFFF', '#C6F440', '#FFE58A']);

  // Ambient sparkles
  for (let i = 0; i < 48; i++) {
    const sx = seeded(i * 3 + 1) * W;
    const sy = seeded(i * 3 + 2) * 1400;
    const sr = 2 + seeded(i * 3 + 3) * 4.5;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 3.5);
    g.addColorStop(0, 'rgba(248, 255, 200, 0.85)');
    g.addColorStop(1, 'rgba(141, 177, 32, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Celebratory confetti ribbons framing the sides & upper air (clear of face/text)
  const confettiColors = ['#D6FF5A', '#FFFFFF', '#F9D65C', '#E03A3E', '#8DB120'];
  for (let i = 0; i < 52; i++) {
    const cx = 60 + seeded(i * 7 + 11) * (W - 120);
    const cy = 120 + seeded(i * 7 + 13) * 1180;
    if (cx > 320 && cx < 760 && cy > 670 && cy < 1260) continue;
    if (cx > 120 && cx < 960 && cy > 205 && cy < 640) continue;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(seeded(i * 7 + 17) * Math.PI * 2);
    ctx.fillStyle = confettiColors[i % confettiColors.length];
    ctx.globalAlpha = 0.78 + seeded(i * 7 + 19) * 0.22;
    const cw = 14 + seeded(i * 7 + 23) * 10;
    const ch = 7 + seeded(i * 7 + 29) * 5;
    ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    ctx.restore();
  }

  // 3. Glossy chrome-balloon "2027"
  const digits: Array<'2' | '0' | '7'> = ['2', '0', '2', '7'];
  const digitScaleX = 2.2;
  const digitScaleY = 2.34;
  const gap = 222;
  const totalWidth = 3 * gap + 100 * digitScaleX;
  const startX = (W - totalWidth) / 2;
  const digitsTopY = 212;

  digits.forEach((d, idx) => {
    drawGlossyDigit(ctx, d, startX + idx * gap, digitsTopY, digitScaleX, digitScaleY, idx);
  });

  // 4. Grounded contact shadow + subtle lime rim glow + Party character
  const charMaxHeight = 640;
  const charMaxWidth = 660;
  const scale = Math.min(charMaxHeight / partyPose.height, charMaxWidth / partyPose.width);
  const drawW = partyPose.width * scale;
  const drawH = partyPose.height * scale;
  const charFootY = 1314;
  const charX = (W - drawW) / 2;
  const charY = charFootY - drawH;

  // Ambient wider floor shadow
  const shadow = ctx.createRadialGradient(W / 2, charFootY + 8, 16, W / 2, charFootY + 8, 210);
  shadow.addColorStop(0, 'rgba(8, 12, 4, 0.65)');
  shadow.addColorStop(0.55, 'rgba(18, 26, 8, 0.28)');
  shadow.addColorStop(1, 'rgba(18, 26, 8, 0)');
  ctx.fillStyle = shadow;
  ctx.save();
  ctx.translate(W / 2, charFootY + 8);
  ctx.scale(1, 0.2);
  ctx.beginPath();
  ctx.arc(0, 0, 210, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tight dark contact shadow under slides
  ctx.fillStyle = 'rgba(6, 10, 3, 0.52)';
  ctx.save();
  ctx.translate(W / 2, charFootY + 2);
  ctx.scale(1, 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle lime rim glow on party sprite
  ctx.save();
  ctx.shadowColor = 'rgba(202, 248, 66, 0.42)';
  ctx.shadowBlur = 22;
  ctx.drawImage(partyPose.canvas, charX, charY, drawW, drawH);
  ctx.restore();

  ctx.drawImage(partyPose.canvas, charX, charY, drawW, drawH);

  // 5. Frosted dark message panel with gold-lime hairline edge
  const panelX = 76;
  const panelY = 1352;
  const panelW = W - 152;
  const panelH = 468;

  ctx.save();
  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 38);
  const panelFill = ctx.createLinearGradient(0, panelY, 0, panelY + panelH);
  panelFill.addColorStop(0, 'rgba(12, 16, 9, 0.88)');
  panelFill.addColorStop(1, 'rgba(16, 22, 11, 0.95)');
  ctx.fillStyle = panelFill;
  ctx.fill();

  const panelBorder = ctx.createLinearGradient(panelX, panelY, panelX + panelW, panelY + panelH);
  panelBorder.addColorStop(0, 'rgba(247, 214, 92, 0.62)');
  panelBorder.addColorStop(0.5, 'rgba(201, 242, 77, 0.42)');
  panelBorder.addColorStop(1, 'rgba(247, 214, 92, 0.62)');
  ctx.strokeStyle = panelBorder;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textMaxW = panelW - 96;

  // Title: "Happy New Year, {name}!" (shrink cleanly for long names)
  const titleText = `Happy New Year, ${safeName}!`;
  let titleSize = 66;
  ctx.font = `800 ${titleSize}px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif`;
  while (titleSize > 32 && ctx.measureText(titleText).width > textMaxW) {
    titleSize -= 2;
    ctx.font = `800 ${titleSize}px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif`;
  }

  const titleGrad = ctx.createLinearGradient(
    panelX + 90,
    panelY + 55,
    panelX + panelW - 90,
    panelY + 130
  );
  titleGrad.addColorStop(0, '#FFFFFF');
  titleGrad.addColorStop(0.52, '#E9FF9E');
  titleGrad.addColorStop(1, '#F7DC74');
  ctx.fillStyle = titleGrad;
  ctx.fillText(titleText, W / 2, panelY + 98);

  // Body wish (exact requested wording)
  const wishText =
    'May 2027 pop your problems and pump up your wins. Wishing you health, money, peace and endless reasons to smile.';
  const bodySize = 34;
  const bodyLineH = 50;
  ctx.font = `500 ${bodySize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = 'rgba(241, 246, 230, 0.94)';
  const lines = wrapText(ctx, wishText, textMaxW);
  const blockH = lines.length * bodyLineH;
  const bodyCenterY = panelY + 242;
  const firstLineY = bodyCenterY - blockH / 2 + bodyLineH / 2;

  lines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, firstLineY + idx * bodyLineH);
  });

  // Gold-lime hairline divider
  const divY = panelY + 356;
  const divGrad = ctx.createLinearGradient(panelX + 160, divY, panelX + panelW - 160, divY);
  divGrad.addColorStop(0, 'rgba(247, 214, 92, 0)');
  divGrad.addColorStop(0.5, 'rgba(247, 214, 92, 0.65)');
  divGrad.addColorStop(1, 'rgba(247, 214, 92, 0)');
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(panelX + 150, divY);
  ctx.lineTo(panelX + panelW - 150, divY);
  ctx.stroke();

  // Sign-off: "From Philip to {name}"
  const signText = `From Philip to ${safeName}`;
  let signSize = 38;
  ctx.font = `700 ${signSize}px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif`;
  while (signSize > 24 && ctx.measureText(signText).width > textMaxW) {
    signSize -= 2;
    ctx.font = `700 ${signSize}px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif`;
  }
  ctx.fillStyle = '#D1F55C';
  ctx.fillText(signText, W / 2, panelY + 410);

  // 6. Top quiet edition label
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(244, 232, 168, 0.86)';
  ctx.fillText('2026  ·  2027', W / 2, 128);

  // 7. Premium outer double gold-lime ornamental frame + corner stars
  const frameGrad = ctx.createLinearGradient(0, 0, W, H);
  frameGrad.addColorStop(0, '#F5D66B');
  frameGrad.addColorStop(0.32, '#C8F642');
  frameGrad.addColorStop(0.66, '#8DB120');
  frameGrad.addColorStop(1, '#F7DC74');

  ctx.save();
  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 52);
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 5;
  ctx.stroke();

  drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 40);
  ctx.strokeStyle = 'rgba(245, 224, 132, 0.4)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // Four delicate corner star glints on the frame
  drawStarGlint(ctx, 64, 64, 18, 0.92);
  drawStarGlint(ctx, W - 64, 64, 18, 0.92);
  drawStarGlint(ctx, 64, H - 64, 18, 0.92);
  drawStarGlint(ctx, W - 64, H - 64, 18, 0.92);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to export PNG card'));
      },
      'image/png',
      1
    );
  });

  const dataUrl = canvas.toDataURL('image/png');
  return { blob, dataUrl };
}
