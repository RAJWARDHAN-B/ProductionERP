import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { getCompanyAdminEmail, isCompanyAdmin } from './companyAccess.js';

test('admin access is disabled when no admin email is configured', () => {
  const adminEmail = getCompanyAdminEmail({});

  assert.equal(adminEmail, '');
  assert.equal(isCompanyAdmin('admin@example.com', adminEmail), false);
});

test('admin email configuration is trimmed and compared case-insensitively', () => {
  const adminEmail = getCompanyAdminEmail({ VITE_ADMIN_EMAIL: ' Admin@Example.com ' });

  assert.equal(adminEmail, 'admin@example.com');
  assert.equal(isCompanyAdmin('ADMIN@example.com', adminEmail), true);
  assert.equal(isCompanyAdmin('user@example.com', adminEmail), false);
});
