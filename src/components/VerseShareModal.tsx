import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, ImagePlus, MessageCircle, Share2, X } from 'lucide-react';
import { BibleVersion } from '../types';
import { shareOrDownloadImageBlob } from '../utils/shareUtils';
import {
  isNativeAndroidMedia,
  pickGalleryImageNative,
  saveVersePngNative,
  shareVerseImageNative,
} from '../utils/nativeMedia';

export type CelestialThemeId =
  | 'cosmos'
  | 'boveda'
  | 'milkyway'
  | 'aurora'
  | 'sunset'
  | 'gold'
  | 'custom';

export type ShareFontId =
  | 'newsreader'
  | 'playfair'
  | 'lora'
  | 'inter'
  | 'caveat';

interface ShareFontOption {
  id: ShareFontId;
  label: string;
  cssFamily: string;
  weight: string;
  scale: number;
}

const FONT_OPTIONS: ShareFontOption[] = [
  {
    id: 'newsreader',
    label: 'Editorial',
    cssFamily: 'Newsreader, Georgia, serif',
    weight: '500',
    scale: 1,
  },
  {
    id: 'playfair',
    label: 'Elegante',
    cssFamily: '"Playfair Display", Georgia, serif',
    weight: '600',
    scale: 0.96,
  },
  {
    id: 'lora',
    label: 'Clásica',
    cssFamily: 'Lora, Georgia, serif',
    weight: '500',
    scale: 0.96,
  },
  {
    id: 'inter',
    label: 'Moderna',
    cssFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    weight: '500',
    scale: 0.92,
  },
  {
    id: 'caveat',
    label: 'Caligráfica',
    cssFamily: 'Caveat, Georgia, serif',
    weight: '600',
    scale: 1.24,
  },
];

interface CelestialTheme {
  id: Exclude<CelestialThemeId, 'custom'>;
  name: string;
  preview: string;
  accent: string;
}

