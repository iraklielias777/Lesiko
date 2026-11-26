/**
 * Mirror of lib/pricing.ts resolvePrice(): the amount charged must be the
 * amount the storefront showed. Keep the two in step. A variant with no price
 * follows the product; a variant with its own compare-at above its price is
 * on sale by itself; a variant priced exactly at the product's compare-at is
 * the old price copied into every shade and follows the product's sale; any
 * other variant price stands on its own.
 */
export const money = (value: unknown): number | null => {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export const resolveUnitPrice = (
  product: { price?: unknown; compare_at_price?: unknown },
  variant?: Record<string, unknown>,
): number => {
  const base = money(product.price) ?? 0;
  const compareRaw = money(product.compare_at_price);
  const baseCompare = compareRaw != null && compareRaw > base ? compareRaw : null;
  const variantPrice = variant ? money(variant.price) : null;
  if (variantPrice == null) return base;
  const variantCompare = variant ? money(variant.compareAtPrice ?? variant.compare_at_price) : null;
  if (variantCompare != null && variantCompare > variantPrice) return variantPrice;
  if (baseCompare != null && Math.abs(variantPrice - baseCompare) < 0.005) return base;
  return variantPrice;
};
