/*
 * Shared 15-Agent Seamless-Loop Canvas2D Avatar Renderers (512x512)
 * Every animation satisfies frame(t=0) === frame(t=1) with zero ping-pong.
 * Zero external dependencies. Safe for Orca sandboxed-ui panels and headless Canvas export.
 */
(function (root) {
  'use strict';

  const SIZE = 512;
  const CX = 256;
  const CY = 256;

  // Standard 24x24 OpenAI 6-petal interwoven blossom geometry path
  const OPENAI_PATH =
    'M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z';

  // Crisp 35x33 Grok xAI black-hole slash mark paths
  const GROK_PATHS = [
    'M13.68 18.88L25.04 10.67C25.56 10.29 26.29 10.48 26.47 11.09C27.84 15.65 26.82 20.89 23.16 24.55C19.5 28.21 14.37 29.27 9.73 27.79L14.54 22.98C16.22 23.51 18.14 23.13 19.47 21.8C20.95 20.32 21.25 18.08 20.36 16.29L13.68 18.88Z',
    'M29.43 6.27L34.04 1.66C34.39 1.31 33.99 0.72 33.54 0.93L22.58 6.13C17.8 4.48 12.22 5.56 8.37 9.41C4.52 13.26 3.56 18.92 5.48 23.73L1.02 28.19C0.66 28.55 1.07 29.14 1.52 28.92L12.11 23.78C12.18 23.75 12.26 23.72 12.33 23.68L10.35 21.7C8.44 19.35 8.59 15.9 10.79 13.7C12.87 11.62 16.05 11.34 18.43 12.87L29.43 6.27Z'
  ];

  // Metadata for all 15 supported AI agents
  const AGENTS = [
    { id: 'claude', name: 'Claude Code', zhName: 'Claude Code', accent: '#D97757', match: ['claude', 'claude-code', 'anthropic'] },
    { id: 'codex', name: 'Codex / OpenAI', zhName: 'Codex / OpenAI', accent: '#10B981', match: ['codex', 'openai', 'gpt'] },
    { id: 'kimi', name: 'Kimi', zhName: 'Kimi 月之暗面', accent: '#38BDF8', match: ['kimi', 'kimi-code', 'moonshot'] },
    { id: 'gemini', name: 'Gemini', zhName: 'Gemini / AGY', accent: '#9B72CB', match: ['gemini', 'antigravity', 'agy', 'google'] },
    { id: 'deepseek', name: 'DeepSeek', zhName: 'DeepSeek 深度求索', accent: '#4D6BFE', match: ['deepseek', 'ds'] },
    { id: 'grok', name: 'Grok', zhName: 'Grok xAI', accent: '#CBD5E1', match: ['grok', 'xai'] },
    { id: 'cursor', name: 'Cursor', zhName: 'Cursor', accent: '#93C5FD', match: ['cursor'] },
    { id: 'minimax', name: 'MiniMax', zhName: 'MiniMax 海螺', accent: '#F43F5E', match: ['minimax', 'minimax-code', 'hailuo'] },
    { id: 'trae', name: 'Trae', zhName: 'Trae', accent: '#FF244C', match: ['trae', 'trae-cn'] },
    { id: 'copilot', name: 'GitHub Copilot', zhName: 'GitHub Copilot', accent: '#38BDF8', match: ['copilot', 'github-copilot'] },
    { id: 'qwen', name: 'Qwen', zhName: 'Qwen 通义千问', accent: '#8B5CF6', match: ['qwen', 'qwen-code', 'tongyi'] },
    { id: 'zcode', name: 'ZCode / GLM', zhName: 'ZCode / 智谱', accent: '#06B6D4', match: ['zcode', 'glm', 'zhipu'] },
    { id: 'qoder', name: 'Qoder', zhName: 'Qoder', accent: '#A855F7', match: ['qoder'] },
    { id: 'codebuddy', name: 'CodeBuddy', zhName: 'CodeBuddy', accent: '#14B8A6', match: ['codebuddy', 'workbuddy'] },
    { id: 'orca', name: 'Orca', zhName: 'Orca 虎鲸', accent: '#38BDF8', match: ['orca'] }
  ];

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawBg(ctx, c1, c2, glowColor, glowAlpha, gx, gy, gr) {
    const bg = ctx.createLinearGradient(0, 0, SIZE, SIZE);
    bg.addColorStop(0, c1);
    bg.addColorStop(1, c2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, SIZE, SIZE);

    const g = ctx.createRadialGradient(gx || CX, gy || CY, 10, gx || CX, gy || CY, gr || 260);
    g.addColorStop(0, glowColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = glowAlpha === undefined ? 0.28 : glowAlpha;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.restore();
  }

  function drawSpark4(ctx, x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Reusable offscreen buffer for crescent masking (Kimi)
  let moonCanvas = null;
  function getMoonCanvas() {
    if (moonCanvas) return moonCanvas;
    if (typeof document !== 'undefined') {
      moonCanvas = document.createElement('canvas');
      moonCanvas.width = 400;
      moonCanvas.height = 400;
      return moonCanvas;
    }
    return null;
  }

  // 1. CLAUDE CODE
  function drawClaude(ctx, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
    drawBg(ctx, '#221712', '#100B09', '#E07A57', 0.26, CX, CY + 20, 270);

    drawSpark4(ctx, 86, 94, 15 + 5 * Math.sin(t * Math.PI * 2), '#F2A285', 0.55 + 0.35 * pulse);
    drawSpark4(ctx, 428, 108, 13 + 5 * Math.sin((t + 0.5) * Math.PI * 2), '#D97757', 0.5 + 0.35 * (1 - pulse));

    let jumpY = 0;
    let sx = 1;
    let sy = 1;
    if (t >= 0.05 && t <= 0.45) {
      const u = (t - 0.05) / 0.40;
      const arc = Math.sin(u * Math.PI);
      jumpY = -36 * arc;
      const ss = Math.sin(u * Math.PI * 2) * 0.04;
      sx = 1 - 0.045 * arc + ss * 0.3;
      sy = 1 + 0.05 * arc - ss * 0.3;
    } else {
      const br = Math.sin(t * Math.PI * 2) * 0.015;
      sx = 1 + br;
      sy = 1 - br;
    }

    let blink = 0;
    if (t >= 0.68 && t <= 0.84) {
      blink = Math.sin(((t - 0.68) / 0.16) * Math.PI);
    }

    ctx.save();
    const shScale = 1 + jumpY / 260;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(CX, 422, 144 * shScale, 20 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const P = 30;
    const cols = 13;
    const rows = 9;
    const gw = cols * P;
    const gh = rows * P;

    ctx.save();
    ctx.translate(CX, 402 + jumpY);
    ctx.scale(sx, sy);
    ctx.translate(-gw / 2, -gh);

    const bodyGrad = ctx.createLinearGradient(0, 0, 0, gh);
    bodyGrad.addColorStop(0, '#EA8C6B');
    bodyGrad.addColorStop(0.45, '#D97757');
    bodyGrad.addColorStop(1, '#BE5C3E');

    function px(c, r, w, h, color) {
      ctx.fillStyle = color;
      roundRect(ctx, c * P + 1, r * P + 1, w * P - 2, h * P - 2, 5);
      ctx.fill();
    }

    ctx.shadowColor = 'rgba(217, 119, 87, 0.35)';
    ctx.shadowBlur = 22;

    px(1, 0, 11, 7, bodyGrad);
    px(0, 2, 1.3, 2.5, bodyGrad);
    px(11.7, 2, 1.3, 2.5, bodyGrad);

    const legLift = jumpY < -5 ? -6 : 0;
    px(1.5, 6.7, 1.5, 2.2 + legLift / P, '#A74B30');
    px(4.0, 6.7, 1.5, 2.2 + legLift / P, bodyGrad);
    px(7.5, 6.7, 1.5, 2.2 + legLift / P, bodyGrad);
    px(10.0, 6.7, 1.5, 2.2 + legLift / P, '#A74B30');

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#F5A98D';
    ctx.globalAlpha = 0.45;
    roundRect(ctx, 1 * P + 8, 6, 11 * P - 16, 12, 5);
    ctx.fill();
    ctx.globalAlpha = 1;

    const eyeH = Math.max(6, 1.85 * P * (1 - 0.88 * blink));
    const eyeY = 2.2 * P + (1.85 * P - eyeH) / 2;
    const eyeW = 1.15 * P;
    ctx.fillStyle = '#181210';
    roundRect(ctx, 3.1 * P, eyeY, eyeW, eyeH, 5);
    ctx.fill();
    roundRect(ctx, 8.75 * P, eyeY, eyeW, eyeH, 5);
    ctx.fill();

    if (blink < 0.4) {
      ctx.fillStyle = '#FFF5EE';
      ctx.globalAlpha = 0.85 * (1 - blink / 0.4);
      ctx.fillRect(3.1 * P + 5, eyeY + 5, 7, 7);
      ctx.fillRect(8.75 * P + 5, eyeY + 5, 7, 7);
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = '#FF9C84';
    ctx.globalAlpha = 0.55;
    roundRect(ctx, 2.0 * P, 4.35 * P, 1.2 * P, 0.55 * P, 4);
    ctx.fill();
    roundRect(ctx, 9.8 * P, 4.35 * P, 1.2 * P, 0.55 * P, 4);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // 2. CODEX / OPENAI (Exact 60deg 6-fold seamless continuous rotation)
  function drawCodex(ctx, t) {
    drawBg(ctx, '#07221B', '#040C0B', '#10B981', 0.34, CX, CY, 250);

    ctx.save();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.24)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(CX, CY, 214, 0, Math.PI * 2);
    ctx.stroke();

    const rotRad = t * (Math.PI / 3);
    ctx.translate(CX, CY);
    ctx.rotate(rotRad);
    for (let i = 0; i < 6; i++) {
      const a = i * (Math.PI / 3);
      ctx.fillStyle = 'rgba(110, 231, 183, 0.88)';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 214, Math.sin(a) * 214, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    const scale = 16.0;
    ctx.scale(scale, scale);
    ctx.translate(-12, -12);

    const p = new Path2D(OPENAI_PATH);
    ctx.shadowColor = 'rgba(52, 211, 153, 0.52)';
    ctx.shadowBlur = 22;
    const g = ctx.createLinearGradient(0, 0, 24, 24);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.55, '#E6FFF6');
    g.addColorStop(1, '#A7F3D0');
    ctx.fillStyle = g;
    ctx.fill(p, 'evenodd');
    ctx.restore();
  }

  // 3. KIMI (Luminous crescent moon + 4-pt star + tilted comet orbit with front/back occlusion)
  function drawKimi(ctx, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
    drawBg(ctx, '#0A1538', '#040814', '#388BFF', 0.36, CX, CY, 255);

    const stars = [
      [90, 108, 5, 0.0],
      [422, 96, 6, 0.33],
      [108, 414, 4.5, 0.66],
      [420, 400, 5.5, 0.2],
      [70, 260, 4, 0.5],
      [444, 232, 4.2, 0.8]
    ];
    for (const [sx, sy, sr, ph] of stars) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((t + ph) * Math.PI * 2));
      drawSpark4(ctx, sx, sy, sr * (0.8 + 0.4 * a), '#BAE6FD', a);
    }

    const orbitRx = 204;
    const orbitRy = 76;
    const tilt = -0.38;
    const ang = t * Math.PI * 2;

    function drawOrbitArc(backHalf) {
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(tilt);
      ctx.beginPath();
      const startA = backHalf ? Math.PI : 0;
      const endA = backHalf ? Math.PI * 2 : Math.PI;
      for (let i = 0; i <= 48; i++) {
        const a = startA + (endA - startA) * (i / 48);
        const x = Math.cos(a) * orbitRx;
        const y = Math.sin(a) * orbitRy;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = backHalf ? 'rgba(96, 165, 250, 0.26)' : 'rgba(147, 197, 253, 0.58)';
      ctx.lineWidth = backHalf ? 5 : 6;
      ctx.stroke();

      const steps = 48;
      ctx.lineCap = 'round';
      for (let k = steps; k >= 1; k--) {
        const a1 = (ang - k * 0.025 + Math.PI * 4) % (Math.PI * 2);
        const a2 = (ang - (k - 1) * 0.025 + Math.PI * 4) % (Math.PI * 2);
        const isBack = a1 >= Math.PI;
        if (isBack !== backHalf) continue;
        if (Math.abs(a2 - a1) > 1) continue;
        const frac = 1 - k / steps;
        ctx.strokeStyle = '#7DD3FC';
        ctx.globalAlpha = Math.pow(frac, 1.7) * (backHalf ? 0.52 : 0.94);
        ctx.lineWidth = 2 + 12 * frac;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a1) * orbitRx, Math.sin(a1) * orbitRy);
        ctx.lineTo(Math.cos(a2) * orbitRx, Math.sin(a2) * orbitRy);
        ctx.stroke();
      }
      const headA = (ang + Math.PI * 4) % (Math.PI * 2);
      if ((headA >= Math.PI) === backHalf) {
        ctx.globalAlpha = backHalf ? 0.72 : 1;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(Math.cos(headA) * orbitRx, Math.sin(headA) * orbitRy, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawOrbitArc(true);

    ctx.save();
    ctx.translate(CX, CY + Math.sin(t * Math.PI * 2) * 5);
    const moonR = 152;
    ctx.shadowColor = 'rgba(56, 189, 248, 0.6)';
    ctx.shadowBlur = 28;

    const mc = getMoonCanvas();
    if (mc) {
      const mctx = mc.getContext('2d');
      mctx.clearRect(0, 0, 400, 400);
      const mg = mctx.createLinearGradient(50, 50, 340, 350);
      mg.addColorStop(0, '#FFFFFF');
      mg.addColorStop(0.45, '#C7E8FF');
      mg.addColorStop(1, '#3B82F6');
      mctx.fillStyle = mg;
      mctx.beginPath();
      mctx.arc(200, 200, moonR, 0, Math.PI * 2);
      mctx.fill();
      mctx.globalCompositeOperation = 'destination-out';
      mctx.beginPath();
      mctx.arc(258, 166, moonR * 0.84, 0, Math.PI * 2);
      mctx.fill();
      mctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(mc, -200, -200);
    }

    ctx.shadowColor = 'rgba(125, 211, 252, 0.9)';
    ctx.shadowBlur = 20;
    drawSpark4(ctx, 56, -24, 44 + 6 * pulse, '#FFFFFF', 1);
    drawSpark4(ctx, 56, -24, 28 + 4 * pulse, '#7DD3FC', 0.72);
    ctx.restore();

    drawOrbitArc(false);
  }

  // 4. GEMINI (4-pt sparkle + 360deg gradient aura + 4 satellites orbiting 90deg seamlessly)
  function drawGemini(ctx, t) {
    drawBg(ctx, '#0E1130', '#060716', '#6D52F5', 0.34, CX, CY, 250);

    const orbitR = 194;
    const rot90 = t * (Math.PI / 2);
    const cols = ['#60A5FA', '#C084FC', '#F472B6', '#38BDF8'];
    for (let i = 0; i < 4; i++) {
      const a = rot90 + i * (Math.PI / 2) + Math.PI / 4;
      const x = CX + Math.cos(a) * orbitR;
      const y = CY + Math.sin(a) * orbitR;
      const sz = 16 + 4 * Math.sin(t * Math.PI * 2 + i * (Math.PI / 2));
      drawSpark4(ctx, x, y, sz, cols[i], 0.92);
    }

    ctx.save();
    const ga = t * Math.PI * 2;
    const haloGrad = ctx.createLinearGradient(
      CX + Math.cos(ga) * 200,
      CY + Math.sin(ga) * 200,
      CX - Math.cos(ga) * 200,
      CY - Math.sin(ga) * 200
    );
    haloGrad.addColorStop(0, 'rgba(66, 133, 244, 0.38)');
    haloGrad.addColorStop(0.5, 'rgba(168, 85, 247, 0.38)');
    haloGrad.addColorStop(1, 'rgba(244, 114, 182, 0.38)');
    ctx.strokeStyle = haloGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(CX, CY, 194, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(CX, CY);
    const sc = 1 + 0.045 * Math.sin(t * Math.PI * 2);
    ctx.scale(sc, sc);
    const R = 190;
    const grad = ctx.createLinearGradient(
      Math.cos(ga) * R,
      Math.sin(ga) * R,
      -Math.cos(ga) * R,
      -Math.sin(ga) * R
    );
    grad.addColorStop(0, '#38BDF8');
    grad.addColorStop(0.32, '#4285F4');
    grad.addColorStop(0.68, '#9B72CB');
    grad.addColorStop(1, '#F472B6');

    ctx.shadowColor = 'rgba(139, 92, 246, 0.72)';
    ctx.shadowBlur = 32;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -R);
    ctx.bezierCurveTo(6, -42, 42, -6, R, 0);
    ctx.bezierCurveTo(42, 6, 6, 42, 0, R);
    ctx.bezierCurveTo(-6, 42, -42, 6, -R, 0);
    ctx.bezierCurveTo(-42, -6, -6, -42, 0, -R);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    const inner = ctx.createRadialGradient(0, 0, 2, 0, 0, 96);
    inner.addColorStop(0, 'rgba(255,255,255,0.92)');
    inner.addColorStop(0.45, 'rgba(224,242,254,0.35)');
    inner.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = inner;
    ctx.fill();
    ctx.restore();
  }

  // 5. DEEPSEEK (Blue whale swimming on sine wave + wagging tail + spout + bubbles + blink)
  function drawDeepSeek(ctx, t) {
    drawBg(ctx, '#0C2B66', '#061332', '#3B82F6', 0.36, CX, CY + 10, 270);

    const bubbles = [
      { x: 108, ph: 0.0, r: 10 },
      { x: 394, ph: 0.35, r: 13 },
      { x: 146, ph: 0.68, r: 7 },
      { x: 362, ph: 0.82, r: 8 }
    ];
    for (const b of bubbles) {
      const u = (t + b.ph) % 1;
      const y = 470 - u * 430;
      const x = b.x + Math.sin(u * Math.PI * 4) * 10;
      const alpha = Math.sin(u * Math.PI) * 0.58;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#93C5FD';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, b.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x - b.r * 0.3, y - b.r * 0.3, b.r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const bobY = Math.sin(t * Math.PI * 2) * 12;
    const pitch = Math.cos(t * Math.PI * 2) * 0.045;
    const tailWag = Math.sin((t - 0.18) * Math.PI * 2) * 0.16;

    ctx.save();
    ctx.translate(CX - 4, CY + 24 + bobY);
    ctx.scale(1.12, 1.12);
    ctx.rotate(pitch);

    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const u = (t + k * 0.5) % 1;
        const sx = -26 + side * (u * 46);
        const sy = -114 - 4 * u * (1 - u) * 58;
        ctx.save();
        ctx.globalAlpha = Math.sin(u * Math.PI) * 0.9;
        ctx.fillStyle = '#93C5FD';
        ctx.beginPath();
        ctx.arc(sx, sy, 8.5 * (1 - 0.3 * u), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(106, 20);
    ctx.rotate(tailWag);
    const tailGrad = ctx.createLinearGradient(0, -80, 90, 40);
    tailGrad.addColorStop(0, '#4D6BFE');
    tailGrad.addColorStop(1, '#2563EB');
    ctx.fillStyle = tailGrad;
    ctx.shadowColor = 'rgba(59, 130, 246, 0.45)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(-14, 6);
    ctx.bezierCurveTo(22, -16, 46, -68, 72, -88);
    ctx.bezierCurveTo(86, -60, 74, -22, 42, -2);
    ctx.bezierCurveTo(78, 8, 94, 34, 84, 56);
    ctx.bezierCurveTo(50, 56, 18, 34, -14, 22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const wGrad = ctx.createLinearGradient(-150, -130, 120, 110);
    wGrad.addColorStop(0, '#60A5FA');
    wGrad.addColorStop(0.45, '#4D6BFE');
    wGrad.addColorStop(1, '#2948D8');
    ctx.shadowColor = 'rgba(77, 107, 254, 0.52)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = wGrad;
    ctx.beginPath();
    ctx.moveTo(-162, 16);
    ctx.bezierCurveTo(-164, -84, -84, -126, 4, -118);
    ctx.bezierCurveTo(84, -110, 116, -42, 122, 24);
    ctx.bezierCurveTo(106, 76, 44, 104, -36, 104);
    ctx.bezierCurveTo(-124, 104, -160, 68, -162, 16);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(-68, -74, 52, 22, -0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.moveTo(-152, 46);
    ctx.bezierCurveTo(-124, 62, -74, 54, -46, 36);
    ctx.bezierCurveTo(-40, 68, -2, 88, 52, 82);
    ctx.bezierCurveTo(14, 104, -60, 108, -112, 86);
    ctx.bezierCurveTo(-136, 76, -148, 62, -152, 46);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(-22, 62);
    ctx.rotate(Math.sin(t * Math.PI * 2) * 0.12);
    ctx.fillStyle = '#3B5BFF';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-24, 30, -14, 64, 16, 56);
    ctx.bezierCurveTo(34, 48, 36, 16, 20, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    let blink = 0;
    if (t >= 0.72 && t <= 0.84) blink = Math.sin(((t - 0.72) / 0.12) * Math.PI);
    const ex = -96;
    const ey = 2;
    ctx.fillStyle = '#0B1228';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 14, Math.max(3, 15 * (1 - 0.85 * blink)), 0, 0, Math.PI * 2);
    ctx.fill();
    if (blink < 0.4) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 4, ey - 5, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 6. GROK (xAI slash mark + 360deg luminous comet arc + metallic diagonal sheen)
  function drawGrok(ctx, t) {
    drawBg(ctx, '#11131A', '#050507', '#94A3B8', 0.24, CX, CY, 250);

    const ringR = 186;
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(CX, CY, ringR, 0, Math.PI * 2);
    ctx.stroke();

    const ang = t * Math.PI * 2 - Math.PI / 4;
    const steps = 64;
    ctx.lineCap = 'round';
    for (let k = steps; k >= 1; k--) {
      const a1 = ang - k * 0.026;
      const a2 = ang - (k - 1) * 0.026;
      const frac = 1 - k / steps;
      ctx.strokeStyle = k < 10 ? '#FFFFFF' : '#CBD5E1';
      ctx.globalAlpha = Math.pow(frac, 1.9) * 0.92;
      ctx.lineWidth = 2 + 10 * frac;
      ctx.beginPath();
      ctx.arc(CX, CY, ringR, a1, a2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(CX + Math.cos(ang) * ringR, CY + Math.sin(ang) * ringR, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    const scale = 10.6;
    ctx.translate(CX - 17.5 * scale, CY - 16.5 * scale);
    ctx.scale(scale, scale);

    const sweep = -15 + t * 65;
    const sheen = ctx.createLinearGradient(sweep - 12, 33, sweep + 12, 0);
    sheen.addColorStop(0, '#CBD5E1');
    sheen.addColorStop(0.45, '#FFFFFF');
    sheen.addColorStop(0.55, '#F8FAFC');
    sheen.addColorStop(1, '#CBD5E1');

    ctx.shadowColor = 'rgba(255, 255, 255, 0.4)';
    ctx.shadowBlur = 20;
    ctx.fillStyle = sheen;
    for (const d of GROK_PATHS) {
      ctx.fill(new Path2D(d));
    }
    ctx.restore();
  }

  // 7. CURSOR (3D isometric hexagon cube + white cursor wedge + 360deg neon perimeter trace)
  function drawCursor(ctx, t) {
    drawBg(ctx, '#14161F', '#07080B', '#64748B', 0.28, CX, CY, 250);

    const R = 200;
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + i * (Math.PI / 3);
      pts.push([CX + Math.cos(a) * R, CY + Math.sin(a) * R]);
    }

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;

    const topG = ctx.createLinearGradient(CX, CY - R, CX, CY);
    topG.addColorStop(0, '#525866');
    topG.addColorStop(1, '#2D313B');
    ctx.fillStyle = topG;
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(pts[5][0], pts[5][1]);
    ctx.lineTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.closePath();
    ctx.fill();

    const leftG = ctx.createLinearGradient(CX - R, CY, CX, CY + R);
    leftG.addColorStop(0, '#363A45');
    leftG.addColorStop(1, '#1A1C23');
    ctx.fillStyle = leftG;
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(pts[3][0], pts[3][1]);
    ctx.lineTo(pts[4][0], pts[4][1]);
    ctx.lineTo(pts[5][0], pts[5][1]);
    ctx.closePath();
    ctx.fill();

    const rightG = ctx.createLinearGradient(CX, CY, CX + R, CY + R);
    rightG.addColorStop(0, '#23262F');
    rightG.addColorStop(1, '#101218');
    ctx.fillStyle = rightG;
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.lineTo(pts[3][0], pts[3][1]);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    for (const idx of [1, 3, 5]) {
      ctx.beginPath();
      ctx.moveTo(CX, CY);
      ctx.lineTo(pts[idx][0], pts[idx][1]);
      ctx.stroke();
    }

    const sc = 1 + 0.03 * Math.sin(t * Math.PI * 2);
    ctx.save();
    ctx.translate(CX, CY);
    ctx.scale(sc, sc);
    ctx.translate(-CX, -CY);
    ctx.shadowColor = 'rgba(255, 255, 255, 0.5)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(CX, CY - R * 0.72);
    ctx.lineTo(CX + R * 0.64, CY - R * 0.35);
    ctx.lineTo(CX, CY + R * 0.72);
    ctx.lineTo(CX, CY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#D4D8E2';
    ctx.beginPath();
    ctx.moveTo(CX, CY - R * 0.72);
    ctx.lineTo(CX - R * 0.64, CY - R * 0.35);
    ctx.lineTo(CX, CY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < 6; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.stroke();

    function hexPoint(u) {
      const p = ((u % 1) + 1) % 1;
      const seg = Math.floor(p * 6);
      const local = p * 6 - seg;
      const a = pts[seg];
      const b = pts[(seg + 1) % 6];
      return [a[0] + (b[0] - a[0]) * local, a[1] + (b[1] - a[1]) * local];
    }

    const trail = 64;
    ctx.lineCap = 'round';
    for (let k = trail; k >= 1; k--) {
      const frac = 1 - k / trail;
      const [x1, y1] = hexPoint(t - k * 0.0032);
      const [x2, y2] = hexPoint(t - (k - 1) * 0.0032);
      ctx.strokeStyle = k < 10 ? '#FFFFFF' : '#93C5FD';
      ctx.globalAlpha = Math.pow(frac, 1.8) * 0.95;
      ctx.lineWidth = 2 + 8 * frac;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    const [hx, hy] = hexPoint(t);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(hx, hy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 8. MINIMAX (7 rounded wave bars in M-envelope + traveling left-to-right wave)
  function drawMiniMax(ctx, t) {
    drawBg(ctx, '#220B18', '#0D050B', '#E21680', 0.34, CX, CY, 260);

    ctx.save();
    const haloR = 178 + 10 * Math.sin(t * Math.PI * 2);
    const hg = ctx.createLinearGradient(80, CY, 432, CY);
    hg.addColorStop(0, 'rgba(226, 22, 128, 0.34)');
    hg.addColorStop(1, 'rgba(255, 99, 58, 0.34)');
    ctx.strokeStyle = hg;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(CX, CY, haloR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const nBars = 7;
    const baseHeights = [108, 218, 298, 202, 298, 218, 108];
    const barW = 36;
    const gap = 22;
    const totalW = nBars * barW + (nBars - 1) * gap;
    const startX = CX - totalW / 2;

    const grad = ctx.createLinearGradient(startX, CY, startX + totalW, CY);
    grad.addColorStop(0, '#E21680');
    grad.addColorStop(0.5, '#F43F5E');
    grad.addColorStop(1, '#FF6B35');

    ctx.save();
    ctx.shadowColor = 'rgba(244, 63, 94, 0.52)';
    ctx.shadowBlur = 22;
    ctx.fillStyle = grad;
    for (let i = 0; i < nBars; i++) {
      const wave = Math.sin(t * Math.PI * 2 - i * 0.88);
      const h = baseHeights[i] + wave * 38;
      roundRect(ctx, startX + i * (barW + gap), CY - h / 2, barW, h, barW / 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    for (let i = 0; i < nBars; i++) {
      const wave = Math.sin(t * Math.PI * 2 - i * 0.88);
      const h = baseHeights[i] + wave * 38;
      roundRect(ctx, startX + i * (barW + gap) + 7, CY - h / 2 + 6, barW - 14, 18, 8);
      ctx.fill();
    }
    ctx.restore();
  }

  // 9. TRAE (Crimson geek bot rounded-square head + visor + glowing eyes + radar ring)
  function drawTrae(ctx, t) {
    drawBg(ctx, '#1B0A10', '#090608', '#FF2E54', 0.34, CX, CY, 265);

    ctx.save();
    const rR = 178 + t * 70;
    ctx.strokeStyle = '#FF2E54';
    ctx.globalAlpha = Math.sin(t * Math.PI) * 0.42;
    ctx.lineWidth = 5 * (1 - 0.5 * t);
    roundRect(ctx, CX - rR, CY - rR, rR * 2, rR * 2, 68);
    ctx.stroke();
    ctx.restore();

    const bob = Math.sin(t * Math.PI * 2) * 7;
    ctx.save();
    ctx.translate(CX, CY + bob);

    const S = 362;
    const g = ctx.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
    g.addColorStop(0, '#FF4D6D');
    g.addColorStop(0.5, '#FF244C');
    g.addColorStop(1, '#C81036');

    ctx.shadowColor = 'rgba(255, 36, 76, 0.52)';
    ctx.shadowBlur = 26;
    ctx.fillStyle = g;
    roundRect(ctx, -S / 2, -S / 2, S, S, 78);
    ctx.fill();
    ctx.shadowBlur = 0;

    const vw = 282;
    const vh = 176;
    const vg = ctx.createLinearGradient(0, -vh / 2, 0, vh / 2);
    vg.addColorStop(0, '#17171E');
    vg.addColorStop(1, '#09090D');
    ctx.fillStyle = vg;
    roundRect(ctx, -vw / 2, -vh / 2 + 6, vw, vh, 42);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, -vw / 2 + 14, -vh / 2 + 16, vw - 28, 36, 18);
    ctx.fill();

    let blink = 0;
    if (t >= 0.12 && t <= 0.26) blink = Math.sin(((t - 0.12) / 0.14) * Math.PI);
    let lookX = 0;
    if (t >= 0.46 && t <= 0.88) lookX = Math.sin(((t - 0.46) / 0.42) * Math.PI) * 18;

    const eyeW = 50;
    const eyeH = Math.max(10, 76 * (1 - 0.86 * blink));
    const eyeY = 6 - eyeH / 2;

    ctx.shadowColor = 'rgba(255, 255, 255, 0.82)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, -78 - eyeW / 2 + lookX, eyeY, eyeW, eyeH, 16);
    ctx.fill();
    roundRect(ctx, 78 - eyeW / 2 + lookX, eyeY, eyeW, eyeH, 16);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    roundRect(ctx, -38, -S / 2 + 28, 76, 12, 6);
    ctx.fill();
    ctx.restore();
  }

  // 10. GITHUB COPILOT (Indigo/cyan pilot helmet + visor scan sweep + twin glowing eyes)
  function drawCopilot(ctx, t) {
    drawBg(ctx, '#0E1432', '#060814', '#38BDF8', 0.32, CX, CY + 10, 265);

    const bob = Math.sin(t * Math.PI * 2) * 8;
    ctx.save();
    ctx.translate(CX, CY + bob);

    // Side headphone ear-cups
    const earGrad = ctx.createLinearGradient(0, -50, 0, 80);
    earGrad.addColorStop(0, '#6366F1');
    earGrad.addColorStop(1, '#312E81');
    ctx.fillStyle = earGrad;
    roundRect(ctx, -198, -18, 48, 122, 22);
    ctx.fill();
    roundRect(ctx, 150, -18, 48, 122, 22);
    ctx.fill();

    // Helmet outer dome
    const hGrad = ctx.createLinearGradient(-150, -170, 150, 160);
    hGrad.addColorStop(0, '#818CF8');
    hGrad.addColorStop(0.5, '#4F46E5');
    hGrad.addColorStop(1, '#1E1B4B');
    ctx.shadowColor = 'rgba(99, 102, 241, 0.5)';
    ctx.shadowBlur = 26;
    ctx.fillStyle = hGrad;
    roundRect(ctx, -162, -138, 324, 276, 108);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Top pilot goggles ridge highlight
    ctx.fillStyle = 'rgba(224, 231, 255, 0.25)';
    roundRect(ctx, -120, -120, 240, 44, 22);
    ctx.fill();

    // Dark cyan-tinted visor mask
    ctx.save();
    roundRect(ctx, -138, -56, 276, 156, 62);
    ctx.fillStyle = '#091124';
    ctx.fill();
    ctx.clip();

    // Subtle scan sweep across visor (periodic linear sweep returning off-screen cleanly)
    const sweepX = -260 + t * 520;
    const sweepGrad = ctx.createLinearGradient(sweepX - 50, -56, sweepX + 50, 100);
    sweepGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    sweepGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.22)');
    sweepGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = sweepGrad;
    ctx.fillRect(-160, -60, 320, 170);

    // Visor twin glowing eyes with quick blink
    let blink = 0;
    if (t >= 0.62 && t <= 0.78) blink = Math.sin(((t - 0.62) / 0.16) * Math.PI);
    const eyeH = Math.max(10, 68 * (1 - 0.85 * blink));
    const eyeY = 22 - eyeH / 2;

    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 18;
    const eyeGrad = ctx.createLinearGradient(0, eyeY, 0, eyeY + eyeH);
    eyeGrad.addColorStop(0, '#E0F2FE');
    eyeGrad.addColorStop(1, '#38BDF8');
    ctx.fillStyle = eyeGrad;
    roundRect(ctx, -84, eyeY, 52, eyeH, 24);
    ctx.fill();
    roundRect(ctx, 32, eyeY, 52, eyeH, 24);
    ctx.fill();
    ctx.restore();

    // Thin bright visor rim
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.lineWidth = 4;
    roundRect(ctx, -138, -56, 276, 156, 62);
    ctx.stroke();

    // Antenna fin
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, -156, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 11. QWEN (Violet-indigo faceted 6-point prism star rotating 60deg seamlessly)
  function drawQwen(ctx, t) {
    drawBg(ctx, '#160D30', '#080514', '#8B5CF6', 0.36, CX, CY, 255);

    const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
    const rot = t * (Math.PI / 3); // Exact 6-fold symmetry!

    // Outer subtle dashed hex orbit ring
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(-rot);
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.25)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 212, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = i * (Math.PI / 3);
      ctx.fillStyle = '#C4B5FD';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 212, Math.sin(a) * 212, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Faceted 6-point Qwen prism
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(rot);
    const outerR = 192;
    const innerR = 92;

    ctx.shadowColor = 'rgba(139, 92, 246, 0.58)';
    ctx.shadowBlur = 28;
    for (let i = 0; i < 6; i++) {
      const a0 = i * (Math.PI / 3) - Math.PI / 2;
      const aMid = a0 + Math.PI / 6;
      const a1 = a0 + Math.PI / 3;

      const x0 = Math.cos(a0) * outerR;
      const y0 = Math.sin(a0) * outerR;
      const xm = Math.cos(aMid) * innerR;
      const ym = Math.sin(aMid) * innerR;
      const x1 = Math.cos(a1) * outerR;
      const y1 = Math.sin(a1) * outerR;

      // Left facet
      ctx.fillStyle = i % 2 === 0 ? '#7C3AED' : '#6366F1';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(x0, y0);
      ctx.lineTo(xm, ym);
      ctx.closePath();
      ctx.fill();

      // Right facet (lighter highlight)
      ctx.fillStyle = i % 2 === 0 ? '#A78BFA' : '#818CF8';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(xm, ym);
      ctx.lineTo(x1, y1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Bright center hexagonal core
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * (Math.PI / 3) - Math.PI / 2;
      const r = 64 + 6 * pulse;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, 68);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.6, '#DDD6FE');
    cg.addColorStop(1, '#8B5CF6');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.restore();
  }

  // 12. ZCODE / GLM (Electric cobalt-cyan geometric Z crystal badge + tracing energy pulse)
  function drawZCode(ctx, t) {
    drawBg(ctx, '#061B2E', '#040B14', '#06B6D4', 0.34, CX, CY, 255);

    // Rounded-hex shield badge background
    ctx.save();
    ctx.translate(CX, CY);
    const badgeGrad = ctx.createLinearGradient(-180, -180, 180, 180);
    badgeGrad.addColorStop(0, '#0F2A4D');
    badgeGrad.addColorStop(1, '#081529');
    ctx.fillStyle = badgeGrad;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 6;
    roundRect(ctx, -186, -186, 372, 372, 76);
    ctx.fill();
    ctx.stroke();

    // Bold Z polyline path vertices (for clean energy trace)
    const zPts = [
      [-112, -106],
      [112, -106],
      [-112, 106],
      [112, 106],
      [112, 106],
      [-112, -106]
    ];
    // Draw main Z stroke
    const zGrad = ctx.createLinearGradient(-120, -120, 120, 120);
    zGrad.addColorStop(0, '#67E8F9');
    zGrad.addColorStop(0.5, '#06B6D4');
    zGrad.addColorStop(1, '#3B82F6');
    ctx.strokeStyle = zGrad;
    ctx.lineWidth = 46;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(6, 182, 212, 0.55)';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.moveTo(zPts[0][0], zPts[0][1]);
    ctx.lineTo(zPts[1][0], zPts[1][1]);
    ctx.lineTo(zPts[2][0], zPts[2][1]);
    ctx.lineTo(zPts[3][0], zPts[3][1]);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner bright ridge
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(zPts[0][0], zPts[0][1]);
    ctx.lineTo(zPts[1][0], zPts[1][1]);
    ctx.lineTo(zPts[2][0], zPts[2][1]);
    ctx.lineTo(zPts[3][0], zPts[3][1]);
    ctx.stroke();

    // Seamless glowing pulse traveling along Z stroke loop (top -> diag -> bottom -> corner)
    const segLens = [224, 308.6, 224];
    const totalLen = segLens[0] + segLens[1] + segLens[2];
    function zPoint(u) {
      const p = ((u % 1) + 1) % 1;
      let d = p * totalLen;
      for (let i = 0; i < 3; i++) {
        if (d <= segLens[i] || i === 2) {
          const frac = Math.max(0, Math.min(1, d / segLens[i]));
          return [
            zPts[i][0] + (zPts[i + 1][0] - zPts[i][0]) * frac,
            zPts[i][1] + (zPts[i + 1][1] - zPts[i][1]) * frac
          ];
        }
        d -= segLens[i];
      }
      return zPts[0];
    }

    const trail = 40;
    ctx.lineCap = 'round';
    for (let k = trail; k >= 1; k--) {
      const frac = 1 - k / trail;
      const u1 = t - k * 0.004;
      const u2 = t - (k - 1) * 0.004;
      if (Math.floor(((u1 % 1) + 1) % 1 * 3) !== Math.floor(((u2 % 1) + 1) % 1 * 3) && k > 2) continue;
      const [x1, y1] = zPoint(u1);
      const [x2, y2] = zPoint(u2);
      if (Math.hypot(x2 - x1, y2 - y1) > 40) continue;
      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = Math.pow(frac, 1.8) * 0.92;
      ctx.lineWidth = 4 + 12 * frac;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    const [hx, hy] = zPoint(t);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(hx, hy, 11, 0, Math.PI * 2);
    ctx.fill();

    // Subtle corner nodes
    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 4;
    const perimR = 186;
    const ptAngle = t * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(0, 0, perimR + 22, ptAngle, ptAngle + 0.9);
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.restore();
  }

  // 13. QODER (Deep purple-violet quantum ring Q + cyan cursor orb orbiting 360deg)
  function drawQoder(ctx, t) {
    drawBg(ctx, '#180B2C', '#080412', '#A855F7', 0.36, CX, CY, 255);

    const R = 148;
    const ang = t * Math.PI * 2;

    ctx.save();
    ctx.translate(CX, CY - 8);

    // Subtle tilted quantum halo
    ctx.save();
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 206, 86, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Main bold neon Q ring
    const qGrad = ctx.createLinearGradient(-R, -R, R, R);
    qGrad.addColorStop(0, '#E879F9');
    qGrad.addColorStop(0.5, '#A855F7');
    qGrad.addColorStop(1, '#6366F1');
    ctx.shadowColor = 'rgba(168, 85, 247, 0.6)';
    ctx.shadowBlur = 28;
    ctx.strokeStyle = qGrad;
    ctx.lineWidth = 48;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();

    // Q diagonal tail
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 46;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(64, 68);
    ctx.lineTo(156, 158);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner bright highlight rim on Q ring
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, R, Math.PI * 0.9, Math.PI * 1.65);
    ctx.stroke();

    // Smooth continuous cyan comet arc orbiting 360deg around Q ring
    const steps = 48;
    ctx.lineCap = 'round';
    for (let k = steps; k >= 1; k--) {
      const a1 = ang - k * 0.025;
      const a2 = ang - (k - 1) * 0.025;
      const frac = 1 - k / steps;
      ctx.strokeStyle = k < 10 ? '#FFFFFF' : '#22D3EE';
      ctx.globalAlpha = Math.pow(frac, 1.8) * 0.96;
      ctx.lineWidth = 4 + 14 * frac;
      ctx.beginPath();
      ctx.arc(0, 0, R, a1, a2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = '#22D3EE';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * R, Math.sin(ang) * R, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 14. CODEBUDDY (Teal-emerald dual-arc friendly coding buddy face + blink + pulse ring)
  function drawCodeBuddy(ctx, t) {
    drawBg(ctx, '#062624', '#031110', '#14B8A6', 0.34, CX, CY, 260);

    // Subtle expanding pulse ring
    ctx.save();
    const pr = 176 + t * 62;
    ctx.strokeStyle = '#2DD4BF';
    ctx.globalAlpha = Math.sin(t * Math.PI) * 0.42;
    ctx.lineWidth = 5 * (1 - 0.5 * t);
    ctx.beginPath();
    ctx.arc(CX, CY, pr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const bob = Math.sin(t * Math.PI * 2) * 8;
    ctx.save();
    ctx.translate(CX, CY + bob);

    // Friendly emerald rounded emblem body
    const bg = ctx.createLinearGradient(-160, -160, 160, 160);
    bg.addColorStop(0, '#5EEAD4');
    bg.addColorStop(0.5, '#14B8A6');
    bg.addColorStop(1, '#0F766E');
    ctx.shadowColor = 'rgba(20, 184, 166, 0.52)';
    ctx.shadowBlur = 26;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, 174, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Dual code-bracket arcs cradling the face
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 142, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 142, -Math.PI * 0.28, Math.PI * 0.28);
    ctx.stroke();

    // Cheerful face dark plate
    ctx.fillStyle = '#07221F';
    roundRect(ctx, -112, -62, 224, 134, 58);
    ctx.fill();

    // Blink animation
    let blink = 0;
    if (t >= 0.70 && t <= 0.86) blink = Math.sin(((t - 0.70) / 0.16) * Math.PI);
    const eyeH = Math.max(8, 48 * (1 - 0.86 * blink));

    ctx.fillStyle = '#5EEAD4';
    ctx.shadowColor = '#2DD4BF';
    ctx.shadowBlur = 12;
    roundRect(ctx, -74, -18 - eyeH / 2, 34, eyeH, 16);
    ctx.fill();
    roundRect(ctx, 40, -18 - eyeH / 2, 34, eyeH, 16);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Cheerful smile arc
    ctx.strokeStyle = '#E6FFFA';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 6, 44, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();

    // Subtle sparkle on top-right
    const sPulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
    drawSpark4(ctx, 132, -124, 20 + 6 * sPulse, '#CCFBF1', 0.88);
    ctx.restore();
  }

  // 15. ORCA (Playful crisp black-and-white Orca whale leaping/gliding over deep ocean)
  function drawOrca(ctx, t) {
    drawBg(ctx, '#0A2540', '#040C1A', '#38BDF8', 0.36, CX, CY, 265);

    // Rising ocean bubbles
    const bubbles = [
      { x: 96, ph: 0.1, r: 10 },
      { x: 408, ph: 0.45, r: 12 },
      { x: 152, ph: 0.75, r: 7 }
    ];
    for (const b of bubbles) {
      const u = (t + b.ph) % 1;
      const y = 468 - u * 420;
      const x = b.x + Math.sin(u * Math.PI * 4) * 9;
      ctx.save();
      ctx.globalAlpha = Math.sin(u * Math.PI) * 0.55;
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, b.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle water arc ring behind orca
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(CX, CY, 202, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const bob = Math.sin(t * Math.PI * 2) * 12;
    const tilt = Math.cos(t * Math.PI * 2) * 0.05;
    const tailWag = Math.sin((t - 0.16) * Math.PI * 2) * 0.15;

    ctx.save();
    ctx.translate(CX, CY + 14 + bob);
    ctx.rotate(tilt);

    // Orca dorsal fin
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-22, -78);
    ctx.bezierCurveTo(-18, -148, 18, -162, 34, -158);
    ctx.bezierCurveTo(22, -118, 28, -86, 46, -68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Orca tail fluke
    ctx.save();
    ctx.translate(122, 16);
    ctx.rotate(tailWag);
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.bezierCurveTo(26, -18, 56, -72, 74, -82);
    ctx.bezierCurveTo(80, -48, 62, -14, 34, 4);
    ctx.bezierCurveTo(64, 18, 76, 48, 66, 66);
    ctx.bezierCurveTo(38, 52, 12, 26, -14, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Orca body (glossy obsidian-black with subtle rim glow)
    ctx.shadowColor = 'rgba(56, 189, 248, 0.42)';
    ctx.shadowBlur = 24;
    const bGrad = ctx.createLinearGradient(-150, -100, 120, 100);
    bGrad.addColorStop(0, '#1E293B');
    bGrad.addColorStop(0.5, '#0B1120');
    bGrad.addColorStop(1, '#020617');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(-176, 22);
    ctx.bezierCurveTo(-176, -66, -98, -108, 6, -92);
    ctx.bezierCurveTo(88, -78, 128, -22, 134, 18);
    ctx.bezierCurveTo(106, 70, 32, 96, -54, 90);
    ctx.bezierCurveTo(-132, 84, -176, 56, -176, 22);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    // Crisp white belly patch
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(-162, 34);
    ctx.bezierCurveTo(-124, 52, -74, 48, -28, 36);
    ctx.bezierCurveTo(14, 26, 44, 34, 62, 54);
    ctx.bezierCurveTo(16, 86, -66, 94, -124, 72);
    ctx.bezierCurveTo(-148, 62, -160, 48, -162, 34);
    ctx.closePath();
    ctx.fill();

    // Signature white Orca eye patch!
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-74, -22, 36, 18, -0.22, 0, Math.PI * 2);
    ctx.fill();

    // Small dark smiling eye forward of patch
    let blink = 0;
    if (t >= 0.72 && t <= 0.86) blink = Math.sin(((t - 0.72) / 0.14) * Math.PI);
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.ellipse(-118, -2, 8, Math.max(2, 9 * (1 - 0.85 * blink)), 0, 0, Math.PI * 2);
    ctx.fill();
    if (blink < 0.4) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-120, -5, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glossy cyan pectoral flipper
    ctx.save();
    ctx.translate(-34, 48);
    ctx.rotate(Math.sin(t * Math.PI * 2) * 0.12);
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-22, 36, -6, 68, 22, 58);
    ctx.bezierCurveTo(40, 48, 36, 18, 18, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  const RENDERERS = {
    claude: drawClaude,
    codex: drawCodex,
    kimi: drawKimi,
    gemini: drawGemini,
    deepseek: drawDeepSeek,
    grok: drawGrok,
    cursor: drawCursor,
    minimax: drawMiniMax,
    trae: drawTrae,
    copilot: drawCopilot,
    qwen: drawQwen,
    zcode: drawZCode,
    qoder: drawQoder,
    codebuddy: drawCodeBuddy,
    orca: drawOrca
  };

  function renderAvatar(ctx, avatarId, t) {
    const fn = RENDERERS[avatarId];
    if (!fn) throw new Error('Unknown avatar renderer: ' + avatarId);
    const wrappedT = ((Number(t) || 0) % 1 + 1) % 1;
    ctx.clearRect(0, 0, SIZE, SIZE);
    fn(ctx, wrappedT);
  }

  function matchAgentAvatarId(agentName) {
    if (!agentName) return 'orca';
    const norm = String(agentName).toLowerCase().trim();
    for (const a of AGENTS) {
      if (a.id === norm || a.match.includes(norm)) return a.id;
    }
    for (const a of AGENTS) {
      if (a.match.some((m) => norm.includes(m))) return a.id;
    }
    return 'orca';
  }

  const api = { SIZE, AGENTS, RENDERERS, renderAvatar, matchAgentAvatarId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.AgentAvatarRenderers = api;
})(typeof window !== 'undefined' ? window : globalThis);
