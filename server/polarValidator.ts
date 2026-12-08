export interface PolarValidationResult {
  valid: boolean;
  status?: string;
  usage?: number;
  limitUsage?: number | null;
  remainingUsage?: number | null;
  expiresAt?: string | null;
  error?: string;
  httpStatus?: number;
}

interface PolarValidateApiResponse {
  id?: string;
  status?: string;
  usage?: number;
  limit_usage?: number | null;
  expires_at?: string | null;
  detail?: string | Array<{ msg?: string }>;
  error?: string;
  error_description?: string;
}

export async function validatePolarLicenseKey(
  licenseKey: string,
  incrementUsage = 0,
): Promise<PolarValidationResult> {
  const trimmedKey = licenseKey.trim();
  if (!trimmedKey || trimmedKey.length < 6 || trimmedKey.length > 200) {
    return {
      valid: false,
      error: 'Please enter a valid Polar.sh license key.',
      httpStatus: 400,
    };
  }

  const organizationId = process.env.POLAR_ORGANIZATION_ID?.trim();
  if (!organizationId) {
    return {
      valid: false,
      error:
        'Polar license validation is not yet configured on the server (POLAR_ORGANIZATION_ID is missing).',
      httpStatus: 503,
    };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  const accessToken = process.env.POLAR_ACCESS_TOKEN?.trim();
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const payload: Record<string, unknown> = {
    key: trimmedKey,
    organization_id: organizationId,
  };

  if (incrementUsage > 0) {
    payload.increment_usage = Math.floor(incrementUsage);
  }

  try {
    const response = await fetch(
      'https://api.polar.sh/v1/customer-portal/license-keys/validate',
      {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      },
    );

    const data = (await response.json().catch(() => ({}))) as PolarValidateApiResponse;

    if (!response.ok) {
      let message = 'License key validation failed.';
      if (typeof data.detail === 'string') {
        message = data.detail;
      } else if (Array.isArray(data.detail) && data.detail[0]?.msg) {
        message = data.detail[0].msg;
      } else if (data.error_description) {
        message = data.error_description;
      } else if (data.error) {
        message = data.error;
      }

      return {
        valid: false,
        error: message,
        httpStatus: response.status === 404 ? 403 : response.status,
      };
    }

    const isGranted = data.status === 'granted';
    if (!isGranted) {
      return {
        valid: false,
        status: data.status,
        error: `License key status is "${data.status ?? 'inactive'}".`,
        httpStatus: 403,
      };
    }

    if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) {
      return {
        valid: false,
        status: 'expired',
        expiresAt: data.expires_at,
        error: 'This license key has expired. Renew your subscription on Polar.sh.',
        httpStatus: 403,
      };
    }

    const usage = typeof data.usage === 'number' ? data.usage : 0;
    const limitUsage = typeof data.limit_usage === 'number' ? data.limit_usage : null;
    const remainingUsage =
      limitUsage !== null ? Math.max(0, limitUsage - usage) : null;

    return {
      valid: true,
      status: data.status,
      usage,
      limitUsage,
      remainingUsage,
      expiresAt: data.expires_at ?? null,
      httpStatus: 200,
    };
  } catch (err) {
    return {
      valid: false,
      error:
        err instanceof Error
          ? `Could not reach Polar.sh license server: ${err.message}`
          : 'Could not reach Polar.sh license server.',
      httpStatus: 502,
    };
  }
}
