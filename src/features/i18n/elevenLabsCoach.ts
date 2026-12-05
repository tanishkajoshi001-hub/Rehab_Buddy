import type { SupportedLanguage } from '../../shared/contracts';

let activeAudio: HTMLAudioElement | null = null;
let isAudioPlaying = false;
let audioWatchdogTimer: number | null = null;
let playGeneration = 0;

export function unlockCoachAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctx = win.AudioContext ?? win.webkitAudioContext;
    if (Ctx) {
      const ctx = new Ctx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 250);
    }
  } catch {
    // ignore
  }
}

export function isCoachAudioPlaying(): boolean {
  return isAudioPlaying;
}

export function stopCoachAudio(): void {
  playGeneration += 1;
  isAudioPlaying = false;
  if (audioWatchdogTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(audioWatchdogTimer);
    audioWatchdogTimer = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = '';
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export async function playCoachAudio(
  audioBase64: string | null,
  _fallbackText: string,
  _language: SupportedLanguage,
  contentType?: string
): Promise<void> {
  stopCoachAudio();
  const gen = playGeneration;
  if (audioBase64 && typeof Audio !== 'undefined') {
    try {
      const mime =
        contentType || (audioBase64.startsWith('UklGR') ? 'audio/wav' : 'audio/mpeg');
      const audio = new Audio(`data:${mime};base64,${audioBase64}`);
      activeAudio = audio;
      isAudioPlaying = true;
      if (typeof window !== 'undefined') {
        audioWatchdogTimer = window.setTimeout(() => {
          if (gen === playGeneration) {
            isAudioPlaying = false;
          }
        }, 12000);
      }
      audio.onended = () => {
        if (gen !== playGeneration) return;
        isAudioPlaying = false;
        if (audioWatchdogTimer !== null && typeof window !== 'undefined') {
          window.clearTimeout(audioWatchdogTimer);
          audioWatchdogTimer = null;
        }
      };
      audio.onerror = () => {
        if (gen !== playGeneration) return;
        isAudioPlaying = false;
        if (audioWatchdogTimer !== null && typeof window !== 'undefined') {
          window.clearTimeout(audioWatchdogTimer);
          audioWatchdogTimer = null;
        }
      };
      await audio.play();
    } catch {
      if (gen === playGeneration) {
        isAudioPlaying = false;
      }
    }
  }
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

function encodeWav16kMono(chunks: Float32Array[], inputSampleRate: number): Blob {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outLen = Math.max(1, Math.floor(merged.length / ratio));
  const buffer = new ArrayBuffer(44 + outLen * 2);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + outLen * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, outLen * 2, true);

  let writePos = 44;
  for (let i = 0; i < outLen; i += 1) {
    const srcIdx = Math.min(merged.length - 1, Math.floor(i * ratio));
    const sample = Math.max(-1, Math.min(1, merged[srcIdx]));
    view.setInt16(writePos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    writePos += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Continuous hands-free microphone listener using Web Audio VAD + 16kHz WAV
 * so spoken turns are transcribed directly by Gnani STT (two-way conversation).
 */
export function startContinuousGnaniVoiceListener(
  onAudioClip: (wavBlob: Blob) => void,
  onError?: (reason: string) => void
): () => void {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia
  ) {
    return () => {};
  }

  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctx = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctx) return () => {};

  let stopped = false;
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let processorNode: ScriptProcessorNode | null = null;
  let muteGain: GainNode | null = null;

  let isSpeaking = false;
  let activeChunks: Float32Array[] = [];
  let preRoll: Float32Array[] = [];
  let speechFrames = 0;
  let silenceStartMs = 0;
  let speechStartMs = 0;
  let lastCoachPlayingAtMs = 0;

  void navigator.mediaDevices
    .getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
    .then((micStream) => {
      if (stopped) {
        micStream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = micStream;
      audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {});
      }
      sourceNode = audioCtx.createMediaStreamSource(micStream);
      processorNode = audioCtx.createScriptProcessor(4096, 1, 1);
      muteGain = audioCtx.createGain();
      muteGain.gain.value = 0;

      const sampleRate = audioCtx.sampleRate || 48000;

      processorNode.onaudioprocess = (ev) => {
        if (stopped) return;
        const now = performance.now();
        if (isCoachAudioPlaying()) {
          lastCoachPlayingAtMs = now;
          isSpeaking = false;
          activeChunks = [];
          preRoll = [];
          speechFrames = 0;
          return;
        }
        if (now - lastCoachPlayingAtMs < 350) {
          return;
        }

        const input = ev.inputBuffer.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < input.length; i += 1) {
          sumSq += input[i] * input[i];
        }
        const rms = Math.sqrt(sumSq / input.length);
        const copy = new Float32Array(input);

        if (!isSpeaking) {
          preRoll.push(copy);
          if (preRoll.length > 2) preRoll.shift();
          if (rms > 0.016) {
            speechFrames += 1;
            if (speechFrames >= 2) {
              isSpeaking = true;
              speechStartMs = now;
              silenceStartMs = 0;
              activeChunks = [...preRoll];
              preRoll = [];
            }
          } else {
            speechFrames = 0;
          }
        } else {
          activeChunks.push(copy);
          if (rms <= 0.013) {
            if (silenceStartMs === 0) silenceStartMs = now;
          } else {
            silenceStartMs = 0;
          }

          const spokeLongEnough = now - speechStartMs >= 450;
          const silenceFinished = silenceStartMs > 0 && now - silenceStartMs >= 800;
          const maxReached = now - speechStartMs >= 5500;

          if ((spokeLongEnough && silenceFinished) || maxReached) {
            const chunksToEncode = activeChunks;
            isSpeaking = false;
            activeChunks = [];
            speechFrames = 0;
            silenceStartMs = 0;
            if (chunksToEncode.length > 0) {
              const wav = encodeWav16kMono(chunksToEncode, sampleRate);
              onAudioClip(wav);
            }
          }
        }
      };

      sourceNode.connect(processorNode);
      processorNode.connect(muteGain);
      muteGain.connect(audioCtx.destination);
    })
    .catch((err: unknown) => {
      if (!stopped && onError) {
        const msg = err instanceof Error ? err.message : 'Microphone permission denied';
        onError(msg);
      }
    });

  return () => {
    stopped = true;
    try {
      processorNode?.disconnect();
      sourceNode?.disconnect();
      muteGain?.disconnect();
    } catch {
      // ignore
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
  };
}