const CELESTIAL_THEMES: CelestialTheme[] = [
  {
    id: 'cosmos',
    name: 'Cosmos',
    preview: 'linear-gradient(135deg, #090b1f 0%, #271850 55%, #0e2c52 100%)',
    accent: '#fbbf24',
  },
  {
    id: 'boveda',
    name: 'Bóveda Celeste',
    preview: 'linear-gradient(180deg, #04091a 0%, #0f2447 60%, #1e4266 100%)',
    accent: '#fde68a',
  },
  {
    id: 'milkyway',
    name: 'Vía Láctea',
    preview: 'linear-gradient(135deg, #060814 0%, #2d1f47 45%, #163d57 75%, #080b18 100%)',
    accent: '#e0e7ff',
  },
  {
    id: 'aurora',
    name: 'Aurora',
    preview: 'linear-gradient(160deg, #04101a 0%, #0a3c42 45%, #1b2852 80%, #050a14 100%)',
    accent: '#6ee7b7',
  },
  {
    id: 'sunset',
    name: 'Ocaso Cósmico',
    preview: 'linear-gradient(160deg, #120826 0%, #4c1d57 42%, #9a3412 78%, #1c1026 100%)',
    accent: '#fdba74',
  },
  {
    id: 'gold',
    name: 'Oro y Noche',
    preview: 'linear-gradient(145deg, #181410 0%, #2b2217 55%, #14110e 100%)',
    accent: '#f59e0b',
  },
];

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawStarField(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: () => number,
  count: number,
  accentCount = 12
) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = rand() < 0.85 ? 0.6 + rand() * 1.4 : 1.8 + rand() * 1.8;
    const alpha = 0.25 + rand() * 0.72;
    const tint = rand();
    ctx.fillStyle =
      tint < 0.15
        ? `rgba(186, 230, 253, ${alpha})`
        : tint > 0.85
        ? `rgba(254, 243, 199, ${alpha})`
        : `rgba(255, 255, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < accentCount; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.85;
    const size = 6 + rand() * 11;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 2.1);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    glow.addColorStop(0.25, 'rgba(224, 242, 254, 0.35)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, size * 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size);
    ctx.lineTo(x, y + size);
    ctx.stroke();
  }
}

function drawNebulaBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colorInner: string,
  colorOuter: string
) {
  const g = ctx.createRadialGradient(x, y, radius * 0.05, x, y, radius);
  g.addColorStop(0, colorInner);
  g.addColorStop(1, colorOuter);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number
) {
  const imgRatio = img.width / img.height;
  const canvasRatio = w / h;
  let drawW = w;
  let drawH = h;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > canvasRatio) {
    drawH = h;
    drawW = h * imgRatio;
    offsetX = (w - drawW) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    offsetY = (h - drawH) / 2;
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

function paintBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  themeId: CelestialThemeId,
  customImg: HTMLImageElement | null
) {
  if (themeId === 'custom' && customImg) {
    drawCoverImage(ctx, customImg, w, h);
    ctx.fillStyle = 'rgba(10, 12, 22, 0.48)';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const effectiveId = themeId === 'custom' ? 'cosmos' : themeId;
  const rand = mulberry32(
    effectiveId.split('').reduce((acc, c) => acc * 31 + c.charCodeAt(0), 17)
  );

  if (effectiveId === 'cosmos') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#07091a');
    bg.addColorStop(0.5, '#1b1440');
    bg.addColorStop(1, '#092342');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawNebulaBlob(ctx, w * 0.22, h * 0.24, w * 0.55, 'rgba(139, 92, 246, 0.34)', 'rgba(139, 92, 246, 0)');
    drawNebulaBlob(ctx, w * 0.82, h * 0.72, w * 0.52, 'rgba(56, 189, 248, 0.26)', 'rgba(56, 189, 248, 0)');
    drawNebulaBlob(ctx, w * 0.65, h * 0.28, w * 0.36, 'rgba(236, 72, 153, 0.16)', 'rgba(236, 72, 153, 0)');
    drawStarField(ctx, w, h, rand, 320, 14);
  } else if (effectiveId === 'boveda') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#030714');
    bg.addColorStop(0.55, '#0b1e42');
    bg.addColorStop(0.86, '#1a3f68');
    bg.addColorStop(1, '#265378');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawNebulaBlob(ctx, w * 0.5, h * 0.92, w * 0.78, 'rgba(125, 211, 252, 0.26)', 'rgba(125, 211, 252, 0)');
    drawNebulaBlob(ctx, w * 0.5, h * 0.12, w * 0.6, 'rgba(30, 58, 138, 0.28)', 'rgba(30, 58, 138, 0)');

    ctx.fillStyle = 'rgba(4, 9, 22, 0.68)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.89);
    ctx.quadraticCurveTo(w * 0.22, h * 0.84, w * 0.45, h * 0.89);
    ctx.quadraticCurveTo(w * 0.72, h * 0.82, w, h * 0.88);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    drawStarField(ctx, w, h * 0.88, rand, 360, 16);
  } else if (effectiveId === 'milkyway') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#040610');
    bg.addColorStop(0.5, '#120d26');
    bg.addColorStop(1, '#060c1a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.55);
    const band = ctx.createLinearGradient(-w, 0, w, 0);
    band.addColorStop(0, 'rgba(99, 102, 241, 0)');
    band.addColorStop(0.3, 'rgba(147, 197, 253, 0.14)');
    band.addColorStop(0.5, 'rgba(224, 231, 255, 0.28)');
    band.addColorStop(0.7, 'rgba(196, 181, 253, 0.16)');
    band.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(-w, -h * 0.22, w * 2, h * 0.44);
    ctx.restore();

    drawNebulaBlob(ctx, w * 0.35, h * 0.62, w * 0.45, 'rgba(251, 191, 36, 0.14)', 'rgba(251, 191, 36, 0)');
    drawNebulaBlob(ctx, w * 0.68, h * 0.34, w * 0.48, 'rgba(56, 189, 248, 0.22)', 'rgba(56, 189, 248, 0)');
    drawStarField(ctx, w, h, rand, 460, 18);
  } else if (effectiveId === 'aurora') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#040a17');
    bg.addColorStop(0.55, '#072235');
    bg.addColorStop(1, '#04121b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawNebulaBlob(ctx, w * 0.28, h * 0.32, w * 0.62, 'rgba(16, 185, 129, 0.34)', 'rgba(16, 185, 129, 0)');
    drawNebulaBlob(ctx, w * 0.72, h * 0.46, w * 0.56, 'rgba(34, 211, 238, 0.24)', 'rgba(34, 211, 238, 0)');
    drawNebulaBlob(ctx, w * 0.58, h * 0.18, w * 0.48, 'rgba(129, 140, 248, 0.22)', 'rgba(129, 140, 248, 0)');
    drawStarField(ctx, w, h * 0.85, rand, 280, 12);
  } else if (effectiveId === 'sunset') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#120726');
    bg.addColorStop(0.45, '#4c1d57');
    bg.addColorStop(0.78, '#9a3412');
    bg.addColorStop(1, '#26101c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawNebulaBlob(ctx, w * 0.5, h * 0.76, w * 0.62, 'rgba(251, 146, 60, 0.34)', 'rgba(251, 146, 60, 0)');
    drawNebulaBlob(ctx, w * 0.25, h * 0.26, w * 0.45, 'rgba(168, 85, 247, 0.26)', 'rgba(168, 85, 247, 0)');
    drawStarField(ctx, w, h * 0.65, rand, 220, 10);
  } else {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#14110e');
    bg.addColorStop(0.5, '#241c14');
    bg.addColorStop(1, '#0e0c0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawNebulaBlob(ctx, w * 0.5, h * 0.4, w * 0.68, 'rgba(217, 119, 6, 0.2)', 'rgba(217, 119, 6, 0)');
    drawStarField(ctx, w, h, rand, 120, 6);

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.32)';
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, w - 96, h - 96);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(64, 64, w - 128, h - 128);
  }

  const scrim = ctx.createRadialGradient(w / 2, h / 2, w * 0.08, w / 2, h / 2, Math.max(w, h) * 0.72);
  scrim.addColorStop(0, 'rgba(4, 7, 18, 0.28)');
  scrim.addColorStop(1, 'rgba(4, 7, 18, 0.52)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, w, h);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\n+/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/);
    if (words.length === 0 || (words.length === 1 && !words[0])) continue;
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${line} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
      } else {
        lines.push(line);
        line = words[i];
      }
    }
    lines.push(line);
  }

  return lines;
}

interface VerseShareModalProps {
  reference: string;
  verseText: string;
  version: BibleVersion;
  noteText?: string;
  onClose: () => void;
}

export const VerseShareModal: React.FC<VerseShareModalProps> = ({
  reference,
  verseText,
  version,
  noteText,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [themeId, setThemeId] = useState<CelestialThemeId>('cosmos');
  const [fontId, setFontId] = useState<ShareFontId>('newsreader');
  const [aspect, setAspect] = useState<'square' | 'story'>('square');
  const [includeNote, setIncludeNote] = useState(false);
  const [customImg, setCustomImg] = useState<HTMLImageElement | null>(null);
  const [fontsLoadedTick, setFontsLoadedTick] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const width = 1080;
  const height = aspect === 'square' ? 1080 : 1920;

  useEffect(() => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => setFontsLoadedTick((t) => t + 1)).catch(() => {});
    }
  }, [fontId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme =
      CELESTIAL_THEMES.find((t) => t.id === themeId) || CELESTIAL_THEMES[0];
    const fontOpt =
      FONT_OPTIONS.find((f) => f.id === fontId) || FONT_OPTIONS[0];

    paintBackground(ctx, width, height, themeId, customImg);

    const maxTextWidth = width - 170;
    const quoteText = `“${verseText.trim()}”`;
    const showNote = includeNote && Boolean(noteText?.trim());

    let baseSize =
      verseText.length > 260
        ? 38
        : verseText.length > 170
        ? 46
        : verseText.length > 100
        ? 54
        : 62;
    let fontSize = Math.round(baseSize * fontOpt.scale);
    let quoteLines: string[] = [];

    while (fontSize >= 28) {
      ctx.font = `${fontOpt.weight} ${fontSize}px ${fontOpt.cssFamily}`;
      quoteLines = wrapText(ctx, quoteText, maxTextWidth);
      const lineHeight = fontSize * 1.4;
      const estimatedHeight =
        quoteLines.length * lineHeight + (showNote ? 220 : 140);
      if (estimatedHeight <= height * 0.72) break;
      fontSize -= 3;
    }

    const lineHeight = fontSize * 1.4;
    const noteFontSize = 30;
    let noteLines: string[] = [];
    if (showNote && noteText) {
      ctx.font = `italic 400 ${noteFontSize}px Inter, -apple-system, sans-serif`;
      noteLines = wrapText(ctx, noteText.trim(), maxTextWidth - 40).slice(0, 5);
    }

    const quoteHeight = quoteLines.length * lineHeight;
    const noteBlockHeight =
      noteLines.length > 0 ? noteLines.length * (noteFontSize * 1.4) + 56 : 0;
    const totalContentHeight = quoteHeight + 110 + noteBlockHeight;
    let cursorY = (height - totalContentHeight) / 2;

    // Accent rule
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 42, cursorY - 40);
    ctx.lineTo(width / 2 + 42, cursorY - 40);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Quote text with selected font
    ctx.font = `${fontOpt.weight} ${fontSize}px ${fontOpt.cssFamily}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 16;

    for (const line of quoteLines) {
      ctx.fillText(line, width / 2, cursorY);
      cursorY += lineHeight;
    }
    ctx.shadowBlur = 0;

    // Reference + Version
    cursorY += 36;
    ctx.font = `700 32px Inter, -apple-system, sans-serif`;
    ctx.fillStyle = theme.accent;
    const versionLabel = version === 'RV1960' ? 'RVR1960' : 'NTV';
    ctx.fillText(`${reference.toUpperCase()}  ·  ${versionLabel}`, width / 2, cursorY);
    cursorY += 62;

    // Optional personal note
    if (noteLines.length > 0) {
      const boxW = maxTextWidth;
      const boxH = noteLines.length * (noteFontSize * 1.4) + 40;
      const boxX = (width - boxW) / 2;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(boxX, cursorY, boxW, boxH, 20);
      ctx.fill();
      ctx.stroke();

      ctx.font = `italic 400 ${noteFontSize}px Inter, -apple-system, sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      let nY = cursorY + 22;
      for (const nl of noteLines) {
        ctx.fillText(nl, width / 2, nY);
        nY += noteFontSize * 1.4;
      }
    }

    ctx.font = `600 24px Inter, -apple-system, sans-serif`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.fillText('BIBLIA 365', width / 2, height - 86);
  }, [
    themeId,
    fontId,
    aspect,
    verseText,
    reference,
    version,
    includeNote,
    noteText,
    customImg,
    fontsLoadedTick,
    width,
    height,
  ]);

  const loadImageFromDataUrl = (dataUrl: string) => {
    const img = new window.Image();
    img.onload = () => {
      setCustomImg(img);
      setThemeId('custom');
      setFeedback('Foto de fondo aplicada.');
    };
    img.onerror = () => {
      setFeedback('No se pudo cargar la foto seleccionada.');
    };
    img.src = dataUrl;
  };

  const handleTriggerGalleryPick = async () => {
    if (isNativeAndroidMedia()) {
      try {
        const dataUrl = await pickGalleryImageNative();
        loadImageFromDataUrl(dataUrl);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        if (!/cancel/i.test(msg)) {
          setFeedback(msg || 'No se pudo abrir la galería.');
        }
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handlePickCustomPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      loadImageFromDataUrl(String(reader.result));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const exportDataUrl = (): string => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error('Canvas no disponible.');
    return canvas.toDataURL('image/png');
  };

  const exportBlob = (): Promise<Blob> =>
    new Promise((resolve, reject) => {
      const canvas = canvasRef.current;
      if (!canvas) return reject(new Error('Canvas no disponible.'));
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo generar la imagen.'));
      }, 'image/png');
    });

  const safeBaseName = reference
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\d]+/g, '_')
    .toLowerCase();
  const fileName = `biblia365_${safeBaseName}.png`;

  const captionText = [
    `“${verseText.trim()}”`,
    `— ${reference} (${version === 'RV1960' ? 'RVR1960' : 'NTV'})`,
    includeNote && noteText?.trim() ? `\nNota: ${noteText.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const handleShareWhatsApp = async () => {
    try {
      if (isNativeAndroidMedia()) {
        const dataUrl = exportDataUrl();
        const mode = await shareVerseImageNative(
          dataUrl,
          fileName,
          captionText,
          'com.whatsapp'
        );
        setFeedback(
          mode === 'chooser'
            ? 'Elige una app para enviar la imagen.'
            : 'Abriendo WhatsApp con tu imagen…'
        );
        return;
      }

      const blob = await exportBlob();
      const file = new File([blob], fileName, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: reference,
          text: captionText,
          files: [file],
        });
        setFeedback('Elige WhatsApp para enviar la imagen.');
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      const waUrl = `https://wa.me/?text=${encodeURIComponent(captionText)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      setFeedback('Imagen guardada y WhatsApp abierto con el versículo.');
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setFeedback('No se pudo compartir por WhatsApp.');
    }
  };

  const handleShareImage = async () => {
    try {
      if (isNativeAndroidMedia()) {
        const dataUrl = exportDataUrl();
        await shareVerseImageNative(dataUrl, fileName, captionText);
        setFeedback('Elige una app para compartir tu imagen.');
        return;
      }

      const blob = await exportBlob();
      const res = await shareOrDownloadImageBlob(
        blob,
        fileName,
        reference,
        captionText
      );
      setFeedback(
        res === 'shared'
          ? 'Imagen lista para compartir.'
          : 'Imagen descargada en tu dispositivo.'
      );
    } catch {
      setFeedback('No se pudo compartir la imagen.');
    }
  };

  const handleDownload = async () => {
    try {
      if (isNativeAndroidMedia()) {
        const dataUrl = exportDataUrl();
        const location = await saveVersePngNative(dataUrl, fileName);
        setFeedback(`Imagen guardada en ${location}.`);
        return;
      }

      const blob = await exportBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setFeedback('Imagen guardada como PNG.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setFeedback(msg || 'No se pudo guardar la imagen.');
    }
  };

  return (
    <div className="reader-modal-backdrop" onClick={onClose}>
      <div
        className="reader-modal-sheet verse-share-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reader-modal-header">
          <div>
            <span className="reader-section-label">COMPARTIR VERSÍCULO</span>
            <h3 className="reader-modal-title">{reference}</h3>
          </div>
          <button
            type="button"
            className="reader-icon-btn"
            aria-label="Cerrar"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="verse-canvas-wrap">
          <canvas
            ref={canvasRef}
            className={`verse-canvas-preview ${aspect === 'story' ? 'is-story' : ''}`}
          />
        </div>

        {/* Font Selector */}
        <div>
          <span className="share-mini-label">Tipo de letra</span>
          <div className="share-fonts-row" role="group" aria-label="Tipo de letra">
            {FONT_OPTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`share-font-chip ${fontId === f.id ? 'active' : ''}`}
                style={{ fontFamily: f.cssFamily }}
                onClick={() => setFontId(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Celestial Backgrounds + Custom Photo */}
        <div>
          <span className="share-mini-label">Imagen de fondo</span>
          <div className="celestial-themes-row" role="group" aria-label="Fondos celestiales">
            {CELESTIAL_THEMES.map((t) => {
              const active = themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`celestial-swatch ${active ? 'active' : ''}`}
                  style={{ background: t.preview }}
                  onClick={() => setThemeId(t.id)}
                  title={t.name}
                >
                  {active && <Check size={14} strokeWidth={3} color="#fff" />}
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="share-custom-photo-btn"
            onClick={() => void handleTriggerGalleryPick()}
          >
            <ImagePlus size={15} />
            <span>
              {themeId === 'custom' && customImg
                ? 'Cambiar foto de fondo'
                : 'Usar foto de tu galería'}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handlePickCustomPhoto}
          />
        </div>

        {/* Format & Note Options */}
        <div className="verse-share-options">
          <div className="version-segmented compact">
            <button
              type="button"
              className={`seg-btn ${aspect === 'square' ? 'active' : ''}`}
              onClick={() => setAspect('square')}
            >
              Cuadrado 1:1
            </button>
            <button
              type="button"
              className={`seg-btn ${aspect === 'story' ? 'active' : ''}`}
              onClick={() => setAspect('story')}
            >
              Historia 9:16
            </button>
          </div>

          {noteText?.trim() && (
            <label className="gdrive-toggle-row">
              <input
                type="checkbox"
                checked={includeNote}
                onChange={(e) => setIncludeNote(e.target.checked)}
              />
              <span>Incluir mi nota</span>
            </label>
          )}
        </div>

        {feedback && <p className="status-feedback">{feedback}</p>}

        {/* WhatsApp Primary Action + General Share & Download */}
        <button
          type="button"
          className="whatsapp-share-btn"
          onClick={() => void handleShareWhatsApp()}
        >
          <MessageCircle size={18} />
          <span>Compartir por WhatsApp</span>
        </button>

        <div className="backup-actions">
          <button
            type="button"
            className="secondary-btn"
            onClick={() => void handleShareImage()}
          >
            <Share2 size={15} />
            <span>Más apps</span>
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => void handleDownload()}
          >
            <Download size={15} />
            <span>Guardar PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
};
