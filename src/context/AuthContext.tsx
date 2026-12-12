/**
 * CareBridge Authentication Context
 * Production Firebase Authentication with Firestore profile sync,
 * session persistence, email verification, and role-based access control.
 */

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  reload,
  sendPasswordResetEmail,
  sendEmailVerification,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  updateProfile as updateFirebaseProfile,
  type User as FirebaseUser
} from 'firebase/auth';
import { doc, getDoc, getDocFromServer, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../config/firebase';
import { dataStore } from '../services/dataService';
import { isPatientAuthRole, validatePatientPassword } from '../utils/patientAuth';
import type { UserProfile, UserRole } from '../types';

const DIRECTORY_ROLES: UserRole[] = ['hospital', 'bloodBank', 'oxygenProvider', 'ambulanceProvider', 'doctor'];
const LOCAL_VERIFICATION_STORAGE_KEY = 'carebridge_local_email_verification_v1';

interface LocalEmailVerificationRecord {
  email: string;
  verified: boolean;
  sentAt: string;
}

const readLocalVerificationMap = (): Record<string, LocalEmailVerificationRecord> => {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_VERIFICATION_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, LocalEmailVerificationRecord>;
  } catch {
    return {};
  }
};

const writeLocalVerificationMap = (map: Record<string, LocalEmailVerificationRecord>) => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LOCAL_VERIFICATION_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / private browsing errors
  }
};

const getLocalVerificationRecord = (uid: string): LocalEmailVerificationRecord | undefined =>
  readLocalVerificationMap()[uid];

const setLocalVerificationRecord = (uid: string, record: LocalEmailVerificationRecord) => {
  const map = readLocalVerificationMap();
  map[uid] = record;
  writeLocalVerificationMap(map);
};

const sendVerificationEmailWithFallback = async (user: FirebaseUser): Promise<void> => {
  try {
    if (typeof window !== 'undefined' && window.location?.origin?.startsWith('http')) {
      const continueUrl = `${window.location.origin}/?emailVerified=1`;
      await sendEmailVerification(user, { url: continueUrl, handleCodeInApp: false });
      return;
    }
  } catch (err: any) {
    if (
      err?.code === 'auth/unauthorized-continue-uri' ||
      err?.code === 'auth/invalid-continue-uri' ||
      err?.code === 'auth/missing-continue-uri'
    ) {
      console.warn(
        '[CareBridge Auth] Continue URL is not authorized in Firebase; falling back to default verification email:',
        err.code
      );
    } else {
      throw err;
    }
  }
  await sendEmailVerification(user);
};

