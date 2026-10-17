import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveEntitySeo as resolveBrowserEntity,
  resolvePageSeo as resolveBrowserPage,
} from '../lib/seo.ts';
import {
  resolveEntitySeo as resolveEdgeEntity,
  resolvePageSeo as resolveEdgePage,
} from '../supabase/functions/seo/seo-core.ts';

const seo = {
  titleTemplate: '%s | %site%',
  robotsExtra: '',
  verification: {},
  defaults: {
    title: 'LesiKo Cosmetics & More',
    titleKa: 'LesiKo — კოსმეტიკა და მეტი',
    description: 'Carefully selected beauty products.',
    descriptionKa: 'გულდასმით შერჩეული სილამაზის პროდუქტები.',
    keywords: 'cosmetics, beauty',
    keywordsKa: 'კოსმეტიკა, სილამაზე',
    ogImage: '',
    noindex: false,
  },
  pages: {
    home: {
      title: 'LesiKo Cosmetics & More',
      titleKa: 'LesiKo — კოსმეტიკა და მეტი',
      description: 'Trusted quality and delivery across Georgia.',
      descriptionKa: 'სანდო ხარისხი და მიწოდება მთელ საქართველოში.',
      keywords: 'Georgia',
      keywordsKa: 'საქართველო',
      ogImage: '',
      noindex: false,
    },
  },
};

const settings = {
  storeName: 'LesiKo Cosmetics',
  ogImage: '',
};

for (const isKa of [false, true]) {
  test(`browser and edge page SEO agree for ${isKa ? 'KA' : 'EN'}`, () => {
    const browser = resolveBrowserPage({
      seo,
      pageKey: 'home',
      isKa,
      settings,
    });
    const edge = resolveEdgePage(seo, 'home', {
      isKa,
      storeName: settings.storeName,
      ogImage: settings.ogImage,
    });
    assert.deepEqual(browser, edge);
  });

  test(`browser and edge entity SEO agree for ${isKa ? 'KA' : 'EN'}`, () => {
    const entity = {
      metaTitle: 'Hydrating Serum',
      metaTitleKa: 'დამატენიანებელი შრატი',
      metaDescription: 'Daily hydration from a trusted beauty brand.',
      metaDescriptionKa: 'ყოველდღიური დატენიანება სანდო ბრენდისგან.',
      metaKeywords: 'serum, hydration',
    };
    const generated = {
      title: 'Fallback Serum',
      description: 'Fallback description',
      keywords: 'fallback',
      image: 'https://example.com/product.jpg',
    };
    const browser = resolveBrowserEntity({
      entity,
      seo,
      isKa,
      settings,
      generatedTitle: generated.title,
      generatedDescription: generated.description,
      generatedKeywords: generated.keywords,
      image: generated.image,
    });
    const edge = resolveEdgeEntity(entity, seo, {
      isKa,
      storeName: settings.storeName,
      ogImage: settings.ogImage,
      generatedTitle: generated.title,
      generatedDescription: generated.description,
      generatedKeywords: generated.keywords,
      image: generated.image,
    });
    assert.deepEqual(browser, edge);
  });
}

test('sparse legacy entity copy yields to a useful generated description', () => {
  const entity = { metaDescription: 'Anua?' };
  const generatedDescription =
    'Shop Anua beauty products at LesiKo. Trusted quality, great prices, and delivery across Georgia.';
  const browser = resolveBrowserEntity({
    entity,
    seo,
    isKa: false,
    settings,
    generatedTitle: 'Anua',
    generatedDescription,
  });
  const edge = resolveEdgeEntity(entity, seo, {
    isKa: false,
    storeName: settings.storeName,
    ogImage: settings.ogImage,
    generatedTitle: 'Anua',
    generatedDescription,
  });

  assert.equal(browser.description, generatedDescription);
  assert.deepEqual(browser, edge);
});

