export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  roles: string[];
  permissions: string[];
  totpEnabled: boolean;
  isPrivileged: boolean;
  totpSetupRecommended?: boolean;
  sessionId?: string;
  lastLoginAt?: string | null;
}

const ACCESS_TOKEN_STORAGE_KEY = 'secops_access_token_mem';

let memoryAccessToken: string | null = null;
let pendingRefreshPromise: Promise<string | null> | null = null;

export function getAccessToken(): string | null {
  if (memoryAccessToken) return memoryAccessToken;
  if (typeof window !== 'undefined') {
    memoryAccessToken = window.sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  }
  return memoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  memoryAccessToken = token;
  if (typeof window !== 'undefined') {
    if (token) {
      window.sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    }
  }
}

export function getApiBaseUrl(): string {
  // In browser, use relative `/api` proxy configured in next.config.mjs so HttpOnly cookies are 1st-party
  if (typeof window !== 'undefined') {
    return '/api';
  }
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
}

export async function silentRefreshAccessToken(): Promise<string | null> {
  if (pendingRefreshPromise) {
    return pendingRefreshPromise;
  }

  pendingRefreshPromise = (async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        setAccessToken(null);
        return null;
      }

      const data = await res.json();
      if (data?.accessToken) {
        setAccessToken(data.accessToken);
        return data.accessToken as string;
      }
      return null;
    } catch {
      return null;
    } finally {
      pendingRefreshPromise = null;
    }
  })();

  return pendingRefreshPromise;
}

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(message: string, status: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch<T = any>(
  endpoint: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {},
): Promise<T> {
  const { skipAuthRefresh, headers: customHeaders, ...rest } = options;
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${getApiBaseUrl()}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const buildHeaders = (token: string | null) => {
    const headers = new Headers(customHeaders ?? {});
    if (!headers.has('Content-Type') && rest.body && !(rest.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  };

  let res = await fetch(url, {
    ...rest,
    credentials: 'include',
    headers: buildHeaders(getAccessToken()),
  });

  if (
    res.status === 401 &&
    !skipAuthRefresh &&
    !endpoint.includes('/auth/login') &&
    !endpoint.includes('/auth/refresh') &&
    !endpoint.includes('/auth/2fa/verify')
  ) {
    const refreshedToken = await silentRefreshAccessToken();
    if (refreshedToken) {
      res = await fetch(url, {
        ...rest,
        credentials: 'include',
        headers: buildHeaders(refreshedToken),
      });
    }
  }

  const contentType = res.headers.get('content-type') ?? '';
  const body = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : await res.text().catch(() => null);

  if (!res.ok) {
    const errMsg =
      (body && typeof body === 'object' && (body.message || body.error)) ||
      `Request failed with status ${res.status}`;
    throw new ApiError(Array.isArray(errMsg) ? errMsg.join(', ') : String(errMsg), res.status, body);
  }

  return body as T;
}
