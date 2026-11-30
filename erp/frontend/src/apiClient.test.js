import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { buildProductionReportsPath, createApiClient } from './apiClient.js';

test('production report filters become URL-encoded query parameters', () => {
  assert.equal(
    buildProductionReportsPath({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      shift: '1st',
      limit: 1500,
    }),
    '/production-reports?start_date=2026-01-01&end_date=2026-01-31&shift=1st&limit=1500',
  );
});

test('API client sends the current bearer token', async () => {
  let requestUrl;
  let requestOptions;
  const request = createApiClient({
    baseUrl: 'https://erp.example.com/',
    getAccessToken: async () => 'verified-access-token',
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  const result = await request('/production-reports');

  assert.equal(requestUrl, 'https://erp.example.com/production-reports');
  assert.equal(requestOptions.headers.get('Authorization'), 'Bearer verified-access-token');
  assert.deepEqual(result, { success: true });
});

test('API client sends JSON write requests with the correct method and content type', async () => {
  let requestOptions;
  const request = createApiClient({
    baseUrl: 'https://erp.example.com',
    getAccessToken: async () => 'verified-access-token',
    fetchImpl: async (_url, options) => {
      requestOptions = options;
      return new Response(JSON.stringify({ id: 'report-id' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  const report = { machine_no: 'M1', actual_production: 120 };

  await request('/production-reports', {
    method: 'POST',
    body: JSON.stringify(report),
  });

  assert.equal(requestOptions.method, 'POST');
  assert.equal(requestOptions.headers.get('Content-Type'), 'application/json');
  assert.deepEqual(JSON.parse(requestOptions.body), report);
});

test('API client refuses requests without a session token', async () => {
  let fetchCalled = false;
  const request = createApiClient({
    baseUrl: 'https://erp.example.com',
    getAccessToken: async () => null,
    fetchImpl: async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    },
  });

  await assert.rejects(request('/production-reports'), /must be signed in/i);
  assert.equal(fetchCalled, false);
});

test('API client surfaces backend error messages', async () => {
  const request = createApiClient({
    baseUrl: 'https://erp.example.com',
    getAccessToken: async () => 'verified-access-token',
    fetchImpl: async () => new Response(JSON.stringify({ error: 'Insufficient role' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    }),
  });

  await assert.rejects(request('/production-reports'), /Insufficient role/);
});
