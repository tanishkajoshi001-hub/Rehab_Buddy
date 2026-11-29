/**
 * @fileoverview Local persistence helper for patient language selection (PRD Section 4.2 P01).
 */

import type { SupportedLanguage } from '../../shared/contracts';

export const PATIENT_LANGUAGE_STORAGE_KEY = 'rehabbuddy.patient.language';

export function readStoredPatientLanguage(): SupportedLanguage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const stored = window.localStorage.getItem(PATIENT_LANGUAGE_STORAGE_KEY);
    return stored === 'en' || stored === 'hi' ? stored : null;
  } catch {
    return null;
  }
}

export function writeStoredPatientLanguage(language: SupportedLanguage): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(PATIENT_LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
