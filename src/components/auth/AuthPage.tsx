import React, { useState, useEffect, useMemo } from 'react';
import {
  Activity,
  Lock,
  Mail,
  User,
  Phone,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Circle,
  AlertCircle,
  Building2,
  Droplet,
  Wind,
  Truck,
  Stethoscope,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  RefreshCw,
  LogOut,
  MailCheck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isFirebaseConfigured } from '../../config/firebase';
import { isPatientAuthRole, validatePatientPassword } from '../../utils/patientAuth';
import type { UserRole } from '../../types';

interface AuthPageProps {
  initialMode?: 'login' | 'signup' | 'forgot';
  onNavigateHome: () => void;
  onSuccessRedirect?: (role: UserRole) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  onNavigateHome,
  onSuccessRedirect
}) => {
  const {
    login,
    signup,
    resetPassword,
    error: authError,
    pendingVerificationUser,
    needsEmailVerification,
    verificationContext,
    resendVerificationEmail,
    checkEmailVerificationStatus,
    clearPendingVerification,
    completeLocalEmailVerification
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Verification panel local feedback state
  const [isCheckingVerification, setIsCheckingVerification] = useState(false);
  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [verificationNotice, setVerificationNotice] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [signupEmailDispatchFailed, setSignupEmailDispatchFailed] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup form state
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<Exclude<UserRole, 'admin'>>('patientAttendant');
  const [hospitalAffiliation, setHospitalAffiliation] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);

  // Forgot password form state
  const [resetEmail, setResetEmail] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Handle return from Firebase verification continueUrl (?emailVerified=1)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('emailVerified') === '1') {
      params.delete('emailVerified');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);

      if (needsEmailVerification) {
        void checkEmailVerificationStatus({ silent: false }).then((res) => {
          if (res.verified && res.message) {
            setVerificationNotice({ type: 'success', text: res.message });
          } else if (res.message) {
            setVerificationNotice({ type: 'info', text: res.message });
          }
        });
      } else {
        setSuccessNotice('Your email verification link was processed. Please sign in to access your patient dashboard.');
      }
    }
  }, [needsEmailVerification, checkEmailVerificationStatus]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldownSec]);

  const isPatientRegistration = isPatientAuthRole(selectedRole);

  const patientPasswordValidation = useMemo(
    () => validatePatientPassword(signupPassword, confirmPassword),
    [signupPassword, confirmPassword]
  );

  const publicRoles: Array<{
    role: Exclude<UserRole, 'admin'>;
    title: string;
    description: string;
    icon: React.ReactNode;
  }> = [
    {
      role: 'patientAttendant',
      title: 'Patient Attendant',
      description: 'Assist patients & family with hospital bed, blood, oxygen, and ambulance dispatch',
      icon: <User className="w-5 h-5 text-teal-600" />
    },
    {
      role: 'patient',
      title: 'Patient (Self)',
      description: 'Request beds, blood, oxygen, or ambulances during an emergency',
      icon: <User className="w-5 h-5 text-teal-600" />
    },
    {
      role: 'hospital',
      title: 'Hospital Facility',
      description: 'Manage bed & ICU capacity, review patient admission requests',
      icon: <Building2 className="w-5 h-5 text-blue-600" />
    },
    {
      role: 'bloodBank',
      title: 'Blood Bank',
      description: 'Manage blood group inventory and fulfill emergency unit requests',
      icon: <Droplet className="w-5 h-5 text-rose-600" />
    },
    {
      role: 'oxygenProvider',
      title: 'Oxygen Depot',
      description: 'Manage cylinder & concentrator stock and emergency delivery',
      icon: <Wind className="w-5 h-5 text-sky-600" />
    },
    {
      role: 'ambulanceProvider',
      title: 'Ambulance Service',
      description: 'Manage emergency fleet and dispatch drivers with live tracking',
      icon: <Truck className="w-5 h-5 text-amber-600" />
    },
    {
      role: 'doctor',
      title: 'Physician / Medical Staff',
      description: 'Affiliated hospital staff viewing assigned cases & clinical notes',
      icon: <Stethoscope className="w-5 h-5 text-emerald-600" />
    }
  ];

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessNotice(null);
    setVerificationNotice(null);
    setSignupEmailDispatchFailed(false);

    if (!loginEmail.trim() || !loginPassword) {
      setFormError('Please enter both email and password.');
      return;
    }

    setIsSubmitting(true);
    const success = await login(loginEmail.trim(), loginPassword, rememberMe);
    setIsSubmitting(false);

    if (success) {
      if (onSuccessRedirect) {
        // Handled automatically by AuthContext
      }
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessNotice(null);
    setVerificationNotice(null);
    setSignupEmailDispatchFailed(false);

    if (!fullName.trim()) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!signupEmail.trim() || !signupEmail.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }

    if (isPatientRegistration) {
      if (!patientPasswordValidation.isValid) {
        setFormError(
          patientPasswordValidation.errors[0] ||
            'Please satisfy all patient password requirements before registering.'
        );
        return;
      }
    } else {
      if (signupPassword.length < 6) {
        setFormError('Password must be at least 6 characters.');
        return;
      }
      if (signupPassword !== confirmPassword) {
        setFormError('Passwords do not match. Please verify.');
        return;
      }
    }

    if (!agreeTerms) {
      setFormError('You must agree to the Terms of Service and Privacy Policy.');
      return;
    }

    setIsSubmitting(true);
    const result = await signup({
      email: signupEmail.trim(),
      pass: signupPassword,
      displayName: fullName.trim(),
      role: selectedRole,
      phone: phone.trim(),
      hospitalAffiliation: hospitalAffiliation.trim()
    });
    setIsSubmitting(false);

    if (result.success) {
      if (result.requiresEmailVerification) {
        setSignupEmailDispatchFailed(result.verificationEmailSent === false);
        setResendCooldownSec(result.verificationEmailSent === false ? 0 : 30);
      } else {
        setSuccessNotice('Account created successfully! Opening your dashboard...');
      }
    } else if (result.error) {
      setFormError(result.error);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessNotice(null);

    if (!resetEmail.trim() || !resetEmail.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }

    setIsSubmitting(true);
    const res = await resetPassword(resetEmail.trim());
    setIsSubmitting(false);

    if (res.success) {
      setSuccessNotice(
        'Password reset link has been dispatched to your email address. Please check your inbox and spam folder.'
      );
    } else {
      setFormError(res.error || 'Failed to send password reset email.');
    }
  };

  const handleCheckVerificationClick = async () => {
    setVerificationNotice(null);
    setIsCheckingVerification(true);
    const res = await checkEmailVerificationStatus({ silent: false });
    setIsCheckingVerification(false);

    if (res.verified) {
      setVerificationNotice({
        type: 'success',
        text: res.message || 'Email verified successfully! Opening your patient dashboard...'
      });
    } else if (res.error) {
      setVerificationNotice({ type: 'error', text: res.error });
    } else {
      setVerificationNotice({
        type: 'info',
        text:
          res.message ||
          'Your email is not verified yet. Please click the verification link sent to your inbox and try again.'
      });
    }
  };

  const handleResendVerificationClick = async () => {
    if (resendCooldownSec > 0) return;
    setVerificationNotice(null);
    setIsResendingVerification(true);
    const res = await resendVerificationEmail();
    setIsResendingVerification(false);

    if (res.success) {
      setSignupEmailDispatchFailed(false);
      setResendCooldownSec(30);
      setVerificationNotice({
        type: 'success',
        text: res.message || 'Verification email resent. Please check your inbox and spam folder.'
      });
    } else {
      setVerificationNotice({
        type: 'error',
        text: res.error || 'Could not resend verification email. Please try again shortly.'
      });
    }
  };

  const handleUseDifferentAccount = async () => {
    setVerificationNotice(null);
    setFormError(null);
    setSuccessNotice(null);
    setSignupEmailDispatchFailed(false);
    await clearPendingVerification();
    setMode('login');
  };

  const satisfiedChecksCount = patientPasswordValidation.checks.filter((c) => c.passed).length;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between font-sans">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3 cursor-pointer" onClick={onNavigateHome}>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#0D9488] to-[#0284C7] p-2 flex items-center justify-center shadow-xs">
            <Activity className="w-5 h-5 text-white stroke-[2.5]" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              Care<span className="text-teal-600">Bridge</span>
            </span>
            <span className="text-xs text-slate-400 ml-2 hidden sm:inline">Healthcare Platform</span>
          </div>
        </div>

        <button
          onClick={onNavigateHome}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 p-2 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Public Website
        </button>
      </header>

      {/* Main Form Center Box */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden animate-in fade-in duration-200">
          {needsEmailVerification && pendingVerificationUser ? (
            /* ===================== PATIENT EMAIL VERIFICATION GATE ===================== */
            <div>
              <div className="bg-slate-50 border-b border-slate-200 p-5 sm:p-6 text-center">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center mb-3 shadow-xs">
                  <MailCheck className="w-7 h-7 text-teal-600" />
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {verificationContext === 'login'
                    ? 'Email Verification Required'
                    : 'Verify Your Email Address'}
                </h1>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Patients must verify their email address before accessing the patient dashboard.
                </p>
              </div>

              <div className="p-6 sm:p-8 space-y-5">
                {/* Context-specific reminder banner */}
                {verificationContext === 'login' ? (
                  <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="space-y-1 leading-relaxed">
                      <p className="font-bold">Verification Reminder</p>
                      <p>
                        Your patient account has not been verified yet. Please open the verification link sent to{' '}
                        <span className="font-semibold font-mono text-amber-950">
                          {pendingVerificationUser.email}
                        </span>{' '}
                        to unlock access to the patient dashboard.
                      </p>
                    </div>
                  </div>
                ) : !isFirebaseConfigured ? (
                  <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="space-y-1 leading-relaxed">
                      <p className="font-bold">Firebase Not Connected — No Real Email Was Sent</p>
                      <p>
                        Add your Firebase Web App credentials to{' '}
                        <code className="font-mono bg-amber-100 px-1 rounded">.env</code> and restart{' '}
                        <code className="font-mono bg-amber-100 px-1 rounded">npm run dev</code> so Firebase Authentication can send real verification links to{' '}
                        <span className="font-semibold font-mono text-amber-950">
                          {pendingVerificationUser.email}
                        </span>
                        .
                      </p>
                    </div>
                  </div>
                ) : signupEmailDispatchFailed ? (
                  <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="space-y-1 leading-relaxed">
                      <p className="font-bold">Account Created — Action Needed</p>
                      <p>
                        Your patient account was created, but we could not confirm delivery of the verification email to{' '}
                        <span className="font-semibold font-mono text-amber-950">
                          {pendingVerificationUser.email}
                        </span>
                        . Please click <strong>Resend Verification Email</strong> below.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-teal-50 border border-teal-200 text-teal-900 text-xs rounded-xl flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                    <div className="space-y-1 leading-relaxed">
                      <p className="font-bold">Registration Successful — Verification Link Sent</p>
                      <p>
                        We automatically sent an email verification link to{' '}
                        <span className="font-semibold font-mono text-teal-950">
                          {pendingVerificationUser.email}
                        </span>
                        . Please check your inbox (and Spam/Junk folder) and click the link to continue.
                      </p>
                    </div>
                  </div>
                )}

                {/* Registered patient summary + live auto-check indicator */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 font-medium">Registered Email</span>
                    <span className="font-mono font-bold text-slate-800 break-all text-right">
                      {pendingVerificationUser.email}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 font-medium">Account Holder</span>
                    <span className="font-semibold text-slate-800">
                      {pendingVerificationUser.displayName}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex items-center gap-2 text-[11px] text-teal-700 font-medium">
                    <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse shrink-0" />
                    <span>
                      Automatically checking verification status — once you click the link in your email, your dashboard will open automatically.
                    </span>
                  </div>
                </div>

                {/* Action feedback notice */}
                {verificationNotice && (
                  <div
                    className={`p-3.5 text-xs rounded-xl flex items-start gap-2.5 border ${
                      verificationNotice.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : verificationNotice.type === 'error'
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    {verificationNotice.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    ) : (
                      <AlertCircle
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          verificationNotice.type === 'error' ? 'text-red-600' : 'text-amber-600'
                        }`}
                      />
                    )}
                    <span className="leading-relaxed">{verificationNotice.text}</span>
                  </div>
                )}

                {/* Primary & Secondary verification controls */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleCheckVerificationClick}
                    disabled={isCheckingVerification}
                    className="w-full py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isCheckingVerification ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Checking Verification Status...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>I've Verified My Email</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleResendVerificationClick}
                    disabled={isResendingVerification || resendCooldownSec > 0}
                    className="w-full py-2.5 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 font-bold text-xs rounded-xl border border-slate-300 shadow-2xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isResendingVerification ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-slate-500 border-t-transparent rounded-full animate-spin" />
                        <span>Sending Verification Email...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>
                          {resendCooldownSec > 0
                            ? `Resend Verification Email (${resendCooldownSec}s)`
                            : 'Resend Verification Email'}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                {/* Dev-only placeholder helper when Firebase .env is not configured */}
                {!isFirebaseConfigured && (
                  <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-[11px] text-sky-900 space-y-2">
                    <p className="font-semibold">
                      Local Preview Mode (Firebase .env not configured)
                    </p>
                    <p className="leading-relaxed text-sky-800">
                      Real Firebase Authentication emails are sent when{' '}
                      <code className="font-mono bg-sky-100 px-1 rounded">VITE_FIREBASE_*</code>{' '}
                      credentials are set in <code className="font-mono bg-sky-100 px-1 rounded">.env</code>.
                      To test email verification locally without Firebase credentials, simulate clicking the verification link below:
                    </p>
                    <button
                      type="button"
                      onClick={() => void completeLocalEmailVerification(pendingVerificationUser.uid)}
                      className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg text-[11px] transition-colors cursor-pointer"
                    >
                      Simulate Clicking Verification Link
                    </button>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={handleUseDifferentAccount}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 py-1 px-2 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out / Use a Different Account</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* ===================== STANDARD LOGIN / SIGNUP / FORGOT ===================== */
            <>
              {/* Form Header Tabs */}
              <div className="bg-slate-50 border-b border-slate-200 p-4 sm:p-6 text-center">
                {mode === 'forgot' ? (
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Reset Your Password</h1>
                    <p className="text-xs text-slate-500 mt-1">
                      Enter your registered email address to receive password recovery instructions.
                    </p>
                  </div>
                ) : (
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {mode === 'login' ? 'Sign In to CareBridge' : 'Register a New Account'}
                    </h1>
                    <p className="text-xs text-slate-500 mt-1">
                      {mode === 'login'
                        ? 'Access emergency coordination, capacity management, and live dispatches'
                        : 'Join the verified emergency healthcare coordination network'}
                    </p>

                    {/* Pill Switcher */}
                    <div className="flex items-center justify-center max-w-xs mx-auto mt-4 bg-slate-200/80 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setFormError(null);
                          setSuccessNotice(null);
                        }}
                        className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                          mode === 'login'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('signup');
                          setFormError(null);
                          setSuccessNotice(null);
                        }}
                        className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                          mode === 'signup'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Create Account
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-6 sm:p-8 space-y-5">
                {/* Error Message */}
                {(formError || authError) && (
                  <div className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                    <span className="leading-relaxed">{formError || authError}</span>
                  </div>
                )}

                {/* Success Message */}
                {successNotice && (
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    <span className="leading-relaxed">{successNotice}</span>
                  </div>
                )}

                {/* ===================== LOGIN FORM ===================== */}
                {mode === 'login' && (
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Email Address</label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                        <input
                          type="email"
                          required
                          placeholder="name@organization.org"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">Password</label>
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setFormError(null);
                            setSuccessNotice(null);
                          }}
                          className="text-xs font-semibold text-teal-700 hover:text-teal-900 hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          placeholder="••••••••••••"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          className="w-full pl-9 pr-10 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          title={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Remember Me */}
                    <div className="flex items-center justify-between text-xs pt-1">
                      <label className="flex items-center gap-2 cursor-pointer text-slate-600">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="w-4 h-4 rounded text-teal-600 border-slate-300 focus:ring-teal-500"
                        />
                        <span>Keep me signed in on this device</span>
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2"
                    >
                      {isSubmitting ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>Sign In</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>

                    <div className="text-center text-xs text-slate-500 pt-2">
                      Don't have an account?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('signup');
                          setFormError(null);
                        }}
                        className="font-bold text-teal-700 hover:underline"
                      >
                        Register here
                      </button>
                    </div>
                  </form>
                )}

                {/* ===================== SIGNUP FORM ===================== */}
                {mode === 'signup' && (
                  <form onSubmit={handleSignupSubmit} className="space-y-4">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Full Name / Facility Title</label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                        <input
                          type="text"
                          required
                          placeholder="Dr. Priya Deshmukh or KIMS Super Specialty"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">Email Address</label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                          <input
                            type="email"
                            required
                            placeholder="contact@domain.org"
                            value={signupEmail}
                            onChange={(e) => setSignupEmail(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-teal-500 text-slate-900"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">Contact Phone</label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                          <input
                            type="tel"
                            required
                            placeholder="+91 98450 12345"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-teal-500 text-slate-900"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Account Type / Role Selection (Strictly No Admin) */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5">
                        Account Type (Select Role)
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {publicRoles.map((r) => (
                          <div
                            key={r.role}
                            onClick={() => {
                              setSelectedRole(r.role);
                              setFormError(null);
                            }}
                            className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                              selectedRole === r.role
                                ? 'border-teal-600 bg-teal-50/70 shadow-xs ring-1 ring-teal-600'
                                : 'border-slate-200 bg-slate-50 hover:bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-2 mb-1">
                              {r.icon}
                              <span className="text-xs font-bold text-slate-900 leading-tight">
                                {r.title}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-500 line-clamp-2 leading-relaxed">
                              {r.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {selectedRole === 'doctor' && (
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">Hospital Affiliation</label>
                        <input
                          type="text"
                          placeholder="e.g. KIMS Super Specialty Hospital"
                          value={hospitalAffiliation}
                          onChange={(e) => setHospitalAffiliation(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                        />
                      </div>
                    )}

                    {/* Password Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="signup-password" className="text-xs font-bold text-slate-700">
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-1 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{showPassword ? 'Hide' : 'Show'}</span>
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                          <input
                            id="signup-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            placeholder={
                              isPatientRegistration ? '8–12 chars (A-Z, a-z, @#$%!)' : 'At least 6 characters'
                            }
                            value={signupPassword}
                            onChange={(e) => {
                              setSignupPassword(e.target.value);
                              if (formError) setFormError(null);
                            }}
                            className={`w-full pl-9 pr-10 py-2 text-sm bg-slate-50 border rounded-xl focus:bg-white text-slate-900 transition-colors ${
                              isPatientRegistration && signupPassword.length > 0
                                ? patientPasswordValidation.isPasswordValid
                                  ? 'border-emerald-500 focus:border-emerald-600'
                                  : 'border-amber-400 focus:border-amber-500'
                                : 'border-slate-300 focus:border-teal-500'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            title={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="signup-confirm-password" className="text-xs font-bold text-slate-700">
                            Confirm Password
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-1 cursor-pointer"
                          >
                            {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{showConfirmPassword ? 'Hide' : 'Show'}</span>
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                          <input
                            id="signup-confirm-password"
                            type={showConfirmPassword ? 'text' : 'password'}
                            required
                            placeholder="Re-enter password"
                            value={confirmPassword}
                            onChange={(e) => {
                              setConfirmPassword(e.target.value);
                              if (formError) setFormError(null);
                            }}
                            className={`w-full pl-9 pr-10 py-2 text-sm bg-slate-50 border rounded-xl focus:bg-white text-slate-900 transition-colors ${
                              isPatientRegistration && confirmPassword.length > 0
                                ? patientPasswordValidation.rules.passwordsMatch
                                  ? 'border-emerald-500 focus:border-emerald-600'
                                  : 'border-red-400 focus:border-red-500'
                                : 'border-slate-300 focus:border-teal-500'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                          >
                            {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Patient-Only Password Requirements & Live Validation Indicators */}
                    {isPatientRegistration && (
                      <div
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/90 space-y-2.5"
                        aria-live="polite"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
                            Patient Password Requirements
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              patientPasswordValidation.isValid
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {patientPasswordValidation.isValid
                              ? 'All requirements met'
                              : `${satisfiedChecksCount}/${patientPasswordValidation.checks.length} met`}
                          </span>
                        </div>

                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                          {patientPasswordValidation.checks.map((check) => {
                            const hasInteracted =
                              check.id === 'confirmMatch'
                                ? confirmPassword.length > 0
                                : signupPassword.length > 0;
                            const isFailedAfterInput = hasInteracted && !check.passed;

                            return (
                              <li
                                key={check.id}
                                className={`flex items-center gap-1.5 leading-snug ${
                                  check.passed
                                    ? 'text-emerald-700 font-semibold'
                                    : isFailedAfterInput
                                    ? 'text-red-700 font-medium'
                                    : 'text-slate-500'
                                }`}
                              >
                                {check.passed ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                ) : isFailedAfterInput ? (
                                  <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                                )}
                                <span>{check.label}</span>
                              </li>
                            );
                          })}
                        </ul>

                        {!patientPasswordValidation.isValid &&
                          (signupPassword.length > 0 || confirmPassword.length > 0) && (
                            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                              Please satisfy all password requirements above to enable patient registration.
                            </p>
                          )}
                      </div>
                    )}

                    {/* Terms Checkbox */}
                    <div className="flex items-start gap-2.5 pt-1 text-xs">
                      <input
                        type="checkbox"
                        id="terms-check"
                        required
                        checked={agreeTerms}
                        onChange={(e) => setAgreeTerms(e.target.checked)}
                        className="w-4 h-4 mt-0.5 rounded text-teal-600 border-slate-300 focus:ring-teal-500"
                      />
                      <label htmlFor="terms-check" className="text-slate-600 leading-relaxed cursor-pointer">
                        I acknowledge that CareBridge coordinates verified healthcare resources and agree to the{' '}
                        <span className="text-teal-700 font-semibold underline">Terms of Service</span> and{' '}
                        <span className="text-teal-700 font-semibold underline">Privacy Policy</span>.
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || (isPatientRegistration && !patientPasswordValidation.isValid)}
                      className="w-full py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2"
                    >
                      {isSubmitting ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>Complete Registration</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>

                    <div className="text-center text-xs text-slate-500 pt-1">
                      Already registered?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setFormError(null);
                        }}
                        className="font-bold text-teal-700 hover:underline"
                      >
                        Sign in here
                      </button>
                    </div>
                  </form>
                )}

                {/* ===================== FORGOT PASSWORD ===================== */}
                {mode === 'forgot' && (
                  <form onSubmit={handleResetSubmit} className="space-y-4">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        Your Registered Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                        <input
                          type="email"
                          required
                          placeholder="account@hospital.org"
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-teal-500 text-slate-900"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2"
                    >
                      {isSubmitting ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <span>Send Password Reset Email</span>
                      )}
                    </button>

                    <div className="text-center text-xs text-slate-500 pt-2">
                      Remembered your credentials?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setFormError(null);
                        }}
                        className="font-bold text-teal-700 hover:underline"
                      >
                        Return to Sign In
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </main>

      {/* Footer Disclaimer */}
      <footer className="text-center py-4 text-xs text-slate-400 border-t border-slate-200">
        CareBridge Healthcare Platform • Protected by Cloud Security • National Emergency Dial 108/112
      </footer>
    </div>
  );
};
