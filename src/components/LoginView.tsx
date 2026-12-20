import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Mail, Send, X } from 'lucide-react';
import { CAMPUS_BANNER_URL } from '../data/seedData';
import type { AuthUser, GradeLevel, StudentStream, UserRole } from '../types';

export type LoginRoleTab = 'admin' | 'teacher' | 'student' | 'parent';
type AuthMode = 'login' | 'register' | 'forgot';

interface LoginViewProps {
  needsSetup: boolean;
  schoolName: string;
  officeEmail: string;
  telegramHandle: string;
  initialUsername?: string;
  initialRole?: LoginRoleTab;
  signedOutNotice?: boolean;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

const ROLE_TABS: { id: LoginRoleTab; label: string }[] = [
  { id: 'admin', label: 'Admin' },
  { id: 'teacher', label: 'Teacher' },
  { id: 'student', label: 'Student' },
  { id: 'parent', label: 'Parent' },
];

const REGISTER_ROLES: { id: 'student' | 'parent' | 'teacher'; label: string }[] = [
  { id: 'student', label: 'Student' },
  { id: 'parent', label: 'Parent' },
  { id: 'teacher', label: 'Teacher' },
];

const GRADE_OPTIONS: GradeLevel[] = [9, 10, 11, 12];
const STREAM_OPTIONS: StudentStream[] = ['General', 'Natural Science', 'Social Science'];

const ROLE_SUBTITLES: Record<LoginRoleTab, string> = {
  admin: 'Sign in with your administrator email address and password.',
  teacher: 'Sign in with your email to manage classes, attendance, and gradebook.',
  student: 'Sign in with your email to view courses, grades, library, and fees.',
  parent: 'Sign in with your email to follow your child’s classes, grades, and fees.',
};

const MAX_PHOTO_BYTES = 400 * 1024;

function PasswordChecklist({ value }: { value: string }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
      <span className={value.length >= 8 ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
        {value.length >= 8 ? '✓' : '·'} 8+ characters
      </span>
      <span className={/[A-Z]/.test(value) ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
        {/[A-Z]/.test(value) ? '✓' : '·'} Uppercase
      </span>
      <span className={/[a-z]/.test(value) ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
        {/[a-z]/.test(value) ? '✓' : '·'} Lowercase
      </span>
      <span className={/[0-9]/.test(value) ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
        {/[0-9]/.test(value) ? '✓' : '·'} Number
      </span>
    </div>
  );
}

function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password)
  );
}

export function LoginView({
  needsSetup,
  schoolName,
  officeEmail,
  telegramHandle,
  initialUsername = '',
  initialRole = 'admin',
  signedOutNotice = false,
  onAuthenticated,
}: LoginViewProps) {
  const [bannerFailed, setBannerFailed] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [selectedRole, setSelectedRole] = useState<LoginRoleTab>(initialRole);
  const [registerRole, setRegisterRole] = useState<'student' | 'parent' | 'teacher'>('student');

  // Common fields (email is used as the login username)
  const [email, setEmail] = useState(initialUsername);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Extended student & Ethiopian address fields
  const [gradeLevel, setGradeLevel] = useState<string>('');
  const [stream, setStream] = useState<string>('');
  const [classSection, setClassSection] = useState('');
  const [country, setCountry] = useState('Ethiopia');
  const [region, setRegion] = useState('');
  const [zone, setZone] = useState('');
  const [woreda, setWoreda] = useState('');
  const [kebele, setKebele] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [photoName, setPhotoName] = useState<string>('');

  // Forgot password fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');

  // Status
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isRegisterMode = !needsSetup && mode === 'register';
  const isForgotMode = !needsSetup && mode === 'forgot';
  const isCreateMode = needsSetup || isRegisterMode;

  useEffect(() => {
    setEmail(initialUsername);
    setSelectedRole(initialRole);
    setPassword('');
    setMode('login');
    if (initialUsername && !needsSetup) {
      window.setTimeout(() => passwordInputRef.current?.focus(), 40);
    }
  }, [initialUsername, initialRole, needsSetup]);

  const safeTelegram = telegramHandle.replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '');

