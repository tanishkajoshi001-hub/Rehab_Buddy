import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Lock,
  Mail,
  ShieldCheck,
  Stethoscope,
  User,
  UserCheck,
} from 'lucide-react';
import { APP_ROUTES, type AuthRole } from '../../shared/contracts';
import {
  isFirebaseClientConfigured,
  signInDemoWithBackend,
  signInPatientWithCode,
  signInWithBackend,
  signUpWithBackend,
} from '../../shared/adapters';
import { Alert } from '../../shared/ui';
import { useAppShell } from '../providers/useAppShell';

export const AuthPage: React.FC = () => {
  const { language, navigate, setAuthSession } = useAppShell();
  const isHi = language === 'hi';

  const [role, setRole] = useState<AuthRole>('patient');
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigateForRole = (selectedRole: AuthRole) => {
    navigate(selectedRole === 'doctor' ? APP_ROUTES.DOCTOR : APP_ROUTES.PATIENT);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const session =
        mode === 'signup'
          ? await signUpWithBackend({
              displayName,
              email,
              password,
              role,
            })
          : await signInWithBackend({
              email,
              password,
              role,
            });
      setAuthSession(session);
      navigateForRole(session.role);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = accessCode.trim();
    if (!/^\d{4}$/.test(trimmed)) {
      setErrorMsg(
        isHi ? 'कृपया डॉक्टर द्वारा दिया गया 4 अंकों का कोड दर्ज करें।' : 'Please enter the 4-digit code given by your doctor.'
      );
      return;
    }
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const session = await signInPatientWithCode(trimmed);
      setAuthSession(session);
      navigateForRole('patient');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid 4-digit code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoContinue = async (selectedRole: AuthRole) => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const session = await signInDemoWithBackend(selectedRole);
      setAuthSession(session);
      navigateForRole(selectedRole);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Demo authentication failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center py-8 px-2">
      <div className="w-full max-w-2xl bg-[#111215] border border-white/15 rounded-xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(APP_ROUTES.HOME)}
            className="text-xs font-semibold text-zinc-400 hover:text-white transition-colors"
          >
            ← {isHi ? 'होम पेज पर वापस जाएं' : 'Back to Home'}
          </button>
        </div>

        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD31D]/15 border border-[#FFD31D]/40 text-[#FFD31D] text-xs font-semibold uppercase tracking-widest">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>
              {isFirebaseClientConfigured()
                ? 'Firebase + FastAPI Auth'
                : isHi
                  ? 'सुरक्षित भूमिका-आधारित प्रमाणीकरण'
                  : 'Role-Based Access'}
            </span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white">
            {isHi ? 'अपनी भूमिका चुनें और साइन इन करें' : 'Choose Your Role & Sign In'}
          </h2>
          <p className="text-sm text-zinc-400">
            {isHi
              ? 'आगे बढ़ने के लिए मरीज़ (Patient) या डॉक्टर (Doctor) चुनें।'
              : 'Select whether you are continuing as a Patient (MediaPipe Rehab) or a Doctor (Patient Reports & Plans).'}
          </p>
        </div>

        {/* Role Selector */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {isHi ? '1. भूमिका चुनें' : '1. Select Your Role'}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Select Role">
            <button
              type="button"
              role="radio"
              aria-checked={role === 'patient'}
              onClick={() => {
                setRole('patient');
                setErrorMsg(null);
              }}
              className={`p-4 rounded-lg border text-left transition-all flex items-start gap-3 ${
                role === 'patient'
                  ? 'bg-[#FFD31D]/15 border-[#FFD31D] text-white shadow-lg shadow-[#FFD31D]/10'
                  : 'bg-[#090909] border-white/15 text-zinc-300 hover:border-white/35'
              }`}
              data-testid="auth-role-patient"
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  role === 'patient' ? 'bg-[#FFD31D] text-[#090909]' : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                <Activity className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="font-display text-lg font-bold uppercase tracking-wide">
                  {isHi ? 'मरीज़ (Patient)' : 'Patient'}
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {isHi
                    ? 'लाइव MediaPipe पोज़ ट्रैकिंग और अभ्यास सत्र'
                    : 'Live MediaPipe pose pipeline & guided rehab'}
                </p>
              </div>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={role === 'doctor'}
              onClick={() => {
                setRole('doctor');
                setErrorMsg(null);
              }}
              className={`p-4 rounded-lg border text-left transition-all flex items-start gap-3 ${
                role === 'doctor'
                  ? 'bg-[#FFD31D]/15 border-[#FFD31D] text-white shadow-lg shadow-[#FFD31D]/10'
                  : 'bg-[#090909] border-white/15 text-zinc-300 hover:border-white/35'
              }`}
              data-testid="auth-role-doctor"
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  role === 'doctor' ? 'bg-[#FFD31D] text-[#090909]' : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                <Stethoscope className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="font-display text-lg font-bold uppercase tracking-wide">
                  {isHi ? 'डॉक्टर (Doctor)' : 'Doctor'}
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {isHi
                    ? 'नया मरीज़ जोड़ें और मरीज़ की रिपोर्ट देखें'
                    : 'Add new patients & view patient reports'}
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Sign In / Sign Up Tabs */}
        <div className="flex rounded-lg bg-[#090909] border border-white/10 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
            }}
            className={`flex-1 py-2 text-xs font-semibold uppercase tracking-wider rounded-md transition-colors ${
              mode === 'signup'
                ? 'bg-[#FFD31D] text-[#090909]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {isHi ? 'नया खाता बनाएं (Sign Up)' : 'Create Account'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setErrorMsg(null);
            }}
            className={`flex-1 py-2 text-xs font-semibold uppercase tracking-wider rounded-md transition-colors ${
              mode === 'signin'
                ? 'bg-[#FFD31D] text-[#090909]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {isHi ? 'साइन इन करें (Sign In)' : 'Sign In'}
          </button>
        </div>

        {errorMsg && <Alert tone="danger" title="Authentication Error" description={errorMsg} />}

        {role === 'patient' && (
          <form
            onSubmit={handleCodeSubmit}
            className="p-4 rounded-lg bg-[#FFD31D]/10 border border-[#FFD31D]/40 space-y-3"
            data-testid="patient-code-form"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FFD31D]">
                {isHi ? 'डॉक्टर का 4 अंकों का कोड दर्ज करें' : 'Enter 4-Digit Doctor Code'}
              </span>
              <span className="text-[11px] text-zinc-400">
                {isHi ? 'सीधे अपना प्लान देखें' : 'Instant access to your plan'}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="1234"
                aria-label="4-Digit Doctor Code"
                data-testid="patient-code-input"
                className="w-36 px-3.5 py-2.5 rounded-md bg-[#090909] border border-white/25 text-white font-mono text-center text-lg tracking-[0.35em] placeholder:text-zinc-600 focus:outline-none focus:border-[#FFD31D]"
              />
              <button
                type="submit"
                disabled={isSubmitting || accessCode.length !== 4}
                data-testid="patient-code-submit"
                className="flex-1 min-h-[44px] px-4 py-2 rounded-md bg-[#FFD31D] hover:bg-[#f5c400] disabled:opacity-50 text-[#090909] font-display font-bold uppercase tracking-wider text-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>{isHi ? 'मेरा प्लान खोलें' : 'Open My Plan'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs uppercase tracking-wider text-zinc-300 mb-1">
                {isHi ? 'पूरा नाम' : 'Full Name'}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-500 absolute left-3 top-3" aria-hidden="true" />
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={role === 'doctor' ? 'Dr. Meera Nair' : 'Aarav Sharma'}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-md bg-[#090909] border border-white/20 text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#FFD31D]"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs uppercase tracking-wider text-zinc-300 mb-1">
              {isHi ? 'ईमेल पता' : 'Email Address'}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3 top-3" aria-hidden="true" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-md bg-[#090909] border border-white/20 text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#FFD31D]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs uppercase tracking-wider text-zinc-300 mb-1">
              {isHi ? 'पासवर्ड' : 'Password'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-3" aria-hidden="true" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-md bg-[#090909] border border-white/20 text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#FFD31D]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[48px] bg-[#FFD31D] hover:bg-[#f5c400] disabled:opacity-60 text-[#090909] font-display font-bold uppercase tracking-wider text-base rounded-md inline-flex items-center justify-center gap-2 transition-colors"
            data-testid="auth-submit-btn"
          >
            <span>
              {mode === 'signup'
                ? isHi
                  ? `${role === 'doctor' ? 'डॉक्टर' : 'मरीज़'} के रूप में शुरू करें`
                  : `Continue as ${role === 'doctor' ? 'Doctor' : 'Patient'}`
                : isHi
                  ? `${role === 'doctor' ? 'डॉक्टर' : 'मरीज़'} साइन इन`
                  : `Sign In as ${role === 'doctor' ? 'Doctor' : 'Patient'}`}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>

        {/* Instant Demo Access */}
        <div className="pt-4 border-t border-white/10 space-y-2">
          <p className="text-xs text-center uppercase tracking-wider text-zinc-400">
            {isHi ? 'या तुरंत डेमो मोड में प्रवेश करें' : 'Or Instant Demo Access (No Signup Needed)'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleDemoContinue('patient')}
              className="min-h-[44px] px-4 py-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-2 transition-colors"
              data-testid="auth-demo-patient"
            >
              <UserCheck className="w-4 h-4 text-[#FFD31D]" aria-hidden="true" />
              <span>{isHi ? 'डेमो मरीज़ खोलें' : 'Continue as Demo Patient'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleDemoContinue('doctor')}
              className="min-h-[44px] px-4 py-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-2 transition-colors"
              data-testid="auth-demo-doctor"
            >
              <Stethoscope className="w-4 h-4 text-brand-400" aria-hidden="true" />
              <span>{isHi ? 'डेमो डॉक्टर खोलें' : 'Continue as Demo Doctor'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
