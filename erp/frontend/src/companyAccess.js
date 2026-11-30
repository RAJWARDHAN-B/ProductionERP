export function getCompanyAdminEmail(env) {
  return typeof env.VITE_ADMIN_EMAIL === 'string'
    ? env.VITE_ADMIN_EMAIL.trim().toLowerCase()
    : '';
}

export const companyAdminEmail = getCompanyAdminEmail(import.meta.env ?? {});

export function isCompanyAdmin(email, adminEmail = companyAdminEmail) {
  if (typeof email !== 'string' || !adminEmail) return false;
  return email.trim().toLowerCase() === adminEmail;
}
