const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function normalizePublicCheckoutUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return '';
}

export const handler = async () => {
  return {
    statusCode: 200,
    headers: JSON_HEADERS,
    body: JSON.stringify({
      starterCheckoutUrl: normalizePublicCheckoutUrl(
        process.env.VITE_POLAR_STARTER_CHECKOUT_URL,
      ),
      proCheckoutUrl: normalizePublicCheckoutUrl(
        process.env.VITE_POLAR_PRO_CHECKOUT_URL,
      ),
    }),
  };
};
