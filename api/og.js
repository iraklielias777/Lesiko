import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import React from 'react';
import satori from 'satori';

const WIDTH = 1200;
const HEIGHT = 630;
const GREEN = '#AED136';
const DARK = '#1A1A1A';
const MUTED = '#66705D';
const PAPER = '#FBFCF8';
const FONT_DIR = new URL('../public/fonts/', import.meta.url);

const fontData = Promise.all([
  readFile(new URL('Montserrat-Bold.ttf', FONT_DIR)),
  readFile(new URL('Inter-Regular.woff', FONT_DIR)),
  readFile(new URL('Inter-SemiBold.woff', FONT_DIR)),
  readFile(new URL('NotoSansGeorgian-Regular.ttf', FONT_DIR)),
  readFile(new URL('NotoSansGeorgian-Bold.ttf', FONT_DIR)),
]);

const escapeXml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const clean = (value, max) =>
  String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);

const displayTitle = value => {
  const parts = clean(value, 180).split('|').map(part => part.trim()).filter(Boolean);
  if (parts.length > 1 && /lesi\s*ko/i.test(parts[parts.length - 1])) parts.pop();
  return parts.join(' · ') || 'Cosmetics & More';
};

const hasGeorgian = value => /[\u10A0-\u10FF]/.test(value || '');

const charWeight = char => {
  if (/\s/.test(char)) return 0.35;
  if (/[ilI1.,'’]/.test(char)) return 0.35;
  if (/[MW@%]/.test(char)) return 1.15;
  if (/[^\u0000-\u00ff]/.test(char)) return 0.9;
  return 0.65;
};

const wrap = (text, maxWeight, maxLines) => {
  const words = clean(text, 260).split(' ').filter(Boolean);
  const lines = [];
  let line = '';
  let weight = 0;

  for (const word of words) {
    const wordWeight = [...word].reduce((sum, char) => sum + charWeight(char), 0);
    const gap = line ? 0.35 : 0;
    if (line && weight + gap + wordWeight > maxWeight) {
      lines.push(line);
      line = word;
      weight = wordWeight;
      if (lines.length === maxLines - 1) break;
    } else {
      line += `${line ? ' ' : ''}${word}`;
      weight += gap + wordWeight;
    }
  }

  const consumed = lines.join(' ').length + (lines.length ? 1 : 0) + line.length;
  if (line && lines.length < maxLines) {
    const truncated = consumed < clean(text, 260).length;
    lines.push(truncated ? `${line.replace(/[.,;:!?]?$/, '')}…` : line);
  }
  return lines.slice(0, maxLines);
};

const safeImageUrl = value => {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    if (
      host === 'localhost'
      || host.endsWith('.local')
      || host === '0.0.0.0'
      || host === '127.0.0.1'
      || host === '::1'
      || /^10\./.test(host)
      || /^192\.168\./.test(host)
      || /^169\.254\./.test(host)
      || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) return null;
    return url.toString();
  } catch {
    return null;
  }
};

const sizeImage = input =>
  sharp(input)
    .rotate()
    .resize(600, HEIGHT, { fit: 'cover', position: 'attention' })
    .png()
    .toBuffer();

const loadImage = async url => {
  const safeUrl = safeImageUrl(url);
  if (!safeUrl) return null;
  try {
    const response = await fetch(safeUrl, {
      signal: AbortSignal.timeout(3500),
      headers: { accept: 'image/avif,image/webp,image/*' }
    });
    if (!response.ok) return null;
    const type = response.headers.get('content-type') || '';
    if (!type.startsWith('image/')) return null;
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > 10_000_000) return null;
    return sizeImage(Buffer.from(bytes));
  } catch {
    return null;
  }
};

const loadFallbackImage = async () => {
  try {
    return await sizeImage(await readFile(new URL('../public/og-still-life.jpg', import.meta.url)));
  } catch {
    return null;
  }
};

const kindLabel = type => {
  const labels = {
    product: 'PRODUCT',
    category: 'COLLECTION',
    shop: 'SHOP',
    brands: 'BRANDS',
    brand: 'BRAND',
    sale: 'SALE',
    help: 'CUSTOMER CARE',
    legal: 'INFORMATION'
  };
  return labels[type] || 'COSMETICS & MORE';
};

