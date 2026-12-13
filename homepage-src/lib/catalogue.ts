export type CataloguePrice = { label: string; amount: number; variantId: string; variantName: string };
export type CataloguePrices = Record<string, CataloguePrice>;

export function cataloguePrices(settings: unknown): CataloguePrices {
  const rows = (settings as { products?: Array<{ slug?: string; price?: string; enabled?: boolean; variants?: Array<{ id?: string; name?: string; size?: string; enabled?: boolean; stock?: number }> }> })?.products;
  if (!Array.isArray(rows)) throw new Error('Catalogue products are unavailable');
  const result: CataloguePrices = {};
  for (const row of rows) {
    if (!row.slug || row.enabled === false) continue;
    const amount = Number(String(row.price || '').replace(/[^0-9.]/g, ''));
    const variant = (row.variants || []).find(item => item.enabled !== false && Number(item.stock) > 0 && (item.size === 'L' || /(?:^|\/)\s*L\s*$/i.test(item.name || '')));
    if (Number.isFinite(amount) && amount > 0 && variant?.id) {
      result[row.slug] = { label: row.price!, amount, variantId: variant.id, variantName: variant.name || '' };
    }
  }
  return result;
}

export async function fetchCataloguePrices(): Promise<CataloguePrices> {
  const host = typeof window === 'undefined' ? '' : window.location.hostname.toLowerCase().replace(/\.$/, '');
  const production = ['www.leatherculture.shop', 'leatherculture.shop', 'leatherculture.vercel.app', 'leatherculture-backend.onrender.com'].includes(host);
  const api = production ? 'https://leatherculture-backend.onrender.com' : '';
  const response = await fetch(`${api}/api/storefront/settings`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Catalogue request failed: ${response.status}`);
  return cataloguePrices(await response.json());
}
