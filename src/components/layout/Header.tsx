import React from 'react';
import { Language, LocalizedStrings } from '../../types/i18n';
import type { AuthSession } from '../../shared/contracts';
import { APP_ROUTES } from '../../shared/contracts';

interface HeaderProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  t: LocalizedStrings;
  onLogoClick?: () => void;
  authSession?: AuthSession | null;
  onSignOut?: () => void;
  currentPath?: string;
  onNavigate?: (path: string) => void;
  patientTab?: 'home' | 'plan' | 'progress' | 'dashboard';
  onPatientTabChange?: (tab: 'home' | 'plan' | 'progress' | 'dashboard') => void;
}

export const Header: React.FC<HeaderProps> = ({
  language,
  onLanguageChange,
  onLogoClick,
  authSession,
  onSignOut,
  currentPath,
  onNavigate,
  patientTab = 'home',
  onPatientTabChange,
}) => {
  const isPatientRoute = currentPath?.startsWith(APP_ROUTES.PATIENT);

  return (
    <header className="w-full border-b border-[#E5EAE7] bg-white relative z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          {/* Brand identity */}
          <button
            type="button"
            onClick={onLogoClick}
            className="flex items-center gap-2 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#146C43]"
          >
            <h1 className="text-xl font-bold tracking-tight text-[#146C43]">
              RehabBuddy
            </h1>
          </button>

          {/* Patient Top Navigation */}
          {isPatientRoute && (
            <nav className="flex items-center gap-1" aria-label="Patient Navigation">
              {(
                [
                  { id: 'home', label: language === 'hi' ? 'होम' : 'Home' },
                  { id: 'dashboard', label: language === 'hi' ? 'डैशबोर्ड' : 'Dashboard' },
                  { id: 'progress', label: language === 'hi' ? 'प्रगति' : 'Progress' },
                ] as const
              ).map((tab) => {
                const active = patientTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onPatientTabChange?.(tab.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#E6F4EC] text-[#146C43]'
                        : 'text-[#4B5563] hover:text-[#111C16] hover:bg-[#F2F5F3]'
                    }`}
                    data-testid={`patient-nav-${tab.id}`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* Right Section: Language Toggle, Help & Sign out */}
        <div className="flex items-center gap-2.5">
          {authSession && onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="hidden sm:inline-flex text-xs font-medium text-[#4B5563] hover:text-[#111C16] px-2.5 py-1.5 rounded-lg hover:bg-[#F2F5F3] transition-colors"
            >
              Sign out
            </button>
          )}

          <button
            type="button"
            onClick={() => onLanguageChange(language === 'en' ? 'hi' : 'en')}
            aria-label={language === 'en' ? 'हिंदी में बदलें' : 'Switch to English'}
            className="px-3.5 py-1.5 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F7F9F8] text-xs font-medium text-[#111C16] transition-colors"
          >
            {language === 'en' ? 'हिन्दी' : 'English'}
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.(APP_ROUTES.TRACKING)}
            className="px-3.5 py-1.5 rounded-lg border border-[#D8E0DB] bg-white hover:bg-[#F7F9F8] text-xs font-medium text-[#111C16] transition-colors"
          >
            {language === 'hi' ? 'मदद' : 'Help'}
          </button>
        </div>
      </div>
    </header>
  );
};
