// Dessin de la carte de partage sur un canvas, dans le navigateur : instantané, sans
// serveur, et la photo de l'athlète ne quitte jamais le téléphone.
import { CARD_SIZE, RATING_SCALE, type CardOptions, type Rating } from "@/lib/share-card";
import type { ShareData } from "@/lib/share-data";

// Charte DS Coaching : anthracite, dégradé jaune → rouge-orangé, blanc.
const INK = "#2d2d2f"; // fond exact du logo, pour qu'il se fonde dans la carte
const SOFT = "rgba(255,255,255,0.72)";
export const CARD_FONT = "CorpusCard";

// Pictogrammes au trait (24×24), dessinés ici pour rester dans la charte.
type Icon = "chrono" | "flamme" | "haltere" | "check" | "repeat" | "trophee" | "kettlebell" | "barre";
const ICON_PATHS: Record<Icon, string[]> = {
  chrono: ["M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "M12 9v4l2.5 2.5", "M9 2h6", "M12 2v3"],
  flamme: ["M12 2c1 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-6 1-9z"],
  haltere: ["M6 7v10", "M3 9.5v5", "M18 7v10", "M21 9.5v5", "M6 12h12"],
  check: ["M4.5 12.5l4.5 4.5L19.5 6.5"],
  repeat: ["M17 2l3 3-3 3", "M4 11V9a4 4 0 0 1 4-4h12", "M7 22l-3-3 3-3", "M20 13v2a4 4 0 0 1-4 4H4"],
  trophee: ["M8 4h8v5a4 4 0 0 1-8 0V4z", "M8 6H5a3 3 0 0 0 3 4", "M16 6h3a3 3 0 0 1-3 4", "M12 13v4", "M9 21h6", "M10 17h4v4h-4z"],
  kettlebell: ["M9 3h6a3 3 0 0 1 3 3l-1 3H7L6 6a3 3 0 0 1 3-3z", "M12 22a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z"],
  barre: ["M2 12h20", "M5 7v10", "M8 5v14", "M16 5v14", "M19 7v10"],
};

type Stat = { label: string; value: string; icon: Icon };

function iconFor(label: string): Icon {
  const l = label.toLowerCase();
  if (l.includes("wod")) return "trophee";
  if (l.includes("répét")) return "repeat";
  if (l.includes("validées")) return "check";
  return "haltere";
}

function stats(data: ShareData, o: CardOptions): Stat[] {
  const out: Stat[] = [];
  if (o.showDuration) out.push({ label: "Temps", value: data.duration, icon: "chrono" });
  if (o.showCalories) out.push({ label: "Kcal (estim.)", value: `≈ ${data.calories}`, icon: "flamme" });
  if (o.showPerformance) for (const p of data.performance) out.push({ ...p, icon: iconFor(p.label) });
  return out;
}

/** Coupe un texte en lignes tenant dans `maxWidth` ; un mot trop long est coupé lettre par lettre. */
export function wrapLines(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= maxWidth) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const ch of Array.from(word)) {
      if (line && measure(line + ch) > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Plus grande taille ≤ `size` à laquelle le texte tient dans `maxWidth` (la largeur est proportionnelle à la taille). */
export function fitSize(size: number, widthAtSize: number, maxWidth: number): number {
  return widthAtSize <= maxWidth ? size : Math.floor((size * maxWidth) / widthAtSize);
}

type Ctx = CanvasRenderingContext2D;

const setFont = (ctx: Ctx, size: number, weight: 500 | 700) => {
  ctx.font = `${weight} ${Math.round(size)}px ${CARD_FONT}, sans-serif`;
};

function setShadow(ctx: Ctx, on: boolean, strong: boolean) {
  ctx.shadowColor = on ? `rgba(0,0,0,${strong ? 0.6 : 0.45})` : "transparent";
  ctx.shadowBlur = on ? 12 : 0;
  ctx.shadowOffsetY = on ? 2 : 0;
}

// L'espacement des lettres (`ctx.letterSpacing`) manque sur les anciens Safari : fait à la main.
function spacedWidth(ctx: Ctx, text: string, spacing: number): number {
  return Array.from(text).reduce((w, ch) => w + ctx.measureText(ch).width + spacing, -spacing);
}
function spacedText(ctx: Ctx, text: string, x: number, y: number, spacing: number) {
  let cx = x;
  for (const ch of Array.from(text)) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

function gradient(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#ffc533");
  g.addColorStop(0.55, "#ff7a2a");
  g.addColorStop(1, "#ff3d2b");
  return g;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Incline ce qui est dessiné (comme le logo DS), autour du point (x, y) qui devient l'origine. */
function skewed(ctx: Ctx, x: number, y: number, degrees: number, draw: () => void) {
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, 0, Math.tan((degrees * Math.PI) / 180), 1, 0, 0);
  draw();
  ctx.restore();
}

function pict(ctx: Ctx, name: Icon, x: number, y: number, size: number, color: string, stroke: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = stroke;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of ICON_PATHS[name]) ctx.stroke(new Path2D(d));
  ctx.restore();
}

/** Élément empilé de la carte : sa hauteur et son dessin à partir de `y`. */
type Block = { height: number; draw: (y: number) => void };

const stackHeight = (blocks: Block[]) => blocks.reduce((a, b) => a + b.height, 0);
const drawStack = (blocks: Block[], y: number) => {
  for (const b of blocks) {
    b.draw(y);
    y += b.height;
  }
};

type Shadow = { on: boolean; strong: boolean };

function titleBlock(ctx: Ctx, text: string, x: number, size: number, maxWidth: number): Block {
  setFont(ctx, size, 700);
  const upper = text.toUpperCase();
  // « HALTÉROPHILIE » dépassait de la carte : la taille suit la longueur du mot.
  const s = fitSize(size, ctx.measureText(upper).width + size * 0.2, maxWidth);
  return {
    height: s * 1.05,
    draw: (y) => {
      setFont(ctx, s, 700);
      const w = ctx.measureText(upper).width;
      setShadow(ctx, false, false);
      skewed(ctx, x, y + s * 0.88, -9, () => {
        ctx.fillStyle = gradient(ctx, 0, -s, w, s);
        ctx.fillText(upper, 0, 0);
      });
    },
  };
}

function textBlock(
  ctx: Ctx,
  text: string,
  o: { x: number; size: number; weight: 500 | 700; color: string; maxWidth: number; lineHeight: number; marginTop?: number; shadow: Shadow },
): Block {
  setFont(ctx, o.size, o.weight);
  const lines = wrapLines(text, o.maxWidth, (s) => ctx.measureText(s).width);
  const lh = o.size * o.lineHeight;
  const top = o.marginTop ?? 0;
  return {
    height: top + lines.length * lh,
    draw: (y) => {
      setFont(ctx, o.size, o.weight);
      setShadow(ctx, o.shadow.on, o.shadow.strong);
      ctx.fillStyle = o.color;
      lines.forEach((l, i) => ctx.fillText(l, o.x, y + top + i * lh + (lh + o.size * 0.7) / 2));
    },
  };
}

function ruleBlock(ctx: Ctx, x: number, width: number, height: number, marginTop: number, marginBottom: number): Block {
  return {
    height: marginTop + height + marginBottom,
    draw: (y) => {
      setShadow(ctx, false, false);
      skewed(ctx, x, y + marginTop + height, -20, () => {
        ctx.fillStyle = gradient(ctx, 0, -height, width, height);
        ctx.fillRect(0, -height, width, height);
      });
    },
  };
}

/** Tuiles (pastille + libellé + valeur) sur deux colonnes. */
function tilesBlock(ctx: Ctx, tiles: Stat[], x: number, width: number, k: number, shadow: Shadow): Block {
  const icon = 92 * k;
  const colW = width / 2;
  const textW = colW - icon - 22 * k - 16;
  const labelSize = 26 * k;
  const cells = tiles.map((s) => {
    const size = (s.value.length > 12 ? 34 : 58) * k;
    setFont(ctx, size, 700);
    const lines = wrapLines(s.value, textW, (v) => ctx.measureText(v).width);
    return { s, size, lines, height: Math.max(icon, labelSize * 1.3 + lines.length * size * 1.12) };
  });
  const rows: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(cells.slice(i, i + 2));
  const rowHeight = (r: typeof cells) => Math.max(...r.map((c) => c.height)) + 40 * k;

  return {
    height: rows.reduce((a, r) => a + rowHeight(r), 0),
    draw: (y) => {
      for (const row of rows) {
        const h = rowHeight(row) - 40 * k;
        row.forEach((c, i) => {
          const cx = x + i * colW;
          const iconY = y + (h - icon) / 2;
          setShadow(ctx, false, false);
          ctx.fillStyle = gradient(ctx, cx, iconY, icon, icon);
          ctx.beginPath();
          ctx.arc(cx + icon / 2, iconY + icon / 2, icon / 2, 0, Math.PI * 2);
          ctx.fill();
          const p = icon * 0.55;
          pict(ctx, c.s.icon, cx + (icon - p) / 2, iconY + (icon - p) / 2, p, INK, 2.4);

          const tx = cx + icon + 22 * k;
          let ty = y + (h - c.height) / 2;
          setShadow(ctx, shadow.on, shadow.strong);
          setFont(ctx, labelSize, 500);
          ctx.fillStyle = SOFT;
          spacedText(ctx, c.s.label.toUpperCase(), tx, ty + labelSize, 3);
          ty += labelSize * 1.3;
          setFont(ctx, c.size, 700);
          ctx.fillStyle = "#ffffff";
          c.lines.forEach((l, j) => ctx.fillText(l, tx, ty + j * c.size * 1.12 + c.size * 0.9));
        });
        y += rowHeight(row);
      }
    },
  };
}

/** Jauges de ressenti (1 à 5 points) notées par l'athlète ; une jauge non renseignée n'apparaît pas. */
function gaugesBlock(ctx: Ctx, o: CardOptions, x: number, width: number, k: number, shadow: Shadow): Block | null {
  const keys = (["intensity", "satisfaction"] as Rating[]).filter((key) => o[key] > 0);
  if (!keys.length) return null;
  const label = 26 * k;
  const dot = 30 * k;
  return {
    height: label * 1.4 + 12 * k + dot + 36 * k,
    draw: (y) => {
      keys.forEach((key, i) => {
        const gx = x + (i * width) / 2;
        setShadow(ctx, shadow.on, shadow.strong);
        setFont(ctx, label, 500);
        ctx.fillStyle = SOFT;
        spacedText(ctx, RATING_SCALE[key].title.toUpperCase(), gx, y + label, 3);
        setShadow(ctx, false, false);
        const cy = y + label * 1.4 + 12 * k + dot / 2;
        for (let n = 1; n <= 5; n++) {
          const cx = gx + (n - 1) * (dot + 12 * k) + dot / 2;
          ctx.beginPath();
          if (n <= o[key]) {
            ctx.arc(cx, cy, dot / 2, 0, Math.PI * 2);
            ctx.fillStyle = gradient(ctx, cx - dot / 2, cy - dot / 2, dot, dot);
            ctx.fill();
          } else {
            const line = Math.max(3, 4 * k);
            ctx.arc(cx, cy, (dot - line) / 2, 0, Math.PI * 2);
            ctx.lineWidth = line;
            ctx.strokeStyle = "rgba(255,255,255,0.35)";
            ctx.stroke();
          }
        }
      });
    },
  };
}

function commentBlock(ctx: Ctx, text: string, x: number, width: number, size: number, shadow: Shadow): Block {
  const body = textBlock(ctx, `“${text}”`, { x: x + 36, size, weight: 500, color: "#ffffff", maxWidth: width - 36, lineHeight: 1.3, shadow });
  return {
    height: 8 + body.height,
    draw: (y) => {
      setShadow(ctx, false, false);
      ctx.fillStyle = gradient(ctx, x, y + 8, 10, body.height);
      roundRect(ctx, x, y + 8, 10, body.height, 5);
      ctx.fill();
      body.draw(y + 8);
    },
  };
}

/** En-tête : logo DS, « CORPUS PROGRAM » incliné, pastille du profil à droite. */
function header(
  ctx: Ctx,
  logo: CanvasImageSource,
  profile: string,
  o: { x: number; y: number; width: number; logoSize: number; tile: boolean; gap: number; wordSize: number; pillSize: number; shadow: Shadow },
) {
  const { x, y, logoSize, wordSize } = o;
  setShadow(ctx, false, false);
  ctx.save();
  if (o.tile) {
    roundRect(ctx, x, y, logoSize, logoSize, logoSize * 0.22);
    ctx.clip();
  }
  ctx.drawImage(logo, x, y, logoSize, logoSize);
  ctx.restore();

  const wx = x + logoSize + o.gap;
  const spacing = wordSize * 0.06;
  const line = wordSize * 0.95;
  const top = y + (logoSize - line * 2) / 2;
  setFont(ctx, wordSize, 700);
  const wordWidth = spacedWidth(ctx, "PROGRAM", spacing);
  setShadow(ctx, o.shadow.on, o.shadow.strong);
  skewed(ctx, wx, top + wordSize * 0.82, -9, () => {
    ctx.fillStyle = "#ffffff";
    spacedText(ctx, "CORPUS", 0, 0, spacing);
  });
  setShadow(ctx, false, false);
  skewed(ctx, wx, top + line + wordSize * 0.82, -9, () => {
    ctx.fillStyle = gradient(ctx, 0, -wordSize, wordWidth, wordSize);
    spacedText(ctx, "PROGRAM", 0, 0, spacing);
  });

  const text = profile.toUpperCase();
  let size = o.pillSize;
  setFont(ctx, size, 700);
  const room = x + o.width - (wx + wordWidth) - 24;
  size = fitSize(size, spacedWidth(ctx, text, 4) + size * 1.8, room);
  setFont(ctx, size, 700);
  const tw = spacedWidth(ctx, text, 4);
  const pw = tw + size * 1.8;
  const ph = size * 2.1;
  skewed(ctx, x + o.width - pw, y + logoSize / 2, -12, () => {
    ctx.fillStyle = gradient(ctx, 0, -ph / 2, pw, ph);
    roundRect(ctx, 0, -ph / 2, pw, ph, 10);
    ctx.fill();
    ctx.fillStyle = INK;
    spacedText(ctx, text, size * 0.9, size * 0.36, 4);
  });
}

/** Pictogrammes géants en filigrane, inclinés comme le monogramme SD. */
function watermark(ctx: Ctx, h: number) {
  const items: { name: Icon; x: number; y: number; s: number; r: number }[] = [
    { name: "kettlebell", x: 680, y: h * 0.14, s: 380, r: 14 },
    { name: "barre", x: -170, y: h * 0.34, s: 460, r: -24 },
    { name: "chrono", x: 760, y: h * 0.68, s: 360, r: 12 },
    { name: "haltere", x: -60, y: h * 0.78, s: 340, r: -20 },
  ];
  ctx.save();
  ctx.globalAlpha = 0.07;
  for (const it of items) {
    ctx.save();
    ctx.translate(it.x + it.s / 2, it.y + it.s / 2);
    ctx.rotate((it.r * Math.PI) / 180);
    pict(ctx, it.name, -it.s / 2, -it.s / 2, it.s, "#ffffff", 1.4);
    ctx.restore();
  }
  ctx.restore();
}

export type CardAssets = { logo: CanvasImageSource; photo?: { source: CanvasImageSource; width: number; height: number } };

/** Dessine la carte complète sur `canvas` (redimensionné au format choisi). */
export function drawCard(canvas: HTMLCanvasElement, data: ShareData, o: CardOptions, assets: CardAssets) {
  const { width, height } = CARD_SIZE[o.format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.textBaseline = "alphabetic";

  const story = o.format === "story";
  const photo = o.layout === "photo";
  const sticker = o.layout === "sticker";
  const k = story ? 1 : photo ? 0.82 : 0.78;
  const pad = photo
    ? story ? { top: 110, side: 72, bottom: 140 } : { top: 56, side: 64, bottom: 64 }
    : story ? { top: 90, side: 84, bottom: 110 } : { top: 56, side: 72, bottom: 64 };
  const x = pad.side;
  const inner = width - pad.side * 2;
  const shadow: Shadow = { on: photo || sticker, strong: sticker };

  if (o.layout === "fond") {
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, width, height);
    watermark(ctx, height);
  } else if (photo && assets.photo) {
    const { source, width: w, height: h } = assets.photo;
    const scale = Math.max(width / w, height / h);
    ctx.drawImage(source, (width - w * scale) / 2, (height - h * scale) / 2, w * scale, h * scale);
    // Voile anthracite : la photo reste visible en haut, les infos se lisent en bas.
    const veil = ctx.createLinearGradient(0, 0, 0, height);
    for (const [stop, alpha] of [[0, 0.6], [0.2, 0], [0.38, 0], [0.66, 0.88], [1, 0.97]]) {
      veil.addColorStop(stop, `rgba(45,45,47,${alpha})`);
    }
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);
  }

  const logoSize = photo ? 124 * k : (sticker ? 150 : 210) * k;
  header(ctx, assets.logo, data.profileLabel, {
    x,
    y: pad.top,
    width: inner,
    logoSize,
    tile: photo || sticker,
    gap: (photo ? 26 : sticker ? 30 : 8) * k,
    wordSize: (photo ? 58 : 74) * k,
    pillSize: (photo ? 30 : 34) * k,
    shadow,
  });

  const footerSize = 28 * k;
  const footer = photo ? 0 : footerSize * 1.4;
  const top = pad.top + logoSize + 24;
  const bottom = height - pad.bottom - footer;

  /** Bloc central à l'échelle `z` : réduit tant qu'il ne tient pas (commentaire long, format post). */
  const middle = (z: number): Block[] => {
    const s = k * z;
    const tiles = stats(data, o).slice(0, photo ? (story ? 4 : 2) : story ? 5 : 4);
    const blocks: (Block | null)[] = [
      titleBlock(ctx, data.patternLabel, x, (photo ? 130 : story ? 170 : 180) * s, inner),
      data.movement
        ? textBlock(ctx, data.movement, { x, size: (photo ? 40 : 44) * s, weight: 500, color: SOFT, maxWidth: inner, lineHeight: 1.3, marginTop: 8, shadow })
        : null,
      ruleBlock(ctx, x, (photo ? 220 : 260) * z, photo ? 10 : 12, (photo ? 34 : 40) * s, (photo ? 40 : 52) * s),
      tiles.length ? tilesBlock(ctx, tiles, x, inner, photo ? s * 0.92 : s, shadow) : null,
      gaugesBlock(ctx, o, x, inner, photo ? s * 0.92 : s, shadow),
      o.comment ? commentBlock(ctx, o.comment, x, inner, (photo ? 40 : 44) * s, shadow) : null,
      photo
        ? textBlock(ctx, data.date, { x, size: footerSize * z, weight: 500, color: SOFT, maxWidth: inner, lineHeight: 1.3, marginTop: 24, shadow })
        : null,
    ];
    return blocks.filter((b): b is Block => b !== null);
  };

  let zoom = 1;
  let blocks = middle(zoom);
  while (stackHeight(blocks) > bottom - top && zoom > 0.6) {
    zoom -= 0.05;
    blocks = middle(zoom);
  }
  const h = stackHeight(blocks);
  drawStack(blocks, photo ? bottom - h : top + Math.max(0, (bottom - top - h) / 2));

  if (!photo) {
    setFont(ctx, footerSize, 500);
    setShadow(ctx, shadow.on, shadow.strong);
    ctx.fillStyle = SOFT;
    const y = height - pad.bottom;
    spacedText(ctx, "Le corps d'abord. Le reste suit.", x, y, 2);
    spacedText(ctx, data.date, x + inner - spacedWidth(ctx, data.date, 2), y, 2);
  }
  setShadow(ctx, false, false);
}
