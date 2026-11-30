export function getCompanyBranding(env) {
  return {
    name: env.VITE_COMPANY_NAME?.trim() || 'Gabril Industries',
    logoUrl: env.VITE_COMPANY_LOGO_URL?.trim() || '/GABRIL-LOGO-removebg.png',
    faviconUrl: env.VITE_COMPANY_FAVICON_URL?.trim() || '/Gab-icon.png',
  };
}

export const companyBranding = getCompanyBranding(import.meta.env ?? {});
