import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import handler from '../api/seo.js';

test('SEO proxy preserves language and filtered-listing parameters', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamUrl = '';
  globalThis.fetch = async (url) => {
    upstreamUrl = String(url);
    return {
      status: 200,
      headers: new Headers({ 'x-robots-tag': 'all' }),
      text: async () => '<!doctype html><title>Rendered</title>',
    };
  };

  const headers = {};
  const chunks = [];
  const res = {
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    end(value) {
      if (value) chunks.push(String(value));
    },
  };

  try {
    await handler(
      {
        url: '/api/seo?doc=render&path=%2Fcategory%2Fskin-care&subCategory=serums&lang=ka',
      },
      res,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  const upstream = new URL(upstreamUrl);
  assert.equal(upstream.searchParams.get('path'), '/category/skin-care?subCategory=serums');
  assert.equal(upstream.searchParams.get('lang'), 'ka');
  assert.equal(headers.vary, 'User-Agent');
  assert.equal(headers['x-robots-tag'], 'all');
  assert.match(chunks.join(''), /Rendered/);
});

test('Vercel crawler matcher recognizes Facebook, WhatsApp, and Google', async () => {
  const config = JSON.parse(
    await readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
  );
  const botRewrite = config.rewrites.find(rewrite =>
    rewrite.destination?.includes('/api/seo?doc=render'),
  );
  assert.ok(botRewrite, 'crawler rewrite should exist');
  const condition = botRewrite.has.find(entry => entry.key === 'user-agent');
  const matcher = new RegExp(condition.value);

  assert.ok(matcher.test('facebookexternalhit/1.1'));
  assert.ok(matcher.test('WhatsApp/2.24.20'));
  assert.ok(matcher.test('Mozilla/5.0 (compatible; Googlebot/2.1)'));
});

test('Vercel serves the renamed SPA shell after crawler rewrites', async () => {
  const config = JSON.parse(
    await readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
  );
  const fallback = config.rewrites.at(-1);
  assert.equal(fallback.source, '/(.*)');
  assert.equal(fallback.destination, '/main.html');
  const previewRoot = config.redirects.find(redirect =>
    redirect.source === '/'
    && redirect.has?.some(condition =>
      condition.type === 'host' && condition.value === 'lesiko.vercel.app'),
  );
  assert.equal(previewRoot?.destination, 'https://www.lesiko.ge/');
  assert.equal(previewRoot?.permanent, true);

  const pkg = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8'),
  );
  assert.equal(pkg.scripts.postbuild, 'node scripts/prepare-vercel-output.mjs');
});

