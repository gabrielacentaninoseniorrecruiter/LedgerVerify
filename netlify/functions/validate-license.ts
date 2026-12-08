import { validatePolarLicenseKey } from '../../server/polarValidator.ts';

interface NetlifyEvent {
  httpMethod: string;
  body: string | null;
  isBase64Encoded?: boolean;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export const handler = async (event: NetlifyEvent) => {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  try {
    const rawBody = event.isBase64Encoded && event.body
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body ?? '{}';
    const body = JSON.parse(rawBody) as { licenseKey?: string };
    const licenseKey = typeof body.licenseKey === 'string' ? body.licenseKey : '';

    const result = await validatePolarLicenseKey(licenseKey, 0);
    return {
      statusCode: result.httpStatus ?? (result.valid ? 200 : 400),
      headers: JSON_HEADERS,
      body: JSON.stringify(result),
    };
  } catch {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ valid: false, error: 'Invalid JSON request body.' }),
    };
  }
};
