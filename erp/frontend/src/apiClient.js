import { supabase } from './supabaseClient.js';

export function createApiClient({ baseUrl, getAccessToken, fetchImpl = globalThis.fetch }) {
  const normalizedBaseUrl = typeof baseUrl === 'string'
    ? baseUrl.trim().replace(/\/+$/, '')
    : '';

  return async (path, options = {}) => {
    if (!normalizedBaseUrl) {
      throw new Error('Backend API URL is not configured.');
    }

    const accessToken = await getAccessToken();
    if (!accessToken) {
      throw new Error('You must be signed in to access the backend API.');
    }

    const headers = new Headers(options.headers);
    headers.set('Authorization', `Bearer ${accessToken}`);
    headers.set('Accept', 'application/json');
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetchImpl(`${normalizedBaseUrl}${path}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      let message = `Backend API request failed (${response.status}).`;
      if (response.headers.get('content-type')?.includes('application/json')) {
        const body = await response.json();
        if (typeof body?.error === 'string') message = body.error;
      }
      throw new Error(message);
    }

    if (response.status === 204) return null;
    return response.json();
  };
}

export function buildProductionReportsPath(filters = {}) {
  const params = new URLSearchParams();
  const queryKeys = {
    date: 'date',
    startDate: 'start_date',
    endDate: 'end_date',
    shift: 'shift',
    limit: 'limit',
  };

  for (const [filterKey, queryKey] of Object.entries(queryKeys)) {
    const value = filters[filterKey];
    if (value !== undefined && value !== null && value !== '') {
      params.set(queryKey, String(value));
    }
  }

  const query = params.toString();
  return query ? `/production-reports?${query}` : '/production-reports';
}

const apiRequest = createApiClient({
  baseUrl: import.meta.env?.VITE_API_URL,
  getAccessToken: async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session?.access_token ?? null;
  },
});

export const fetchProductionReports = (filters) =>
  apiRequest(buildProductionReportsPath(filters));

export const createProductionReport = (report) =>
  apiRequest('/production-reports', {
    method: 'POST',
    body: JSON.stringify(report),
  });

export const updateProductionReport = (id, report) =>
  apiRequest(`/production-reports/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(report),
  });

export const deleteProductionReport = (id) =>
  apiRequest(`/production-reports/${encodeURIComponent(id)}`, { method: 'DELETE' });
