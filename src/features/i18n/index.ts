/**
 * @fileoverview Patient Localization Barrel (PRD Section 7.1).
 * @owner Person 4 (feature/patient-experience)
 */

import type { SupportedLanguage } from '../../shared/contracts';
import { patientEn } from './en';
import { patientHi } from './hi';
import type { PatientTranslationCatalog, PatientTranslations } from './types';

export const PATIENT_TRANSLATIONS: PatientTranslationCatalog = {
  en: patientEn,
  hi: patientHi,
};

export function getPatientTranslations(language: SupportedLanguage): PatientTranslations {
  return PATIENT_TRANSLATIONS[language];
}

export {
  PATIENT_LANGUAGE_STORAGE_KEY,
  readStoredPatientLanguage,
  writeStoredPatientLanguage,
} from './languageStorage';
export {
  VOICE_MUTE_STORAGE_KEY,
  DEFAULT_VOICE_MIN_INTERVAL_MS,
  readStoredVoiceMuted,
  writeStoredVoiceMuted,
  findVoiceForLanguage,
  PatientVoiceCoach,
  type VoiceAvailabilityState,
  type SpeakOptions,
} from './voiceCoach';
export type {
  ExerciseCopyEntry,
  PatientTranslations,
  PatientTranslationCatalog,
} from './types';
