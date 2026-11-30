import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { getCompanyBranding } from './companyBranding.js';

test('preserves existing branding when configuration is absent or blank', () => {
  assert.deepEqual(getCompanyBranding({
    VITE_COMPANY_NAME: ' ',
    VITE_COMPANY_LOGO_URL: '',
  }), {
    name: 'Gabril Industries',
    logoUrl: '/GABRIL-LOGO-removebg.png',
    faviconUrl: '/Gab-icon.png',
  });
});

test('uses deployment branding with surrounding whitespace removed', () => {
  assert.deepEqual(getCompanyBranding({
    VITE_COMPANY_NAME: '  Example Factory  ',
    VITE_COMPANY_LOGO_URL: ' /example-logo.png ',
    VITE_COMPANY_FAVICON_URL: ' /example-icon.png ',
  }), {
    name: 'Example Factory',
    logoUrl: '/example-logo.png',
    faviconUrl: '/example-icon.png',
  });
});
