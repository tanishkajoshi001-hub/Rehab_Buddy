/**
 * @fileoverview Browser SpeechSynthesis Voice Guidance Controller (PRD Section 7.2).
 * Implements VOICE-01 through VOICE-07:
 * - Uses browser window.speechSynthesis (no paid external voice API).
 * - Probes available voices via getVoices() + voiceschanged and matches en / hi locale.
 * - Debounces repeated feedbackCode and enforces a configurable minimum interval.
 * - Cancels stale queued speech on status changes, pause, stop, mute, or dispose.
 * - Persists mute preference locally and degrades honestly when a locale voice is absent.
 */

import type { SupportedLanguage } from '../../shared/contracts';

export const VOICE_MUTE_STORAGE_KEY = 'rehabbuddy.patient.voiceMuted';
export const DEFAULT_VOICE_MIN_INTERVAL_MS = 2500;

export interface VoiceAvailabilityState {
  supported: boolean;
  englishVoiceAvailable: boolean;
  hindiVoiceAvailable: boolean;
  selectedVoiceName: string | null;
  selectedVoiceLang: string | null;
}

export interface SpeakOptions {
  code?: string;
  forceReplay?: boolean;
  nowMs?: number;
}

export function readStoredVoiceMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    return window.localStorage.getItem(VOICE_MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeStoredVoiceMuted(muted: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(VOICE_MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function findVoiceForLanguage(
  voices: readonly SpeechSynthesisVoice[],
  language: SupportedLanguage
): SpeechSynthesisVoice | null {
  const prefix = language === 'hi' ? 'hi' : 'en';
  const exactLocale = language === 'hi' ? 'hi-in' : 'en-in';

  const exactMatch = voices.find((voice) => voice.lang.toLowerCase() === exactLocale);
  if (exactMatch) return exactMatch;

  const prefixMatch = voices.find((voice) =>
    voice.lang.toLowerCase().startsWith(`${prefix}-`) || voice.lang.toLowerCase() === prefix
  );
  return prefixMatch ?? null;
}

export class PatientVoiceCoach {
  private readonly minIntervalMs: number;
  private language: SupportedLanguage;
  private muted: boolean;
  private lastSpokenCode: string | null = null;
  private lastSpokenAtMs = -Infinity;
  private voices: SpeechSynthesisVoice[] = [];
  private listeners: Set<(availability: VoiceAvailabilityState) => void> = new Set();
  private handleVoicesChangedBound: (() => void) | null = null;

  constructor(options?: { language?: SupportedLanguage; minIntervalMs?: number }) {
    this.language = options?.language ?? 'en';
    this.minIntervalMs = options?.minIntervalMs ?? DEFAULT_VOICE_MIN_INTERVAL_MS;
    this.muted = readStoredVoiceMuted();
    this.attachVoiceListener();
  }

  private getSpeechSynthesis(): SpeechSynthesis | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return null;
    }
    return window.speechSynthesis ?? null;
  }

  private attachVoiceListener(): void {
    const synth = this.getSpeechSynthesis();
    if (!synth) return;

    this.refreshVoices();
    if (typeof synth.addEventListener === 'function') {
      this.handleVoicesChangedBound = () => {
        this.refreshVoices();
      };
      synth.addEventListener('voiceschanged', this.handleVoicesChangedBound);
    }
  }

  public refreshVoices(): VoiceAvailabilityState {
    const synth = this.getSpeechSynthesis();
    if (synth && typeof synth.getVoices === 'function') {
      this.voices = synth.getVoices();
    } else {
      this.voices = [];
    }
    const availability = this.getAvailability();
    this.listeners.forEach((listener) => listener(availability));
    return availability;
  }

  public getAvailability(): VoiceAvailabilityState {
    const synth = this.getSpeechSynthesis();
    const supported =
      synth !== null && typeof globalThis.SpeechSynthesisUtterance !== 'undefined';
    const enVoice = findVoiceForLanguage(this.voices, 'en');
    const hiVoice = findVoiceForLanguage(this.voices, 'hi');
    const activeVoice = this.language === 'hi' ? hiVoice : enVoice;

    return {
      supported,
      englishVoiceAvailable: enVoice !== null,
      hindiVoiceAvailable: hiVoice !== null,
      selectedVoiceName: activeVoice?.name ?? null,
      selectedVoiceLang: activeVoice?.lang ?? null,
    };
  }

  public subscribeAvailability(
    listener: (availability: VoiceAvailabilityState) => void
  ): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setLanguage(language: SupportedLanguage): void {
    if (this.language !== language) {
      this.language = language;
      this.cancel();
      this.lastSpokenCode = null;
      const availability = this.getAvailability();
      this.listeners.forEach((listener) => listener(availability));
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    writeStoredVoiceMuted(muted);
    if (muted) {
      this.cancel();
    }
  }

  /** Cancels any queued or active spoken guidance immediately (VOICE-04). */
  public cancel(): void {
    const synth = this.getSpeechSynthesis();
    if (synth && typeof synth.cancel === 'function') {
      synth.cancel();
    }
  }

  /**
   * Speaks concise guidance if unmuted, supported, and within cadence limits.
   * Returns true if an utterance was dispatched, false if skipped or unavailable.
   */
  public speak(text: string, options: SpeakOptions = {}): boolean {
    if (this.muted || !text.trim()) {
      return false;
    }

    const synth = this.getSpeechSynthesis();
    if (!synth || typeof globalThis.SpeechSynthesisUtterance === 'undefined') {
      return false;
    }

    const matchedVoice = findVoiceForLanguage(this.voices, this.language);
    // VOICE-06: Do not claim spoken locale succeeded when no matching voice is installed.
    if (!matchedVoice) {
      return false;
    }

    const nowMs = options.nowMs ?? Date.now();
    const code = options.code ?? text;
    if (!options.forceReplay) {
      if (code === this.lastSpokenCode && nowMs - this.lastSpokenAtMs < this.minIntervalMs) {
        return false;
      }
      if (nowMs - this.lastSpokenAtMs < this.minIntervalMs) {
        return false;
      }
    }

    this.cancel();
    const utterance = new globalThis.SpeechSynthesisUtterance(text);
    utterance.voice = matchedVoice;
    utterance.lang = matchedVoice.lang || (this.language === 'hi' ? 'hi-IN' : 'en-IN');
    utterance.rate = 0.95;

    synth.speak(utterance);
    this.lastSpokenCode = code;
    this.lastSpokenAtMs = nowMs;
    return true;
  }

  public dispose(): void {
    this.cancel();
    this.listeners.clear();
    const synth = this.getSpeechSynthesis();
    if (
      synth &&
      this.handleVoicesChangedBound &&
      typeof synth.removeEventListener === 'function'
    ) {
      synth.removeEventListener('voiceschanged', this.handleVoicesChangedBound);
    }
    this.handleVoicesChangedBound = null;
  }
}
