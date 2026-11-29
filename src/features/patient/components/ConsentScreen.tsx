import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Database, ShieldCheck } from 'lucide-react';
import { Alert, Button, Card } from '../../../shared/ui';
import type { PatientTranslations } from '../../i18n';

export interface ConsentScreenProps {
  mode: 'CONSENT' | 'EXIT';
  pt: PatientTranslations;
  initialCameraConsent: boolean;
  initialDerivedDataConsent: boolean | null;
  onSubmitConsent: (choices: {
    cameraConsentGranted: boolean;
    derivedDataConsentGranted: boolean;
  }) => void;
  onExitWithoutConsent: () => void;
  onReturnToConsent: () => void;
  onBackToWelcome: () => void;
}

export const ConsentScreen: React.FC<ConsentScreenProps> = ({
  mode,
  pt,
  initialCameraConsent,
  initialDerivedDataConsent,
  onSubmitConsent,
  onExitWithoutConsent,
  onReturnToConsent,
  onBackToWelcome,
}) => {
  const [cameraAccepted, setCameraAccepted] = useState<boolean>(initialCameraConsent);
  const [dataConsentChoice, setDataConsentChoice] = useState<boolean | null>(
    initialDerivedDataConsent
  );
  const [showValidationHint, setShowValidationHint] = useState<boolean>(false);

  if (mode === 'EXIT') {
    return (
      <Card className="flex flex-col gap-5" data-testid="screen-p02-exit">
        <Alert
          tone="info"
          title={pt.p02.exitHeading}
          description={pt.p02.exitBody}
        />
        <div>
          <Button
            variant="secondary"
            size="lg"
            onClick={onReturnToConsent}
            data-testid="p02-return-to-consent"
          >
            {pt.p02.returnToConsentButton}
          </Button>
        </div>
      </Card>
    );
  }

  const canContinue = cameraAccepted && dataConsentChoice !== null;

  const handleContinue = () => {
    if (!canContinue || dataConsentChoice === null) {
      setShowValidationHint(true);
      return;
    }
    setShowValidationHint(false);
    onSubmitConsent({
      cameraConsentGranted: true,
      derivedDataConsentGranted: dataConsentChoice,
    });
  };

  return (
    <Card className="flex flex-col gap-6" data-testid="screen-p02-consent">
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-300">
          {pt.p02.stepBadge}
        </span>
        <h2 className="text-2xl font-bold text-white">{pt.p02.heading}</h2>
        <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
          {pt.p02.subheading}
        </p>
      </div>

      {/* 1. Camera privacy acknowledgement */}
      <section
        aria-labelledby="p02-camera-title"
        className="rounded-2xl bg-slate-950/60 border border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-brand-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1.5">
            <h3 id="p02-camera-title" className="text-base font-semibold text-white">
              {pt.p02.cameraSectionTitle}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              {pt.p02.cameraOnDeviceNote}
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              {pt.p02.cameraNotMedicalNote}
            </p>
          </div>
        </div>

        <label className="min-h-[52px] flex items-start gap-3 p-3.5 rounded-xl bg-slate-900/90 border border-slate-700 cursor-pointer hover:border-slate-500 transition-colors">
          <input
            type="checkbox"
            checked={cameraAccepted}
            onChange={(e) => {
              setCameraAccepted(e.target.checked);
              setShowValidationHint(false);
            }}
            data-testid="p02-camera-consent-checkbox"
            className="mt-1 h-5 w-5 rounded border-slate-600 text-brand-500 focus:ring-brand-400 flex-shrink-0"
          />
          <span className="text-sm font-medium text-slate-100 leading-relaxed">
            {pt.p02.cameraConsentCheckboxLabel}
          </span>
        </label>
      </section>

      {/* 2. Separate derived-data storage/sharing choice */}
      <section
        aria-labelledby="p02-data-title"
        className="rounded-2xl bg-slate-950/60 border border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-brand-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h3 id="p02-data-title" className="text-base font-semibold text-white">
              {pt.p02.dataSectionTitle}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              {pt.p02.dataSectionDescription}
            </p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="p02-data-title"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <button
            type="button"
            role="radio"
            aria-checked={dataConsentChoice === true}
            onClick={() => {
              setDataConsentChoice(true);
              setShowValidationHint(false);
            }}
            data-testid="p02-data-consent-share"
            className={`min-h-[76px] text-left rounded-xl p-4 border transition-colors flex items-start justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
              dataConsentChoice === true
                ? 'bg-brand-950/60 border-brand-400 text-white'
                : 'bg-slate-900/70 border-slate-700 text-slate-200 hover:border-slate-500'
            }`}
          >
            <div className="space-y-1">
              <span className="block text-sm font-semibold">{pt.p02.dataShareOptionTitle}</span>
              <span className="block text-xs text-slate-300 leading-relaxed">
                {pt.p02.dataShareOptionDesc}
              </span>
            </div>
            {dataConsentChoice === true && (
              <Check className="w-5 h-5 text-brand-300 flex-shrink-0" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={dataConsentChoice === false}
            onClick={() => {
              setDataConsentChoice(false);
              setShowValidationHint(false);
            }}
            data-testid="p02-data-consent-local"
            className={`min-h-[76px] text-left rounded-xl p-4 border transition-colors flex items-start justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
              dataConsentChoice === false
                ? 'bg-brand-950/60 border-brand-400 text-white'
                : 'bg-slate-900/70 border-slate-700 text-slate-200 hover:border-slate-500'
            }`}
          >
            <div className="space-y-1">
              <span className="block text-sm font-semibold">
                {pt.p02.dataLocalOnlyOptionTitle}
              </span>
              <span className="block text-xs text-slate-300 leading-relaxed">
                {pt.p02.dataLocalOnlyOptionDesc}
              </span>
            </div>
            {dataConsentChoice === false && (
              <Check className="w-5 h-5 text-brand-300 flex-shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      </section>

      {showValidationHint && (
        <Alert tone="warning" title={pt.p02.consentRequiredHint} />
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            size="md"
            onClick={onBackToWelcome}
            data-testid="p02-back"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{pt.common.backButton}</span>
          </Button>
          <Button
            variant="ghost"
            size="md"
            onClick={onExitWithoutConsent}
            data-testid="p02-exit-button"
          >
            {pt.p02.exitButton}
          </Button>
        </div>

        <Button
          size="lg"
          disabled={!canContinue}
          onClick={handleContinue}
          data-testid="p02-continue"
        >
          <span>{pt.common.continueButton}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
};
