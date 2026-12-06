import type {
  AuthRole,
  AuthSession,
  CreatePatientInput,
  DoctorPatientSummaryDTO,
  DoctorPlanSaveResult,
  DoctorPlanUpdateDTO,
  ExerciseDefinition,
  PatientId,
  PatientPlan,
  PatientSessionRecord,
  TrackingSessionResult,
  TrackingSnapshot,
} from '../contracts';

const ACCESS_TOKEN_STORAGE_KEY = 'rehabbuddy_access_token';
let memoryAccessToken: string | null = null;
let lastTrackingSessionId: string | null = null;

function readViteEnv(key: string): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[key]?.trim() ?? '';
}

const PRODUCTION_API_BASE_URL = 'https://rehab-buddy-backend.onrender.com/api/v1';

export function getApiBaseUrl(): string {
  const configured = readViteEnv('VITE_API_BASE_URL');
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    window.location?.hostname &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return PRODUCTION_API_BASE_URL;
  }
  return 'http://localhost:8000/api/v1';
}

export function isBackendConfigured(): boolean {
  return readViteEnv('VITE_API_BASE_URL').length > 0;
}

export function getStoredAccessToken(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) ?? memoryAccessToken;
    }
  } catch {
    // ignore storage errors
  }
  return memoryAccessToken;
}