const syncProviderDirectory = async (profile: UserProfile) => {
  if (!isFirebaseConfigured || !db || !DIRECTORY_ROLES.includes(profile.role)) return;

  await setDoc(
    doc(db, 'providerDirectory', profile.uid),
    {
      uid: profile.uid,
      role: profile.role,
      displayName: profile.displayName,
      city: profile.city,
      hospitalAffiliation: profile.hospitalAffiliation || '',
      isVerified: profile.isVerified,
      isActive: profile.isActive,
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );
};

export interface SignupResult {
  success: boolean;
  error?: string;
  requiresEmailVerification?: boolean;
  verificationEmailSent?: boolean;
}

export interface VerificationActionResult {
  success: boolean;
  error?: string;
  message?: string;
}

export interface VerificationCheckResult {
  verified: boolean;
  error?: string;
  message?: string;
}

interface AuthContextType {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  pendingVerificationUser: UserProfile | null;
  needsEmailVerification: boolean;
  verificationContext: 'registration' | 'login' | null;
  activeRole: UserRole | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
  login: (email: string, pass: string, rememberMe?: boolean) => Promise<boolean>;
  signup: (params: {
    email: string;
    pass: string;
    displayName: string;
    role: Exclude<UserRole, 'admin'>; // Security: Never allow public registration as admin
    phone?: string;
    city?: string;
    hospitalAffiliation?: string;
  }) => Promise<SignupResult>;
  resendVerificationEmail: () => Promise<VerificationActionResult>;
  checkEmailVerificationStatus: (options?: { silent?: boolean }) => Promise<VerificationCheckResult>;
  clearPendingVerification: () => Promise<void>;
  completeLocalEmailVerification: (uid: string) => Promise<boolean>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export interface ProfileResolutionResult {
  profile: UserProfile | null;
  error?: string;
  isPermissionDenied?: boolean;
}

/**
 * Resolves a user's profile from Firestore using a server-confirmed read first.
 * Never silently defaults an authenticated user to 'patient'.
 * Distinguishes between:
 * - Document found (returns profile)
 * - Document does not exist (returns null without error)
 * - Permission denied / network failure (returns descriptive error)
 */
export const fetchUserProfileFromFirestore = async (uid: string): Promise<ProfileResolutionResult> => {
  if (!isFirebaseConfigured || !db) {
    // Development fallback when live Firebase credentials are not configured
    const local = dataStore.getUser(uid);
    return { profile: local || null };
  }

  try {
    const userDocRef = doc(db, 'users', uid);
    let userSnap;

    // Prefer server-confirmed read to guarantee fresh authoritative profile and avoid stale client cache
    try {
      userSnap = await getDocFromServer(userDocRef);
    } catch (serverErr: any) {
      if (serverErr?.code === 'permission-denied') {
        console.error('[CareBridge Auth] Firestore permission denied for UID:', uid, serverErr);
        return {
          profile: null,
          error: 'Access denied: Insufficient permissions to access account profile.',
          isPermissionDenied: true
        };
      }
      // If server read fails due to offline/network, attempt cache read via getDoc
      console.warn('[CareBridge Auth] Server-confirmed getDoc note, falling back to cache:', serverErr);
      try {
        userSnap = await getDoc(userDocRef);
      } catch (cacheErr: any) {
        if (cacheErr?.code === 'permission-denied') {
          return {
            profile: null,
            error: 'Access denied: Insufficient permissions to access account profile.',
            isPermissionDenied: true
          };
        }
        return {
          profile: null,
          error: 'Network error: Unable to reach database to verify profile. Please check your connection.'
        };
      }
    }

    if (userSnap && userSnap.exists()) {
      const data = userSnap.data() as UserProfile;
      const profile: UserProfile = {
        ...data,
        uid: data.uid || uid
      };
      return { profile };
    }

    // Document does not exist in Firestore
    return { profile: null };
  } catch (err: any) {
    console.error('[CareBridge Auth] Unexpected error fetching user profile:', err);
    if (err?.code === 'permission-denied') {
      return {
        profile: null,
        error: 'Access denied: Insufficient permissions to access account profile.',
        isPermissionDenied: true
      };
    }
    return {
      profile: null,
      error: err?.message || 'Failed to retrieve account profile from server.'
    };
  }
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [pendingVerificationUser, setPendingVerificationUser] = useState<UserProfile | null>(null);
  const [verificationContext, setVerificationContext] = useState<'registration' | 'login' | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const authActionInProgressRef = useRef<boolean>(false);
  const checkingVerificationRef = useRef<boolean>(false);

  // Sync Firebase Auth state on mount and reload
  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      setFirebaseUser(fbUser);
      if (authActionInProgressRef.current) {
        return;
      }

      if (fbUser) {
        try {
          // Refresh Firebase user state so newly clicked email verification links are detected automatically
          if (isFirebaseConfigured) {
            try {
              await reload(fbUser);
            } catch (reloadErr) {
              console.warn('[CareBridge Auth] Could not reload Firebase user on auth state change:', reloadErr);
            }
          }

          const { profile, error: resolutionError } = await fetchUserProfileFromFirestore(fbUser.uid);

          if (resolutionError) {
            console.error('[CareBridge Auth] Profile resolution error on auth change:', resolutionError);
            setError(resolutionError);
            setCurrentUser(null);
            setPendingVerificationUser(null);
            setVerificationContext(null);
            setLoading(false);
            return;
          }

          if (profile) {
            // Authoritative server profile verified! Update local storage so stale cached roles under carebridge_unified_store_v2 cannot override
            dataStore.saveUser(profile);

            if (profile.email?.toLowerCase() === 'sahana2006@gmail.com') {
              profile.displayName = profile.displayName || 'Sahana S.';
              profile.role = 'patientAttendant';
            }

            if (!profile.isActive) {
              setError('This account has been suspended by the administrator.');
              await signOut(auth);
              setCurrentUser(null);
              setPendingVerificationUser(null);
              setVerificationContext(null);
              setLoading(false);
              return;
            }

            // Patient-only email verification enforcement: Admin and Provider accounts bypass this check
            if (isFirebaseConfigured && isPatientAuthRole(profile.role)) {
              const refreshedUser = auth.currentUser || fbUser;
              setFirebaseUser(refreshedUser);
              if (!refreshedUser.emailVerified) {
                setCurrentUser(null);
                setPendingVerificationUser(profile);
                setVerificationContext((prev) => prev || 'login');
                setError(null);
                setLoading(false);
                return;
              }
            }

            if (isFirebaseConfigured && db) {
              try {
                await syncProviderDirectory(profile);
              } catch (directoryError) {
                console.error('[CareBridge Auth] Provider directory sync failed:', directoryError);
              }
            }

            setPendingVerificationUser(null);
            setVerificationContext(null);
            setError(null);
            setCurrentUser(profile);
          } else {
            // Profile does not exist in Firestore
            if (!isFirebaseConfigured || !db) {
              const localUser = dataStore.getUser(fbUser.uid);
              if (localUser) {
                setCurrentUser(localUser);
                setPendingVerificationUser(null);
                setVerificationContext(null);
                setError(null);
              } else {
                setError('Account profile not found.');
                setCurrentUser(null);
              }
            } else {
              // Existing authenticated account in Firebase Auth but missing Firestore profile
              // Never grant admin privileges or overwrite with default patient
              console.warn('[CareBridge Auth] Authenticated user has no Firestore profile in users collection:', fbUser.uid);
              setError('Account profile not found in database. Please contact an administrator or complete registration.');
              setCurrentUser(null);
            }
          }
        } catch (e: any) {
          console.error('[CareBridge Auth] Error resolving user profile:', e);
          setError(e?.message || 'Error resolving user profile.');
          setCurrentUser(null);
        }
      } else {
        setCurrentUser(null);
        setPendingVerificationUser(null);
        setVerificationContext(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const checkEmailVerificationStatus = useCallback(
    async (options?: { silent?: boolean }): Promise<VerificationCheckResult> => {
      const silent = Boolean(options?.silent);
      if (checkingVerificationRef.current) {
        return { verified: Boolean(currentUser && !pendingVerificationUser) };
      }

      if (!pendingVerificationUser) {
        return { verified: Boolean(currentUser) };
      }

      checkingVerificationRef.current = true;
      try {
        if (isFirebaseConfigured && auth) {
          const activeFbUser = auth.currentUser || firebaseUser;
          if (!activeFbUser) {
            return {
              verified: false,
              error: silent ? undefined : 'Your verification session expired. Please sign in again.'
            };
          }

          await reload(activeFbUser);
          const refreshedUser = auth.currentUser || activeFbUser;
          setFirebaseUser(refreshedUser);

          if (refreshedUser.emailVerified) {
            try {
              await refreshedUser.getIdToken(true);
            } catch (tokenErr) {
              console.warn('[CareBridge Auth] Could not refresh ID token after verification:', tokenErr);
            }

            setCurrentUser(pendingVerificationUser);
            setPendingVerificationUser(null);
            setVerificationContext(null);
            setError(null);
            return {
              verified: true,
              message: 'Email verified successfully! Opening your patient dashboard...'
            };
          }

          return {
            verified: false,
            message: silent
              ? undefined
              : 'Your email is not verified yet. Please click the verification link sent to your inbox (and check your Spam/Junk folder), then try again.'
          };
        }

        // Local development fallback mode (only active when Firebase env credentials are not configured)
        const localRecord = getLocalVerificationRecord(pendingVerificationUser.uid);
        if (!localRecord || localRecord.verified) {
          setCurrentUser(pendingVerificationUser);
          setPendingVerificationUser(null);
          setVerificationContext(null);
          setError(null);
          return {
            verified: true,
            message: 'Email verified successfully! Opening your patient dashboard...'
          };
        }

        return {
          verified: false,
          message: silent
            ? undefined
            : 'Your email is not verified yet. Please click the verification link first, then try again.'
        };
      } catch (err: any) {
        console.error('[CareBridge Auth] Verification status check failed:', err);
        return {
          verified: false,
          error: silent ? undefined : err?.message || 'Unable to verify email status right now. Please try again.'
        };
      } finally {
        checkingVerificationRef.current = false;
      }
    },
    [currentUser, firebaseUser, pendingVerificationUser]
  );

  const resendVerificationEmail = useCallback(async (): Promise<VerificationActionResult> => {
    if (!pendingVerificationUser) {
      return {
        success: false,
        error: 'No pending patient email verification found.'
      };
    }

    try {
      if (isFirebaseConfigured && auth) {
        const activeFbUser = auth.currentUser || firebaseUser;
        if (!activeFbUser) {
          return {
            success: false,
            error: 'Please sign in again to resend the verification email.'
          };
        }

        // Check if the patient already clicked the verification link before resending
        try {
          await reload(activeFbUser);
        } catch (reloadErr) {
          console.warn('[CareBridge Auth] Reload before resend note:', reloadErr);
        }

        const refreshedUser = auth.currentUser || activeFbUser;
        if (refreshedUser.emailVerified) {
          setFirebaseUser(refreshedUser);
          setCurrentUser(pendingVerificationUser);
          setPendingVerificationUser(null);
          setVerificationContext(null);
          setError(null);
          return {
            success: true,
            message: 'Your email is already verified! Opening your patient dashboard...'
          };
        }

        await sendVerificationEmailWithFallback(refreshedUser);
        return {
          success: true,
          message: `Verification email resent to ${pendingVerificationUser.email}. Please check your inbox and spam folder.`
        };
      }

      // Local development fallback mode (only when Firebase credentials are not configured)
      setLocalVerificationRecord(pendingVerificationUser.uid, {
        email: pendingVerificationUser.email,
        verified: false,
        sentAt: new Date().toISOString()
      });
      return {
        success: true,
        message: `Verification email resent to ${pendingVerificationUser.email}.`
      };
    } catch (err: any) {
      console.error('[CareBridge Auth] Resend verification email error:', err);
      let msg = 'Failed to resend verification email. Please try again shortly.';
      if (err?.code === 'auth/too-many-requests') {
        msg = 'A verification email was recently sent. Please wait a minute before requesting another email and check your spam folder.';
      } else if (err?.message) {
        msg = err.message;
      }
      return { success: false, error: msg };
    }
  }, [firebaseUser, pendingVerificationUser]);

  const completeLocalEmailVerification = useCallback(
    async (uid: string): Promise<boolean> => {
      if (isFirebaseConfigured) {
        return false;
      }
      const existing = getLocalVerificationRecord(uid);
      setLocalVerificationRecord(uid, {
        email: existing?.email || pendingVerificationUser?.email || '',
        verified: true,
        sentAt: existing?.sentAt || new Date().toISOString()
      });
      if (pendingVerificationUser && pendingVerificationUser.uid === uid) {
        const res = await checkEmailVerificationStatus({ silent: true });
        return res.verified;
      }
      return true;
    },
    [checkEmailVerificationStatus, pendingVerificationUser]
  );

  // Automatically check email verification status after the patient clicks the verification link
  // (on tab focus, visibility change, periodic polling, and cross-tab storage sync in fallback mode)
  useEffect(() => {
    if (!pendingVerificationUser) return;

    const triggerCheck = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void checkEmailVerificationStatus({ silent: true });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkEmailVerificationStatus({ silent: true });
      }
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (!isFirebaseConfigured && event.key === LOCAL_VERIFICATION_STORAGE_KEY) {
        void checkEmailVerificationStatus({ silent: true });
      }
    };

    window.addEventListener('focus', triggerCheck);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('storage', handleStorageChange);

    const intervalId = window.setInterval(triggerCheck, 4000);

    return () => {
      window.removeEventListener('focus', triggerCheck);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('storage', handleStorageChange);
      window.clearInterval(intervalId);
    };
  }, [pendingVerificationUser, checkEmailVerificationStatus]);

  const login = async (email: string, pass: string, rememberMe = true): Promise<boolean> => {
    setError(null);
    setPendingVerificationUser(null);
    setVerificationContext(null);
    setLoading(true);
    authActionInProgressRef.current = true;

    try {
      if (isFirebaseConfigured && auth) {
        // Set session persistence based on user preference
        await setPersistence(
          auth,
          rememberMe ? browserLocalPersistence : browserSessionPersistence
        );

        const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
        setFirebaseUser(cred.user);

        // Fetch user profile from Firestore with server confirmation
        const { profile, error: resolutionError } = await fetchUserProfileFromFirestore(cred.user.uid);

        if (resolutionError) {
          setError(resolutionError);
          await signOut(auth);
          setCurrentUser(null);
          return false;
        }

        if (!profile) {
          setError('Account profile not found in database. Please contact an administrator or complete registration.');
          await signOut(auth);
          setCurrentUser(null);
          return false;
        }

        // Overwrite any stale local cached profile with authoritative Firestore data
        dataStore.saveUser(profile);

        if (profile.email?.toLowerCase() === 'sahana2006@gmail.com') {
          profile.displayName = profile.displayName || 'Sahana S.';
          profile.role = 'patientAttendant';
        }

        if (!profile.isActive) {
          setError('This account has been suspended by the administrator.');
          await signOut(auth);
          setCurrentUser(null);
          return false;
        }

        // Patient-only email verification gate: Admin and Provider login remains untouched
        if (isPatientAuthRole(profile.role)) {
          try {
            await reload(cred.user);
          } catch (reloadErr) {
            console.warn('[CareBridge Auth] Failed to reload patient user during login:', reloadErr);
          }
          const refreshedUser = auth.currentUser || cred.user;
          setFirebaseUser(refreshedUser);

          if (!refreshedUser.emailVerified) {
            setCurrentUser(null);
            setPendingVerificationUser(profile);
            setVerificationContext('login');
            setError(null);
            return false;
          }
        }

        try {
          await syncProviderDirectory(profile);
        } catch (directoryError) {
          console.error('[CareBridge Auth] Provider directory sync failed:', directoryError);
        }

        setPendingVerificationUser(null);
        setVerificationContext(null);
        setError(null);
        setCurrentUser(profile);
        return true;
      }

      // Fallback for development if credentials are empty or Firebase not configured
      let matched = dataStore.getUsers().find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!matched && email.trim().toLowerCase() === 'admin123@gmail.com') {
        matched = {
          uid: 'a7zT89vvHCWGgUelne8dVUgFl3k2',
          email: 'admin123@gmail.com',
          displayName: 'CareBridge Administrator',
          role: 'admin',
          phone: '+91 80 4000 8000',
          city: 'Hubballi',
          state: 'Karnataka',
          address: 'CareBridge Command Center, Vidyanagar, Hubballi',
          isVerified: true,
          isActive: true,
          profileComplete: true,
          createdAt: '2026-11-01T08:00:00Z',
          updatedAt: '2026-11-08T10:00:00Z'
        };
        dataStore.saveUser(matched);
      }
      if (matched) {
        if (!matched.isActive) {
          setError('This account has been suspended by administrator.');
          return false;
        }

        if (isPatientAuthRole(matched.role)) {
          const localVerification = getLocalVerificationRecord(matched.uid);
          if (localVerification && !localVerification.verified) {
            setCurrentUser(null);
            setPendingVerificationUser(matched);
            setVerificationContext('login');
            setError(null);
            return false;
          }
        }

        setPendingVerificationUser(null);
        setVerificationContext(null);
        setCurrentUser(matched);
        return true;
      }

      setError('Invalid credentials. Please verify your email and password.');
      return false;
    } catch (err: any) {
      console.error('[CareBridge Auth] Login error:', err);
      let msg = 'Failed to sign in. Please verify your credentials.';
      if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        msg = 'Invalid email address or password.';
      } else if (err.code === 'auth/too-many-requests') {
        msg = 'Too many failed login attempts. Please reset your password or try again later.';
      } else if (err.code === 'auth/user-disabled') {
        msg = 'This user account has been disabled.';
      } else if (err.message) {
        msg = err.message;
      }
      setError(msg);
      return false;
    } finally {
      authActionInProgressRef.current = false;
      setLoading(false);
    }
  };

  const signup = async (params: {
    email: string;
    pass: string;
    displayName: string;
    role: Exclude<UserRole, 'admin'>;
    phone?: string;
    city?: string;
    hospitalAffiliation?: string;
  }): Promise<SignupResult> => {
    setError(null);
    setPendingVerificationUser(null);
    setVerificationContext(null);
    setLoading(true);
    authActionInProgressRef.current = true;

    try {
      // Security check: strictly block admin role selection on public signup
      if ((params.role as string) === 'admin') {
        throw new Error('Administrative accounts cannot be registered publicly.');
      }

      const isPatientSignup = isPatientAuthRole(params.role);

      // Enforce strict password policy exclusively for patient registration
      if (isPatientSignup) {
        const passwordValidation = validatePatientPassword(params.pass);
        if (!passwordValidation.isPasswordValid) {
          const validationError =
            passwordValidation.errors[0] ||
            'Password does not satisfy patient registration security requirements.';
          setError(validationError);
          return { success: false, error: validationError };
        }
      }

      let uid = 'user-' + Date.now().toString().slice(-6);
      let createdFirebaseUser: FirebaseUser | null = null;

      if (isFirebaseConfigured && auth) {
        const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.pass);
        uid = cred.user.uid;
        createdFirebaseUser = cred.user;
        setFirebaseUser(cred.user);

        // Update display name in Firebase Auth
        try {
          await updateFirebaseProfile(cred.user, { displayName: params.displayName.trim() });
        } catch (e) {}
      }

      const isHealthcareProvider = DIRECTORY_ROLES.includes(params.role);

      const newProfile: UserProfile = {
        uid,
        email: params.email.trim(),
        displayName: params.displayName.trim(),
        role: params.role,
        phone: params.phone?.trim() || '',
        city: params.city?.trim() || 'Hubballi',
        state: 'Karnataka',
        // Providers require administrator verification before live dispatch
        isVerified: !isHealthcareProvider,
        isActive: true,
        profileComplete: true,
        hospitalAffiliation: params.hospitalAffiliation?.trim() || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Write to Firestore users collection
      if (isFirebaseConfigured && db) {
        try {
          await setDoc(doc(db, 'users', uid), newProfile);

          // Initialize provider profile if applicable
          if (params.role === 'hospital') {
            await setDoc(doc(db, 'hospitalProfiles', uid), {
              uid,
              hospitalName: params.displayName.trim(),
              registrationNumber: 'REG-' + Date.now().toString().slice(-6),
              departments: ['Emergency Trauma', 'General Medicine'],
              totalBeds: 50,
              availableBeds: 20,
              totalICU: 10,
              availableICU: 2,
              totalVentilators: 5,
              availableVentilators: 1,
              contactNumber: params.phone?.trim() || '+91 800 000 0000',
              operatingHours: '24/7',
              city: params.city?.trim() || 'Hubballi',
              state: 'Karnataka',
              address: 'Medical Facility Address',
              isVerified: false,
              lastUpdated: new Date().toISOString()
            });
          } else if (params.role === 'bloodBank') {
            await setDoc(doc(db, 'bloodBankProfiles', uid), {
              uid,
              bankName: params.displayName.trim(),
              registrationNumber: 'BB-' + Date.now().toString().slice(-6),
              inventory: { 'A+': 18, 'A-': 5, 'B+': 24, 'B-': 3, 'AB+': 9, 'AB-': 2, 'O+': 31, 'O-': 6 },
              contactNumber: params.phone?.trim() || '+91 800 000 0000',
              operatingHours: '24/7',
              city: params.city?.trim() || 'Hubballi',
              state: 'Karnataka',
              address: 'Blood Bank Center Address',
              isVerified: false,
              lastUpdated: new Date().toISOString()
            });
          } else if (params.role === 'oxygenProvider' || (params.role as any) === 'oxygenDepot') {
            await setDoc(doc(db, 'oxygenProfiles', uid), {
              uid,
              providerName: params.displayName.trim(),
              registrationNumber: 'OXY-' + Date.now().toString().slice(-6),
              cylindersAvailable: 35,
              cylindersTotal: 100,
              concentratorsAvailable: 8,
              concentratorsTotal: 25,
              contactNumber: params.phone?.trim() || '+91 800 000 0000',
              city: params.city?.trim() || 'Hubballi',
              state: 'Karnataka',
              address: 'Oxygen Depot Address',
              isVerified: false,
              lastUpdated: new Date().toISOString()
            });
          } else if (params.role === 'ambulanceProvider') {
            await setDoc(doc(db, 'ambulanceProfiles', uid), {
              uid,
              providerName: params.displayName.trim(),
              registrationNumber: 'AMB-' + Date.now().toString().slice(-6),
              vehicles: [
                { vehicleId: 'KA-25-EM-' + Math.floor(1000 + Math.random() * 9000), vehicleType: 'ALS Ambulance', driverName: 'Fleet Operator', driverPhone: params.phone?.trim() || '+91 98452 11081', isAvailable: true, currentStatus: 'idle' }
              ],
              contactNumber: params.phone?.trim() || '+91 800 000 0000',
              city: params.city?.trim() || 'Hubballi',
              state: 'Karnataka',
              address: 'Ambulance Station Address',
              isVerified: false,
              lastUpdated: new Date().toISOString()
            });
          }
          await syncProviderDirectory(newProfile);
        } catch (err) {
          console.error('[CareBridge Auth] Firestore profile write failed:', err);
          throw err;
        }
      }

      dataStore.saveUser(newProfile);
      if (params.role === 'hospital') dataStore.getHospitalProfile(uid);
      if (params.role === 'bloodBank') dataStore.getBloodBankProfile(uid);
      if (params.role === 'oxygenProvider' || (params.role as any) === 'oxygenDepot') dataStore.getOxygenProfile(uid);
      if (params.role === 'ambulanceProvider') dataStore.getAmbulanceProfile(uid);

      // Patient-only email verification: automatically dispatch Firebase verification email
      // and hold patient dashboard access until email verification is completed
      if (isPatientSignup) {
        let verificationEmailSent = true;
        if (isFirebaseConfigured && createdFirebaseUser) {
          try {
            await sendVerificationEmailWithFallback(createdFirebaseUser);
          } catch (verificationErr) {
            verificationEmailSent = false;
            console.warn('[CareBridge Auth] Automatic patient verification email dispatch failed:', verificationErr);
          }
        } else {
          setLocalVerificationRecord(uid, {
            email: newProfile.email,
            verified: false,
            sentAt: new Date().toISOString()
          });
        }

        setCurrentUser(null);
        setPendingVerificationUser(newProfile);
        setVerificationContext('registration');
        setError(null);
        return {
          success: true,
          requiresEmailVerification: true,
          verificationEmailSent
        };
      }

      // Provider registration continues directly to provider dashboard unchanged
      setCurrentUser(newProfile);
      return { success: true };
    } catch (err: any) {
      console.error('[CareBridge Auth] Signup error:', err);
      let msg = 'Failed to create account.';
      if (err.code === 'auth/email-already-in-use') {
        msg = 'An account with this email address already exists. Please sign in instead.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Password should be at least 6 characters.';
      } else if (err.code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      } else if (err.message) {
        msg = err.message;
      }
      setError(msg);
      return { success: false, error: msg };
    } finally {
      authActionInProgressRef.current = false;
      setLoading(false);
    }
  };

  const resetPassword = async (email: string): Promise<{ success: boolean; error?: string }> => {
    try {
      if (!email.trim()) {
        return { success: false, error: 'Please enter your registered email address.' };
      }
      if (isFirebaseConfigured && auth) {
        await sendPasswordResetEmail(auth, email.trim());
        return { success: true };
      }
      // Demo simulated reset
      return { success: true };
    } catch (err: any) {
      console.error('[CareBridge Auth] Password reset error:', err);
      let msg = 'Failed to send reset email.';
      if (err.code === 'auth/user-not-found') {
        msg = 'No account found with this email address.';
      } else if (err.code === 'auth/invalid-email') {
        msg = 'Invalid email address format.';
      } else if (err.message) {
        msg = err.message;
      }
      return { success: false, error: msg };
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      if (isFirebaseConfigured && auth) {
        await signOut(auth);
      }
      setCurrentUser(null);
      setPendingVerificationUser(null);
      setVerificationContext(null);
      setFirebaseUser(null);
      setError(null);
    } catch (e) {
      console.error('[CareBridge Auth] Logout error:', e);
    } finally {
      setLoading(false);
    }
  };

  const clearPendingVerification = async () => {
    await logout();
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!currentUser) return;
    // Security check: strictly block role tampering via profile update
    const { role: _ignoredRole, ...allowedUpdates } = updates;
    const updated: UserProfile = {
      ...currentUser,
      ...allowedUpdates,
      updatedAt: new Date().toISOString()
    };
    setCurrentUser(updated);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'users', currentUser.uid), updated, { merge: true });
        await syncProviderDirectory(updated);
      } catch (e) {
        console.error('[CareBridge Auth] Profile update failed:', e);
      }
    }
    dataStore.saveUser(updated);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        firebaseUser,
        pendingVerificationUser,
        needsEmailVerification: Boolean(pendingVerificationUser && !currentUser),
        verificationContext,
        activeRole: currentUser?.role || null,
        isAuthenticated: Boolean(currentUser),
        loading,
        error,
        login,
        signup,
        resendVerificationEmail,
        checkEmailVerificationStatus,
        clearPendingVerification,
        completeLocalEmailVerification,
        resetPassword,
        logout,
        updateProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};


export const defaultAuthContext: AuthContextType = {
  currentUser: null,
  firebaseUser: null,
  pendingVerificationUser: null,
  needsEmailVerification: false,
  verificationContext: null,
  activeRole: null,
  isAuthenticated: false,
  loading: false,
  error: null,
  login: async () => false,
  signup: async () => ({ success: false, error: 'AuthProvider not initialized' }),
  resendVerificationEmail: async () => ({ success: false, error: 'AuthProvider not initialized' }),
  checkEmailVerificationStatus: async () => ({ verified: false, error: 'AuthProvider not initialized' }),
  clearPendingVerification: async () => {},
  completeLocalEmailVerification: async () => false,
  resetPassword: async () => ({ success: false, error: 'AuthProvider not initialized' }),
  logout: async () => {},
  updateProfile: async () => {},
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return defaultAuthContext;
  }
  return ctx;
};