const makeSvg = async ({ title, description, type }) => {
  const [montserrat, interRegular, interSemibold, notoRegular, notoBold] = await fontData;
  const georgian = hasGeorgian(title);
  const rawTitle = displayTitle(title);
  const cardTitle = type === 'website'
    ? rawTitle.replace(/^LesiKo(?:\s*[—-])?\s*/i, '')
    : rawTitle;
  const supporting = clean(description, 150).split(/[.!?]/)[0];
  const label = type === 'website'
    ? (georgian ? 'თქვენი ყოველდღიური სილამაზის სივრცე' : 'YOUR EVERYDAY BEAUTY PLACE')
    : kindLabel(type);
  const titleSize = cardTitle.length > 72 ? 34 : cardTitle.length > 48 ? 40 : cardTitle.length > 32 ? 48 : 60;
  const titleFont = georgian ? 'Noto Sans Georgian' : 'Montserrat';
  const bodyFont = georgian ? 'Noto Sans Georgian' : 'Inter';
  const h = React.createElement;

  const svg = await satori(
    h('div', {
      style: {
        display: 'flex',
        width: WIDTH,
        height: HEIGHT,
        background: PAPER,
        color: DARK,
      },
    },
    h('div', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: 600,
        height: HEIGHT,
        padding: '58px 64px 36px',
      },
    },
    h('div', { style: { display: 'flex', flexDirection: 'column' } },
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'baseline',
          fontFamily: 'Montserrat',
          fontSize: 38,
          fontWeight: 700,
          letterSpacing: '-1.4px',
        },
      }, 'Lesi', h('span', { style: { color: GREEN } }, 'Ko.')),
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          marginTop: 46,
          color: MUTED,
          fontFamily: bodyFont,
          fontSize: georgian ? 14 : 15,
          fontWeight: 700,
          letterSpacing: georgian ? '0.2px' : '2.6px',
        },
      },
      h('span', {
        style: {
          display: 'flex',
          width: 14,
          height: 14,
          marginRight: 16,
          background: GREEN,
        },
      }),
      label)),
    h('div', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        flex: 1,
        paddingTop: 36,
        paddingBottom: 26,
      },
    },
    h('div', {
      style: {
        display: 'flex',
        fontFamily: titleFont,
        fontSize: titleSize,
        fontWeight: 700,
        lineHeight: 1.04,
        letterSpacing: georgian ? '-0.8px' : '-1.8px',
        maxHeight: 190,
        overflow: 'hidden',
      },
    }, cardTitle),
    supporting
      ? h('div', {
          style: {
            display: 'flex',
            marginTop: 24,
            maxWidth: 440,
            maxHeight: 62,
            overflow: 'hidden',
            color: MUTED,
            fontFamily: bodyFont,
            fontSize: georgian ? 20 : 21,
            fontWeight: 400,
            lineHeight: 1.4,
          },
        }, supporting)
      : null),
    h('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        paddingTop: 26,
        borderTop: '2px solid #DDE3D3',
        fontFamily: 'Inter',
        fontSize: 19,
        fontWeight: 600,
      },
    },
    'lesiko.ge',
    h('span', {
      style: {
        display: 'flex',
        width: 12,
        height: 12,
        borderRadius: 999,
        background: GREEN,
      },
    }))),
    h('div', { style: { display: 'flex', width: 600, height: HEIGHT, background: '#EDEFE8' } })),
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: [
        { name: 'Montserrat', data: montserrat, weight: 700, style: 'normal' },
        { name: 'Inter', data: interRegular, weight: 400, style: 'normal' },
        { name: 'Inter', data: interSemibold, weight: 600, style: 'normal' },
        { name: 'Noto Sans Georgian', data: notoRegular, weight: 400, style: 'normal' },
        { name: 'Noto Sans Georgian', data: notoBold, weight: 700, style: 'normal' },
      ],
    },
  );

  return Buffer.from(svg);
};

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    return res.end();
  }

  try {
    const url = new URL(req.url || '/api/og', 'https://www.lesiko.ge');
    const title = clean(url.searchParams.get('title'), 180);
    const description = clean(url.searchParams.get('description'), 180);
    const type = clean(url.searchParams.get('type'), 20).toLowerCase();
    const productImage = await loadImage(url.searchParams.get('image')) || await loadFallbackImage();
    const svg = await makeSvg({ title, description, type });
    const base = sharp(svg).png({ compressionLevel: 9, palette: true, quality: 95 });
    const png = productImage
      ? await base.composite([
          { input: productImage, left: 600, top: 0 },
          {
            input: Buffer.from(
              `<svg width="8" height="630" xmlns="http://www.w3.org/2000/svg">
                <rect width="8" height="630" fill="${GREEN}"/>
              </svg>`
            ),
            left: 596,
            top: 0
          },
          {
            input: Buffer.from(
              `<svg width="1200" height="12" xmlns="http://www.w3.org/2000/svg">
                <rect width="1200" height="12" fill="${GREEN}"/>
              </svg>`
            ),
            left: 0,
            top: 0
          }
        ]).toBuffer()
      : await base.toBuffer();

    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Length', String(png.length));
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000');
    res.setHeader('Content-Disposition', 'inline; filename="lesiko-share.png"');
    if (req.method === 'HEAD') return res.end();
    res.end(png);
  } catch (error) {
    console.error('OG image generation failed', error);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Unable to generate share image');
  }
}