export function setStoredAccessToken(token: string | null): void {
  memoryAccessToken = token;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (token) {
        window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
      } else {
        window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export class BackendApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'BackendApiError';
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const token = getStoredAccessToken();
  const headers = new Headers(init?.headers ?? {});
  if (!headers.has('Content-Type') && init?.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
    });
  } catch (err) {
    const detail =
      err instanceof Error && err.message && err.message !== 'Failed to fetch'
        ? err.message
        : `Cannot connect to FastAPI backend at ${baseUrl}. Start the backend server on port 8000.`;
    throw new BackendApiError(detail, 0);
  }

  if (!response.ok) {
    let detail = `Backend request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody?.detail) detail = errBody.detail;
    } catch {
      // ignore json parse failure
    }
    throw new BackendApiError(detail, response.status);
  }

  return (await response.json()) as T;
}

export interface TrackingFrameLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
  presence?: number;
}

export interface TrackingFrameApiResponse {
  snapshot: TrackingSnapshot;
  landmarks: TrackingFrameLandmark[] | null;
  inferenceMs?: number | null;
}

export const backendClient = {
  async health(): Promise<{ status: string; firebaseConfigured: boolean }> {
    return apiFetch('/health');
  },

  async verifyFirebaseToken(
    idToken: string,
    role?: AuthRole,
    displayName?: string
  ): Promise<{ session: AuthSession; tokenType: string }> {
    const res = await apiFetch<{ session: AuthSession; tokenType: string }>(
      '/auth/firebase/verify',
      {
        method: 'POST',
        body: JSON.stringify({ idToken, role, displayName }),
      }
    );
    setStoredAccessToken(idToken);
    return res;
  },

  async demoLogin(
    role: AuthRole,
    displayName?: string,
    email?: string
  ): Promise<{ session: AuthSession; accessToken: string }> {
    const res = await apiFetch<{ session: AuthSession; accessToken: string }>('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role, displayName, email }),
    });
    setStoredAccessToken(res.accessToken);
    return res;
  },

  async loginWithPatientCode(
    accessCode: string
  ): Promise<{ session: AuthSession; accessToken: string }> {
    const res = await apiFetch<{ session: AuthSession; accessToken: string }>(
      '/auth/patient-code',
      {
        method: 'POST',
        body: JSON.stringify({ accessCode: accessCode.trim() }),
      }
    );
    setStoredAccessToken(res.accessToken);
    return res;
  },

  async getMe(): Promise<AuthSession> {
    return apiFetch('/auth/me');
  },

  async listExercises(): Promise<ExerciseDefinition[]> {
    return apiFetch('/exercises');
  },

  async listExerciseLibrary(): Promise<
    Array<{
      exerciseId: string;
      bodyPart: string;
      name: string;
      mode: 'rep' | 'hold';
      repGoal: number | null;
      holdSeconds: number | null;
      videoUrl: string | null;
    }>
  > {
    return apiFetch('/exercises/library');
  },

  async getPatientPlan(patientId?: PatientId): Promise<PatientPlan | null> {
    const qs = patientId ? `?patientId=${encodeURIComponent(patientId)}` : '';
    return apiFetch(`/patient/plan${qs}`);
  },

  async listPatientSessions(patientId?: PatientId): Promise<PatientSessionRecord[]> {
    const qs = patientId ? `?patientId=${encodeURIComponent(patientId)}` : '';
    return apiFetch(`/patient/sessions${qs}`);
  },

  async savePatientSession(record: PatientSessionRecord): Promise<PatientSessionRecord> {
    return apiFetch('/patient/sessions', {
      method: 'POST',
      body: JSON.stringify(record),
    });
  },

  async listDoctorPatients(): Promise<DoctorPatientSummaryDTO[]> {
    return apiFetch('/doctor/patients');
  },

  async addDoctorPatient(input: CreatePatientInput): Promise<DoctorPatientSummaryDTO> {
    return apiFetch('/doctor/patients', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async deleteDoctorPatient(patientId: PatientId): Promise<{ deleted: boolean; patientId: string }> {
    return apiFetch(`/doctor/patients/${encodeURIComponent(patientId)}`, {
      method: 'DELETE',
    });
  },

  async getDoctorPatientSessions(patientId: PatientId): Promise<PatientSessionRecord[]> {
    return apiFetch(`/doctor/patients/${encodeURIComponent(patientId)}/sessions`);
  },

  async getDoctorPatientPlan(patientId: PatientId): Promise<PatientPlan | null> {
    return apiFetch(`/doctor/patients/${encodeURIComponent(patientId)}/plan`);
  },

  async saveDoctorPatientPlan(update: DoctorPlanUpdateDTO): Promise<DoctorPlanSaveResult> {
    return apiFetch(`/doctor/patients/${encodeURIComponent(update.patientId)}/plan`, {
      method: 'PUT',
      body: JSON.stringify(update),
    });
  },

  async getDoctorPatientMessage(
    patientId: PatientId
  ): Promise<{ patientId: string; message: string | null; updatedAt?: string | null }> {
    return apiFetch(`/doctor/patients/${encodeURIComponent(patientId)}/message`);
  },

  async sendDoctorPatientMessage(
    patientId: PatientId,
    message: string
  ): Promise<{ patientId: string; message: string | null; updatedAt?: string | null }> {
    return apiFetch(`/doctor/patients/${encodeURIComponent(patientId)}/message`, {
      method: 'PUT',
      body: JSON.stringify({ message }),
    });
  },

  async getPatientDoctorMessage(
    patientId?: PatientId
  ): Promise<{ patientId: string; message: string | null; updatedAt?: string | null }> {
    const qs = patientId ? `?patientId=${encodeURIComponent(patientId)}` : '';
    return apiFetch(`/patient/message${qs}`);
  },

  async startTrackingSession(
    exercise: ExerciseDefinition
  ): Promise<{ sessionId: string; exercise: ExerciseDefinition; snapshot: TrackingSnapshot }> {
    const res = await apiFetch<{
      sessionId: string;
      exercise: ExerciseDefinition;
      snapshot: TrackingSnapshot;
    }>('/tracking/sessions', {
      method: 'POST',
      body: JSON.stringify({ exerciseId: exercise.id, exercise }),
    });
    lastTrackingSessionId = res.sessionId;
    return res;
  },

  getLastTrackingSessionId(): string | null {
    return lastTrackingSessionId;
  },

  async processTrackingFrame(
    sessionId: string,
    payload: {
      imageBase64?: string;
      landmarks?: TrackingFrameLandmark[];
      width?: number;
      height?: number;
      timestampMs?: number;
    }
  ): Promise<TrackingFrameApiResponse> {
    return apiFetch(`/tracking/sessions/${encodeURIComponent(sessionId)}/frame`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async pauseTrackingSession(sessionId: string): Promise<TrackingSnapshot> {
    return apiFetch(`/tracking/sessions/${encodeURIComponent(sessionId)}/pause`, {
      method: 'POST',
    });
  },

  async resumeTrackingSession(sessionId: string): Promise<TrackingSnapshot> {
    return apiFetch(`/tracking/sessions/${encodeURIComponent(sessionId)}/resume`, {
      method: 'POST',
    });
  },

  async stopTrackingSession(
    sessionId: string,
    stopReason = 'user_stopped'
  ): Promise<TrackingSessionResult> {
    return apiFetch(
      `/tracking/sessions/${encodeURIComponent(sessionId)}/stop?stop_reason=${encodeURIComponent(stopReason)}`,
      { method: 'POST' }
    );
  },

  getTrackingWebSocketUrl(sessionId: string): string {
    const base = getApiBaseUrl();
    const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsBase}/tracking/ws/${encodeURIComponent(sessionId)}`;
  },

  async getCoachIntro(payload: {
    exerciseId: string;
    language: 'en' | 'hi';
    patientName?: string;
    withAudio?: boolean;
  }): Promise<{
    text: string;
    audioBase64: string | null;
    contentType: string;
    provider: 'gnani' | 'browser_fallback';
  }> {
    return apiFetch('/coach/intro', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getCoachFeedback(payload: {
    exerciseId: string;
    language: 'en' | 'hi';
    formStatus: string;
    phase: string;
    feedbackCode?: string | null;
    angleDeg?: number | null;
    repCount: number;
    repGoal?: number | null;
    withAudio?: boolean;
  }): Promise<{
    text: string;
    audioBase64: string | null;
    contentType: string;
    provider: 'gnani' | 'browser_fallback';
  }> {
    return apiFetch('/coach/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async submitCoachPainCheck(payload: {
    transcript: string;
    exerciseId: string;
    painStopThreshold: number;
    painBefore?: number | null;
    language: 'en' | 'hi';
    withAudio?: boolean;
  }): Promise<{
    transcript?: string | null;
    replyText: string;
    painRating: number | null;
    shouldStop: boolean;
    reason: string | null;
    audioBase64: string | null;
    contentType: string;
    provider: 'gnani' | 'browser_fallback';
  }> {
    return apiFetch('/coach/pain-check', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async submitCoachPainAudio(payload: {
    audioBlob: Blob;
    exerciseId: string;
    painStopThreshold: number;
    language: 'en' | 'hi';
    withAudio?: boolean;
  }): Promise<{
    transcript?: string | null;
    replyText: string;
    painRating: number | null;
    shouldStop: boolean;
    reason: string | null;
    audioBase64: string | null;
    contentType: string;
    provider: 'gnani' | 'browser_fallback';
  }> {
    const baseUrl = getApiBaseUrl();
    const token = getStoredAccessToken();
    const formData = new FormData();
    formData.append('audio', payload.audioBlob, 'speech.webm');
    formData.append('exerciseId', payload.exerciseId);
    formData.append('painStopThreshold', String(payload.painStopThreshold));
    formData.append('language', payload.language);
    formData.append('withAudio', String(payload.withAudio ?? true));

    const headers = new Headers();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetch(`${baseUrl}/coach/pain-audio`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) {
      throw new BackendApiError(`Pain audio request failed (${res.status})`, res.status);
    }
    return (await res.json()) as {
      transcript?: string | null;
      replyText: string;
      painRating: number | null;
      shouldStop: boolean;
      reason: string | null;
      audioBase64: string | null;
      contentType: string;
      provider: 'gnani' | 'browser_fallback';
    };
  },

  async submitCoachVoiceTurn(payload: {
    transcript: string;
    sessionId?: string | null;
    exerciseId: string;
    currentAngleDeg?: number | null;
    painStopThreshold: number;
    language: 'en' | 'hi';
    withAudio?: boolean;
  }): Promise<{
    transcript: string;
    intent: 'adapt_range' | 'pain_stop' | 'pain_ok' | 'ask_pain_rating' | 'general';
    replyText: string;
    painRating?: number | null;
    adjustedTargetDeg: number | null;
    adjustedTargetRange: number[] | null;
    shouldStop: boolean;
    audioBase64: string | null;
    contentType: string;
    provider: 'gnani' | 'browser_fallback';
  }> {
    return apiFetch('/coach/voice-turn', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async submitCoachVoiceAudio(payload: {
    audioBlob: Blob;
    sessionId?: string | null;
    exerciseId: string;
    currentAngleDeg?: number | null;
    painStopThreshold: number;
    language: 'en' | 'hi';
    withAudio?: boolean;
  }): Promise<{
    transcript: string;
    intent: 'adapt_range' | 'pain_stop' | 'pain_ok' | 'ask_pain_rating' | 'general';
    replyText: string;
    painRating?: number | null;
    adjustedTargetDeg: number | null;
    adjustedTargetRange: number[] | null;
    shouldStop: boolean;
    audioBase64: string | null;
    contentType: string;
    provider: 'gnani' | 'browser_fallback';
  }> {
    const baseUrl = getApiBaseUrl();
    const token = getStoredAccessToken();
    const formData = new FormData();
    formData.append('audio', payload.audioBlob, 'speech.wav');
    if (payload.sessionId) {
      formData.append('sessionId', payload.sessionId);
    }
    formData.append('exerciseId', payload.exerciseId);
    if (payload.currentAngleDeg !== null && payload.currentAngleDeg !== undefined) {
      formData.append('currentAngleDeg', String(payload.currentAngleDeg));
    }
    formData.append('painStopThreshold', String(payload.painStopThreshold));
    formData.append('language', payload.language);
    formData.append('withAudio', String(payload.withAudio ?? true));

    const headers = new Headers();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetch(`${baseUrl}/coach/voice-audio`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) {
      throw new BackendApiError(`Voice audio request failed (${res.status})`, res.status);
    }
    return (await res.json()) as {
      transcript: string;
      intent: 'adapt_range' | 'pain_stop' | 'pain_ok' | 'ask_pain_rating' | 'general';
      replyText: string;
      painRating?: number | null;
      adjustedTargetDeg: number | null;
      adjustedTargetRange: number[] | null;
      shouldStop: boolean;
      audioBase64: string | null;
      contentType: string;
      provider: 'gnani' | 'browser_fallback';
    };
  },
};