  const switchMode = (next: AuthMode, nextRegisterRole?: 'student' | 'parent' | 'teacher') => {
    setMode(next);
    setError('');
    setSuccessMessage('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (nextRegisterRole) setRegisterRole(nextRegisterRole);
    if (next === 'register') {
      setPassword('');
      setConfirmPassword('');
    }
    if (next === 'forgot') {
      setResetPassword('');
      setResetConfirmPassword('');
      if (!resetEmail && email) setResetEmail(email);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Profile photo must be a PNG, JPEG, or WebP image.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError('Profile photo must be smaller than 400KB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoUrl(reader.result);
        setPhotoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const clearPhoto = () => {
    setPhotoUrl('');
    setPhotoName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanEmail = resetEmail.trim().toLowerCase();
    const cleanPhone = resetPhone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter your registered email address.');
      return;
    }
    if (phoneDigits.length < 7) {
      setError('Please enter your registered phone number.');
      return;
    }
    if (!isStrongPassword(resetPassword)) {
      setError('New password must be at least 8 characters with uppercase, lowercase, and a number.');
      return;
    }
    if (resetPassword !== resetConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          phone: cleanPhone,
          newPassword: resetPassword,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        username?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error || 'Unable to reset password. Please check your details.');
        return;
      }

      setMode('login');
      setEmail(json.username || cleanEmail);
      setPassword('');
      setResetPassword('');
      setResetConfirmPassword('');
      setSuccessMessage('Password updated successfully. Sign in with your new password.');
      window.setTimeout(() => passwordInputRef.current?.focus(), 40);
    } catch {
      setError('Unable to reach the server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Please enter your email address and password.');
      return;
    }

    if (isCreateMode) {
      if (!displayName.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Please enter a valid email address.');
        return;
      }
      if (isCreateMode) {
        const phoneDigits = phone.replace(/\D/g, '');
        if (phoneDigits.length < 7) {
          setError('Please enter a valid phone number.');
          return;
        }
      }
      if (isRegisterMode) {
        if (registerRole === 'student' && !gradeLevel) {
          setError('Please choose a grade level.');
          return;
        }
        if (registerRole === 'student' && !stream) {
          setError('Please choose a student stream.');
          return;
        }
      }
      if (!isStrongPassword(password)) {
        setError('Password must be at least 8 characters with uppercase, lowercase, and a number.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup
        ? '/api/auth/setup'
        : isRegisterMode
          ? '/api/auth/register'
          : '/api/auth/login';

      const body = needsSetup
        ? {
            email: cleanEmail,
            username: cleanEmail,
            phone: phone.trim(),
            displayName: displayName.trim(),
            password,
          }
        : isRegisterMode
          ? {
              username: cleanEmail,
              displayName: displayName.trim(),
              email: cleanEmail,
              phone: phone.trim(),
              gradeLevel: registerRole === 'student' ? Number(gradeLevel) : undefined,
              stream: registerRole === 'student' ? stream : undefined,
              classSection: registerRole === 'student' ? classSection.trim() : undefined,
              country: country.trim() || 'Ethiopia',
              region: region.trim(),
              zone: zone.trim(),
              woreda: woreda.trim(),
              kebele: kebele.trim(),
              photoUrl: photoUrl || undefined,
              password,
              role: registerRole,
            }
          : { email: cleanEmail, username: cleanEmail, password, expectedRole: selectedRole as UserRole };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !json.token || !json.user) {
        setError(json.error || 'Authentication failed. Please try again.');
        return;
      }

      onAuthenticated(json.token, json.user);
    } catch {
      setError('Unable to reach the server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Campus Panel */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-6 relative bg-navy-950 overflow-hidden flex-col justify-between p-10">
        {!bannerFailed && (
          <img
            src={CAMPUS_BANNER_URL}
            alt={`${schoolName} campus`}
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/55 to-navy-950/40"
        />

        <div className="relative z-10 flex items-center gap-3">
          <svg
            width="32"
            height="32"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="6" fill="#ffffff" fillOpacity="0.16" />
            <path
              d="M7 19.5V9.5L14 14.5L21 9.5V19.5"
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-lg font-semibold text-white tracking-tight">
            {schoolName}
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <h1 className="text-3xl font-bold text-white tracking-tight leading-tight">
            One portal for admins, teachers, students, and parents.
          </h1>
          <p className="text-sm text-white/80 leading-relaxed">
            Sign in, register a new student or family account, or recover access using your registered email and phone number.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-5 text-xs text-white/80">
          {officeEmail && (
            <a
              href={`mailto:${officeEmail}`}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{officeEmail}</span>
            </a>
          )}
          {safeTelegram && (
            <a
              href={`https://t.me/${safeTelegram}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>@{safeTelegram}</span>
            </a>
          )}
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 xl:col-span-6 flex flex-col justify-between px-6 py-8 sm:px-10 lg:px-12">
        <div className="flex items-center gap-2.5 lg:hidden">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
          >
            <rect width="28" height="28" rx="6" fill="#1e3a5f" />
            <path
              d="M7 19.5V9.5L14 14.5L21 9.5V19.5"
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-base font-bold text-slate-900">
            {schoolName}
          </span>
        </div>

        <div
          className={`w-full mx-auto my-auto py-4 transition-all ${
            isRegisterMode ? 'max-w-lg' : 'max-w-sm'
          }`}
        >
          {/* Sign In / Register Switch */}
          {!needsSetup && mode !== 'forgot' && (
            <div className="mb-5 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-1.5 text-sm font-medium rounded transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-1.5 text-sm font-medium rounded transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register
              </button>
            </div>
          )}

          {isForgotMode && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-navy-800 hover:text-navy-700"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Sign In</span>
            </button>
          )}

          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {needsSetup
              ? 'Create Admin Account'
              : isForgotMode
                ? 'Reset Password'
                : isRegisterMode
                  ? 'Register New Account'
                  : 'Welcome back'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {needsSetup
              ? 'Set up the first administrator email address and password to secure this school portal.'
              : isForgotMode
                ? 'Verify your registered email address and phone number to choose a new password.'
                : isRegisterMode
                  ? 'Complete the details below to create your school portal account.'
                  : ROLE_SUBTITLES[selectedRole]}
          </p>

          {/* Login Role Tabs */}
          {!needsSetup && mode === 'login' && (
            <div
              className="mt-5 grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-md"
              role="tablist"
              aria-label="Account type"
            >
              {ROLE_TABS.map((tab) => {
                const active = selectedRole === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedRole(tab.id);
                      setError('');
                    }}
                    className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Register Role Tabs */}
          {isRegisterMode && (
            <div
              className="mt-4 grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md"
              role="tablist"
              aria-label="Register role"
            >
              {REGISTER_ROLES.map((tab) => {
                const active = registerRole === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setRegisterRole(tab.id);
                      setError('');
                    }}
                    className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {signedOutNotice && mode === 'login' && !error && !successMessage && (
            <div className="mt-4 px-3.5 py-2.5 text-sm text-slate-700 bg-slate-100 border border-slate-200 rounded-md">
              You signed out. Enter your password to sign back in.
            </div>
          )}

          {successMessage && mode === 'login' && !error && (
            <div
              role="status"
              className="mt-4 px-3.5 py-2.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md"
            >
              {successMessage}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 px-3.5 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md"
            >
              {error}
            </div>
          )}

          {/* FORGOT PASSWORD FORM */}
          {isForgotMode ? (
            <form onSubmit={handleForgotSubmit} className="mt-5 space-y-4">
              <label className="block text-sm">
                <span className="font-medium text-slate-700">Email address</span>
                <input
                  type="email"
                  autoComplete="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                  required
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-700">Phone number</span>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={resetPhone}
                  onChange={(e) => setResetPhone(e.target.value)}
                  placeholder="e.g. 0911223344 or +251911223344"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                  required
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-700">New password (at least 8 characters)</span>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={resetPassword}
                    onChange={(e) => setResetPassword(e.target.value)}
                    placeholder="8+ chars, A-Z, a-z, 0-9"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <PasswordChecklist value={resetPassword} />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-700">Confirm new password</span>
                <div className="relative mt-1.5">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 px-4 py-2.5 text-sm font-medium text-white bg-navy-800 hover:bg-navy-700 rounded-md transition-colors disabled:opacity-60"
              >
                {submitting ? 'Resetting Password...' : 'Reset Password'}
              </button>
            </form>
          ) : isRegisterMode ? (
            /* TWO-COLUMN SCROLLABLE REGISTRATION FORM */
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="max-h-[54vh] overflow-y-auto pr-1.5 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="block text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Full name</span>
                    <input
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Abebe Kebede"
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                      required
                    />
                  </label>

                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Email address (username)</span>
                    <input
                      type="email"
                      autoComplete="email"
                      maxLength={160}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                      required
                    />
                  </label>

                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">
                      {registerRole === 'student' ? 'Student phone number' : 'Phone number'}
                    </span>
                    <input
                      type="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 0911223344"
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                      required
                    />
                  </label>

                  {registerRole === 'student' && (
                    <>
                      <label className="block text-sm">
                        <span className="font-medium text-slate-700">Grade level</span>
                        <select
                          value={gradeLevel}
                          onChange={(e) => setGradeLevel(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                          required
                        >
                          <option value="">Choose...</option>
                          {GRADE_OPTIONS.map((g) => (
                            <option key={g} value={g}>
                              Grade {g}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block text-sm">
                        <span className="font-medium text-slate-700">Student stream</span>
                        <select
                          value={stream}
                          onChange={(e) => setStream(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                          required
                        >
                          <option value="">Choose stream...</option>
                          {STREAM_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block text-sm">
                        <span className="font-medium text-slate-700">Class / section</span>
                        <input
                          type="text"
                          value={classSection}
                          onChange={(e) => setClassSection(e.target.value)}
                          placeholder="For example, 10A"
                          maxLength={20}
                          className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                        />
                      </label>
                    </>
                  )}

                  <label className={`block text-sm ${registerRole !== 'student' ? 'sm:col-span-2' : ''}`}>
                    <span className="font-medium text-slate-700">Country</span>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="Ethiopia"
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    />
                  </label>

                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Region</span>
                    <input
                      type="text"
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      placeholder="e.g. Amhara / Addis Ababa"
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    />
                  </label>

                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Zone</span>
                    <input
                      type="text"
                      value={zone}
                      onChange={(e) => setZone(e.target.value)}
                      placeholder="e.g. Central Gondar"
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    />
                  </label>

                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Woreda</span>
                    <input
                      type="text"
                      value={woreda}
                      onChange={(e) => setWoreda(e.target.value)}
                      placeholder="e.g. Bole"
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    />
                  </label>

                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Kebele</span>
                    <input
                      type="text"
                      value={kebele}
                      onChange={(e) => setKebele(e.target.value)}
                      placeholder="e.g. 04"
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    />
                  </label>
                </div>

                {/* Profile photo picker */}
                <div className="block text-sm">
                  <span className="font-medium text-slate-700">Profile photo (optional)</span>
                  <div className="mt-1 flex items-center gap-3 px-3 py-2 border border-slate-300 rounded-md bg-white">
                    {photoUrl && (
                      <img
                        src={photoUrl}
                        alt="Profile preview"
                        className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
                      />
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handlePhotoChange}
                      className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border file:border-slate-300 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                    />
                    {photoUrl && (
                      <button
                        type="button"
                        onClick={clearPhoto}
                        aria-label="Remove profile photo"
                        title={photoName || 'Remove photo'}
                        className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <label className="block text-sm">
                  <span className="font-medium text-slate-700">
                    Password (at least 8 characters)
                  </span>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="8+ chars, A-Z, a-z, 0-9"
                      className="w-full pl-3.5 pr-10 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <PasswordChecklist value={password} />
                </label>

                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Confirm password</span>
                  <div className="relative mt-1">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full pl-3.5 pr-10 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </label>

                <p className="text-xs text-slate-500 pt-1">
                  Your registration date is recorded automatically.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-navy-800 hover:bg-navy-700 rounded-md transition-colors disabled:opacity-60"
              >
                {submitting
                  ? 'Creating Account...'
                  : `Register as ${REGISTER_ROLES.find((t) => t.id === registerRole)?.label}`}
              </button>

              <p className="text-center text-xs text-slate-500">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-navy-800 hover:underline"
                >
                  Sign in
                </button>
              </p>
            </form>
          ) : (
            /* SIGN IN / FIRST-RUN SETUP FORM */
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {needsSetup && (
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Full Name</span>
                  <input
                    type="text"
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Yonas Habitie"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    required
                  />
                </label>
              )}

              <label className="block text-sm">
                <span className="font-medium text-slate-700">Email address</span>
                <input
                  type="email"
                  autoComplete="email"
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                  required
                />
                {needsSetup && (
                  <p className="mt-1 text-xs text-slate-500">
                    Your email address will be used as your sign-in username.
                  </p>
                )}
              </label>

              {needsSetup && (
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Phone number (for password recovery)</span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 0911223344"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    required
                  />
                </label>
              )}

              <label className="block text-sm">
                <span className="font-medium text-slate-700">Password</span>
                <div className="relative mt-1.5">
                  <input
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={needsSetup ? '8+ chars, A-Z, a-z, 0-9' : 'Enter password'}
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {needsSetup && <PasswordChecklist value={password} />}
              </label>

              {needsSetup && (
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Confirm Password</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
                    required
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 px-4 py-2.5 text-sm font-medium text-white bg-navy-800 hover:bg-navy-700 rounded-md transition-colors disabled:opacity-60"
              >
                {submitting
                  ? needsSetup
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : needsSetup
                    ? 'Create Admin Account'
                    : `Sign In as ${ROLE_TABS.find((t) => t.id === selectedRole)?.label}`}
              </button>

              {!needsSetup && (
                <div className="pt-2 space-y-2 text-left">
                  <button
                    type="button"
                    onClick={() => switchMode('register', 'student')}
                    className="block text-sm font-semibold text-navy-800 hover:text-navy-700 hover:underline"
                  >
                    Register a new student account
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="block text-sm font-semibold text-navy-800 hover:text-navy-700 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Support Contact */}
          <div className="mt-6 pt-5 border-t border-slate-200 space-y-2">
            <p className="text-xs font-medium text-slate-500">Contact & Support</p>
            <div className="space-y-1.5 text-sm text-slate-700">
              {officeEmail && (
                <a
                  href={`mailto:${officeEmail}`}
                  className="flex items-center gap-2 hover:text-navy-800 transition-colors"
                >
                  <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">{officeEmail}</span>
                </a>
              )}
              {safeTelegram && (
                <a
                  href={`https://t.me/${safeTelegram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:text-navy-800 transition-colors"
                >
                  <Send className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Telegram: @{safeTelegram}</span>
                </a>
              )}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400 text-center lg:text-left">
          {schoolName} Portal
        </p>
      </div>
    </div>
  );
}
