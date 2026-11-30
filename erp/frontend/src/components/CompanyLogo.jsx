import { useState } from 'react';
import { companyBranding } from '../companyBranding';

export default function CompanyLogo({ className, fallbackClassName }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <span className={fallbackClassName}>{companyBranding.name}</span>;
  }

  return (
    <img
      src={companyBranding.logoUrl}
      alt={`${companyBranding.name} logo`}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
