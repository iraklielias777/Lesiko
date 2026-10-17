import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import handler from '../api/og.js';

const render = async (params) => {
  const chunks = [];
  const headers = {};
  const res = {
    statusCode: 200,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    end(value) {
      if (value) chunks.push(Buffer.from(value));
    },
  };
  await handler(
    {
      method: 'GET',
      url: `/api/og?${new URLSearchParams({ ...params, v: '3' })}`,
    },
    res,
  );
  return { body: Buffer.concat(chunks), headers, status: res.statusCode };
};

const cases = [
  {
    name: 'homepage English',
    params: {
      title: 'LesiKo Cosmetics & More',
      description: 'Carefully selected cosmetics, skincare, makeup, haircare and more.',
      type: 'website',
    },
  },
  {
    name: 'homepage Georgian',
    params: {
      title: 'LesiKo — კოსმეტიკა და მეტი',
      description: 'გულდასმით შერჩეული კოსმეტიკა, კანის, თმისა და სხეულის მოვლის საშუალებები.',
      type: 'website',
    },
  },
  {
    name: 'long product',
    params: {
      title: 'Vitamin Active Hydrating Cooling Eye Gel-Patch | Vitex',
      description: 'A carefully selected product for your everyday beauty routine.',
      type: 'product',
    },
  },
  { name: 'category', params: { title: 'Skin Care', type: 'category' } },
  { name: 'brand', params: { title: 'Beauty of Joseon', type: 'brand' } },
  { name: 'sale', params: { title: 'Sale', type: 'sale' } },
  { name: 'help', params: { title: 'Help Center', type: 'help' } },
  {
    name: 'failed remote image fallback',
    params: {
      title: 'Bath & Body',
      type: 'shop',
      image: 'https://127.0.0.1/not-allowed.jpg',
    },
  },
];

test('all social-card variants are valid 1200 × 630 PNGs', async () => {
  for (const card of cases) {
    const result = await render(card.params);
    assert.equal(result.status, 200, card.name);
    assert.equal(result.headers['content-type'], 'image/png', card.name);
    const metadata = await sharp(result.body).metadata();
    assert.equal(metadata.format, 'png', card.name);
    assert.equal(metadata.width, 1200, card.name);
    assert.equal(metadata.height, 630, card.name);
  }
});

test('homepage renderer stays identical to the committed social-card snapshot', async () => {
  const generated = await render(cases[0].params);
  const snapshot = await readFile(new URL('../public/og-default.png', import.meta.url));
  assert.deepEqual(generated.body, snapshot);
});

test('layout keeps its centered divider, full top rule, and rendered title area', async () => {
  const { body } = await render(cases[1].params);
  const { data, info } = await sharp(body).removeAlpha().raw().toBuffer({
    resolveWithObject: true,
  });
  const pixel = (x, y) => {
    const offset = (y * info.width + x) * info.channels;
    return [...data.subarray(offset, offset + 3)];
  };

  assert.deepEqual(pixel(100, 5), [174, 209, 54]);
  assert.deepEqual(pixel(1100, 5), [174, 209, 54]);
  assert.deepEqual(pixel(599, 300), [174, 209, 54]);

  const titleStats = await sharp(body)
    .extract({ left: 50, top: 205, width: 470, height: 190 })
    .stats();
  assert.ok(titleStats.channels[0].stdev > 20, 'title glyphs should be visibly rendered');
});

