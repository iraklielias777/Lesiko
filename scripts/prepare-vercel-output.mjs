import { rename } from 'node:fs/promises';

// Vercel gives a physical index.html precedence over root rewrites. Rename the
// production shell so social crawlers reach /api/seo while shoppers still fall
// through to the SPA rewrite. Local Vite preview keeps its normal index.html.
if (process.env.VERCEL === '1') {
  await rename(
    new URL('../dist/index.html', import.meta.url),
    new URL('../dist/main.html', import.meta.url),
  );
  console.log('Prepared dist/main.html for Vercel routing.');
}
