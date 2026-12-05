import { createContext, useContext } from 'react';
import type { AuthSession, SupportedLanguage } from '../../shared/contracts';
import type { LocalizedStrings } from '../../types/i18n';

export interface AppShellContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: LocalizedStrings;
  currentPath: string;
  navigate: (to: string) => void;
  authSession: AuthSession | null;
  setAuthSession: (session: AuthSession | null) => void;
  logout: () => void;
}

export const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShell(): AppShellContextValue {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error('useAppShell must be used inside AppProviders');
  }
  return ctx;
}
