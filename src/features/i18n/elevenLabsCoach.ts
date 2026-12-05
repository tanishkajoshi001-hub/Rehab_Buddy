import type { SupportedLanguage } from '../../shared/contracts';
import { PatientVoiceCoach } from './voiceCoach';

let activeAudio: HTMLAudioElement | null = null;
let isAudioPlaying = false;
const fallbackCoach = new PatientVoiceCoach();

export function isCoachAudioPlaying(): boolean {
  return isAudioPlaying;
}

export function stopCoachAudio(): void {
  isAudioPlaying = false;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = '';
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  fallbackCoach.cancel();
}

export async function playCoachAudio(
  audioBase64: string | null,
  fallbackText: string,
  language: SupportedLanguage,
  contentType?: string
): Promise<void> {
  stopCoachAudio();
  if (audioBase64 && typeof Audio !== 'undefined') {
    try {
      const mime =
        contentType || (audioBase64.startsWith('UklGR') ? 'audio/wav' : 'audio/mpeg');
      const audio = new Audio(`data:${mime};base64,${audioBase64}`);
      activeAudio = audio;
      isAudioPlaying = true;
      audio.onended = () => {
        isAudioPlaying = false;
      };
      audio.onerror = () => {
        isAudioPlaying = false;
        fallbackCoach.setLanguage(language);
        fallbackCoach.speak(fallbackText, { forceReplay: true });
      };
      await audio.play();
      return;
    } catch {
      isAudioPlaying = false;
      // Fall through to browser speechSynthesis
    }
  }
  fallbackCoach.setLanguage(language);
  fallbackCoach.speak(fallbackText, { forceReplay: true });
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function listenForSpokenReply(
  language: SupportedLanguage,
  timeoutMs = 7000
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('SpeechRecognition unavailable outside browser.'));
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((ev: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((ev: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const RecognitionCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      reject(new Error('Speech recognition is not supported in this browser.'));
      return;
    }

    const recognition = new RecognitionCtor();
    recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          recognition.stop();
        } catch {
          // ignore
        }
        reject(new Error('Listening timed out. Please try again or type your response.'));
      }
    }, timeoutMs);

    recognition.onresult = (event) => {
      if (settled) return;
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (transcript) {
        settled = true;
        window.clearTimeout(timer);
        resolve(transcript);
      }
    };

    recognition.onerror = (event) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error(`Speech recognition error: ${event.error}`));
    };

    recognition.onend = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        reject(new Error('No speech detected.'));
      }
    };

    recognition.start();
  });
}

export async function recordMicrophoneClip(durationMs = 4500): Promise<Blob> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === 'undefined'
  ) {
    throw new Error('Microphone recording is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  const chunks: BlobPart[] = [];

  return new Promise<Blob>((resolve, reject) => {
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream);
    } catch (err) {
      stream.getTracks().forEach((t) => t.stop());
      reject(err instanceof Error ? err : new Error('Unable to start audio recorder.'));
      return;
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
    };

    recorder.onerror = () => {
      stream.getTracks().forEach((t) => t.stop());
      reject(new Error('Microphone recording failed.'));
    };

    recorder.start();
    window.setTimeout(() => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }, durationMs);
  });
}

export function startContinuousVoiceListener(
  language: SupportedLanguage,
  onTranscript: (transcript: string) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const win = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>; resultIndex?: number }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>; resultIndex?: number }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
  };

  const RecognitionCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
  if (!RecognitionCtor) return () => {};

  let stopped = false;
  const recognition = new RecognitionCtor();
  recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
  recognition.continuous = true;
  recognition.interimResults = false;

  recognition.onresult = (event) => {
    if (stopped || isCoachAudioPlaying()) return;
    const startIdx = event.resultIndex ?? 0;
    for (let i = startIdx; i < event.results.length; i += 1) {
      const res = event.results[i];
      if (res.isFinal !== false) {
        const text = res[0]?.transcript?.trim() ?? '';
        if (text.length >= 2) {
          onTranscript(text);
        }
      }
    }
  };

  recognition.onerror = () => {
    // Auto-restart handled in onend
  };

  recognition.onend = () => {
    if (!stopped) {
      window.setTimeout(() => {
        if (!stopped) {
          try {
            recognition.start();
          } catch {
            // ignore restart errors
          }
        }
      }, 300);
    }
  };

  try {
    recognition.start();
  } catch {
    // ignore initial start errors
  }

  return () => {
    stopped = true;
    try {
      recognition.stop();
    } catch {
      // ignore
    }
  };
}

/**
 * Play a short uplifting celebratory chime arpeggio using Web Audio API
 * when the patient completes their target reps/hold.
 */
export function playCelebrationMusic(): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctx = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctx) return;

  try {
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0.0, dur: 0.22 },   // C5
      { freq: 659.25, start: 0.14, dur: 0.22 },  // E5
      { freq: 783.99, start: 0.28, dur: 0.24 },  // G5
      { freq: 1046.5, start: 0.44, dur: 0.65 },  // C6
      { freq: 523.25, start: 0.44, dur: 0.65 },  // C5 chord
      { freq: 783.99, start: 0.44, dur: 0.65 },  // G5 chord
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.16, now + n.start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.04);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Ignore audio context errors in restricted environments
  }
}
