/** Display name for the shopper's language. Orders still store the English name. */
export const productDisplayName = (
  product: { name: string; nameKa?: string | null },
  language: string,
) => (language === 'ka' && product.nameKa) || product.name;
