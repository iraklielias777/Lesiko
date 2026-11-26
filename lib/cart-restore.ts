import { ProductService } from '../services/product-service';
import type { CartItem } from '../types';

export type RestoreLine = {
  productId: string;
  variantId?: string | null;
  variantName?: string | null;
  quantity: number;
};

/**
 * Turns saved lines back into cart lines with live products and prices.
 * Products that are gone or out of stock are left out; quantities are capped
 * at what is in stock.
 */
export const rebuildCartLines = async (lines: RestoreLine[]): Promise<CartItem[]> => {
  if (lines.length === 0) return [];
  const products = await ProductService.getProductsByIds(lines.map(line => line.productId));
  const byId = new Map(products.map(p => [p.id, p]));
  const items: CartItem[] = [];
  for (const line of lines) {
    const product = byId.get(line.productId);
    if (!product) continue;
    const variant = line.variantId
      ? product.variants?.find(v => v.id === line.variantId)
      : line.variantName
        ? product.variants?.find(v => v.name === line.variantName)
        : undefined;
    const stock = variant && typeof variant.inventoryQuantity === 'number'
      ? variant.inventoryQuantity
      : product.inventoryQuantity ?? 0;
    if (stock <= 0) continue;
    items.push({
      id: crypto.randomUUID(),
      product,
      quantity: Math.min(line.quantity, stock),
      selectedVariant: variant,
    });
  }
  return items;
};
