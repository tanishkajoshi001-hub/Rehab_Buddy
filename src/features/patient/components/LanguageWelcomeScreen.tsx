import React from 'react';
import { Check, Languages, ShieldAlert, ArrowRight, ArrowLeft } from 'lucide-react';
import type { SupportedLanguage } from '../../../shared/contracts';
import { Alert, Button, Card } from '../../../shared/ui';
import type { PatientTranslations } from '../../i18n';

export interface LanguageWelcomeScreenProps {
  mode: 'LANGUAGE' | 'WELCOME';
  language: SupportedLanguage;
  pt: PatientTranslations;
  onSelectLanguage: (language: SupportedLanguage) => void;
  onContinueFromLanguage: () => void;
  onBackToLanguage: () => void;
  onAcknowledgeWelcome: () => void;
}

export const LanguageWelcomeScreen: React.FC<LanguageWelcomeScreenProps> = ({
  mode,
  language,
  pt,
  onSelectLanguage,
  onContinueFromLanguage,
  onBackToLanguage,
  onAcknowledgeWelcome,
}) => {
  if (mode === 'LANGUAGE') {
    const languageChoices: Array<{
      code: SupportedLanguage;
      title: string;
      subtitle: string;
    }> = [
      {
        code: 'en',
        title: pt.p01.englishOptionTitle,
        subtitle: pt.p01.englishOptionSubtitle,
      },
      {
        code: 'hi',
        title: pt.p01.hindiOptionTitle,
        subtitle: pt.p01.hindiOptionSubtitle,
      },
    ];

    return (
      <Card className="flex flex-col gap-6" data-testid="screen-p01-language">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-300">
            <Languages className="w-4 h-4" aria-hidden="true" />
            <span>{pt.p01.stepBadge}</span>
          </div>
          <h2 className="text-2xl font-bold text-white">{pt.p01.languageHeading}</h2>
          <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
            {pt.p01.languageSubheading}
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label={pt.p01.languageHeading}
          className="grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          {languageChoices.map((choice) => {
            const isSelected = language === choice.code;
            return (
              <button
                key={choice.code}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelectLanguage(choice.code)}
                data-testid={`language-choice-${choice.code}`}
                className={`min-h-[88px] w-full text-left rounded-2xl p-5 border transition-colors flex items-start justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
                  isSelected
                    ? 'bg-brand-950/60 border-brand-400 text-white'
                    : 'bg-slate-950/60 border-slate-800 text-slate-200 hover:border-slate-600'
                }`}
              >
                <div className="space-y-1">
                  <span className="block text-lg font-bold">{choice.title}</span>
                  <span className="block text-xs text-slate-300">{choice.subtitle}</span>
                </div>
                {isSelected && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-500 text-slate-950 flex-shrink-0">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{pt.p01.selectedBadge}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <Alert
          tone="info"
          title={pt.p01.welcomeMedicalTitle}
          description={pt.common.medicalAdviceNotice}
        />

        <div className="flex justify-end">
          <Button
            size="lg"
            onClick={onContinueFromLanguage}
            data-testid="p01-language-continue"
          >
            <span>{pt.common.continueButton}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-6" data-testid="screen-p01-welcome">
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-300">
          {pt.p01.stepBadge}
        </span>
        <h2 className="text-2xl font-bold text-white">{pt.p01.welcomeHeading}</h2>
        <p className="text-base text-slate-200 leading-relaxed max-w-2xl">
          {pt.p01.welcomeLead}
        </p>
      </div>

      <ul className="space-y-3 rounded-2xl bg-slate-950/60 border border-slate-800 p-4">
        {pt.p01.welcomePoints.map((point) => (
          <li key={point} className="flex items-start gap-3 text-sm text-slate-200">
            <span className="mt-0.5 w-6 h-6 rounded-full bg-brand-950 border border-brand-700/60 text-brand-300 inline-flex items-center justify-center flex-shrink-0">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            <span className="leading-relaxed">{point}</span>
          </li>
        ))}
      </ul>

      <div className="rounded-2xl bg-slate-950/70 border border-slate-700 p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-brand-300 flex-shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-white">{pt.p01.welcomeMedicalTitle}</p>
          <p className="text-sm text-slate-300 leading-relaxed">{pt.p01.welcomeMedicalBody}</p>
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <Button
          variant="secondary"
          size="md"
          onClick={onBackToLanguage}
          data-testid="p01-welcome-back"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{pt.common.backButton}</span>
        </Button>
        <Button
          size="lg"
          onClick={onAcknowledgeWelcome}
          data-testid="p01-welcome-continue"
        >
          <span>{pt.p01.startJourneyCta}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
};
