-- Align live SEO content with LesiKo's actual "Cosmetics & More" positioning.
-- Merge only the fields owned by this migration so later admin additions remain.

update public.site_content
set content = jsonb_set(
  jsonb_set(
    content,
    '{defaults}',
    coalesce(content -> 'defaults', '{}'::jsonb) || jsonb_build_object(
      'title', 'LesiKo Cosmetics & More',
      'titleKa', 'LesiKo — კოსმეტიკა და მეტი',
      'description', 'Carefully selected cosmetics, skincare, makeup, haircare and more. Trusted quality, great prices, and delivery across Georgia.',
      'descriptionKa', 'გულდასმით შერჩეული კოსმეტიკა, კანის, თმისა და სხეულის მოვლის საშუალებები. სანდო ხარისხი, სასიამოვნო ფასები და მიწოდება მთელ საქართველოში.',
      'keywords', 'cosmetics, skincare, makeup, haircare, beauty store Georgia',
      'keywordsKa', 'კოსმეტიკა, კანის მოვლა, მაკიაჟი, თმის მოვლა, სილამაზის მაღაზია'
    ),
    true
  ),
  '{pages,home}',
  coalesce(content #> '{pages,home}', '{}'::jsonb) || jsonb_build_object(
    'title', 'LesiKo Cosmetics & More',
    'titleKa', 'LesiKo — კოსმეტიკა და მეტი',
    'description', 'Carefully selected cosmetics, skincare, makeup, haircare and more. Trusted quality, great prices, and delivery across Georgia.',
    'descriptionKa', 'გულდასმით შერჩეული კოსმეტიკა, კანის, თმისა და სხეულის მოვლის საშუალებები. სანდო ხარისხი, სასიამოვნო ფასები და მიწოდება მთელ საქართველოში.',
    'keywords', 'cosmetics, skincare, makeup, haircare, beauty store Georgia',
    'keywordsKa', 'კოსმეტიკა, კანის მოვლა, მაკიაჟი, თმის მოვლა, სილამაზის მაღაზია',
    'ogImage', ''
  ),
  true
)
where key = 'seo_pages';
