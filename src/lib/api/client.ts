export class ApiError extends Error {
  status: number;
  missingEnvVars?: string[];
  code?: string;

  constructor(message: string, status: number, extra?: { missingEnvVars?: string[]; code?: string }) {
    super(message);
    this.status = status;
    this.missingEnvVars = extra?.missingEnvVars;
    this.code = extra?.code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { accessToken?: string | null; businessId?: string | null } = {},
): Promise<T> {
  const { accessToken, businessId, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);
  if (!reqHeaders.has('Content-Type') && rest.body) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    reqHeaders.set('Authorization', `Bearer ${accessToken}`);
  }
  if (businessId) {
    reqHeaders.set('x-business-id', businessId);
  }

  const res = await fetch(path, {
    ...rest,
    headers: reqHeaders,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(payload.error || `Request failed (${res.status})`, res.status, {
      missingEnvVars: payload.missingEnvVars,
      code: payload.code,
    });
  }
  return payload as T;
}

export function formatINR(amount: number | string | null | undefined): string {
  const n = typeof amount === 'string' ? Number.parseFloat(amount) : Number(amount ?? 0);
  if (!Number.isFinite(n)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}
