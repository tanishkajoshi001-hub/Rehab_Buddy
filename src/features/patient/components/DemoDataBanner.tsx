import React from 'react';
import { FlaskConical } from 'lucide-react';
import type { PatientTranslations } from '../../i18n';

export interface DemoDataBannerProps {
  pt: PatientTranslations;
}

export const DemoDataBanner: React.FC<DemoDataBannerProps> = ({ pt }) => {
  return (
    <div
      role="note"
      aria-label={pt.common.demoBannerTitle}
      className="w-full rounded-2xl bg-amber-950/35 border border-amber-700/60 px-4 py-3 flex items-start gap-3 text-amber-100"
      data-testid="demo-data-banner"
    >
      <FlaskConical className="w-5 h-5 text-amber-300 flex-shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0">
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-amber-900/70 text-amber-200 border border-amber-700/70">
          {pt.common.demoBannerTitle}
        </span>
        <p className="text-xs text-amber-100/90 mt-1.5 leading-relaxed">
          {pt.common.demoBannerBody}
        </p>
      </div>
    </div>
  );
};
