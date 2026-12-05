import type { UserRole } from '../types';

/**
 * Patient-side roles that access the patient dashboard and are subject to
 * patient registration password validation and Firebase email verification.
 * Admin and healthcare provider roles are intentionally excluded.
 */
export const PATIENT_AUTH_ROLES: ReadonlyArray<UserRole> = [
  'patient',
  'patientAttendant',
  'patient_attendant',
  'attendant',
];

export const isPatientAuthRole = (role?: UserRole | string | null): boolean =>
  Boolean(role && PATIENT_AUTH_ROLES.includes(role as UserRole));

export const PATIENT_PASSWORD_MIN_LENGTH = 8;
export const PATIENT_PASSWORD_MAX_LENGTH = 12;

export interface PatientPasswordCheck {
  id:
    | 'length'
    | 'lowercase'
    | 'uppercase'
    | 'special'
    | 'noSpaces'
    | 'confirmMatch';
  label: string;
  passed: boolean;
}

export interface PatientPasswordValidationResult {
  isValid: boolean;
  isPasswordValid: boolean;
  rules: {
    hasValidLength: boolean;
    hasLowercase: boolean;
    hasUppercase: boolean;
    hasSpecialChar: boolean;
    hasNoSpaces: boolean;
    passwordsMatch: boolean;
  };
  checks: PatientPasswordCheck[];
  errors: string[];
}

/**
 * Validates a patient registration password against the strict patient password policy:
 * - Minimum 8 characters and maximum 12 characters
 * - At least one lowercase letter (a-z)
 * - At least one uppercase letter (A-Z)
 * - At least one special character (e.g., @, #, $, %, !)
 * - No spaces allowed
 * - Confirm Password must match Password
 */
export function validatePatientPassword(
  password: string,
  confirmPassword?: string
): PatientPasswordValidationResult {
  const value = password ?? '';
  const hasMinLength = value.length >= PATIENT_PASSWORD_MIN_LENGTH;
  const hasMaxLength = value.length <= PATIENT_PASSWORD_MAX_LENGTH;
  const hasValidLength = hasMinLength && hasMaxLength;
  const hasLowercase = /[a-z]/.test(value);
  const hasUppercase = /[A-Z]/.test(value);
  const hasSpecialChar = /[^A-Za-z0-9\s]/.test(value);
  const hasNoSpaces = value.length > 0 && !/\s/.test(value);

  const includeConfirmCheck = confirmPassword !== undefined;
  const passwordsMatch = includeConfirmCheck
    ? value.length > 0 && value === confirmPassword
    : true;

  const isPasswordValid =
    hasValidLength &&
    hasLowercase &&
    hasUppercase &&
    hasSpecialChar &&
    hasNoSpaces;

  const isValid = isPasswordValid && passwordsMatch;

  const checks: PatientPasswordCheck[] = [
    {
      id: 'length',
      label: `8 to 12 characters (${value.length}/${PATIENT_PASSWORD_MAX_LENGTH})`,
      passed: hasValidLength,
    },
    {
      id: 'lowercase',
      label: 'At least one lowercase letter (a–z)',
      passed: hasLowercase,
    },
    {
      id: 'uppercase',
      label: 'At least one uppercase letter (A–Z)',
      passed: hasUppercase,
    },
    {
      id: 'special',
      label: 'At least one special character (e.g. @, #, $, %, !)',
      passed: hasSpecialChar,
    },
    {
      id: 'noSpaces',
      label: 'No spaces allowed',
      passed: hasNoSpaces,
    },
  ];

  if (includeConfirmCheck) {
    checks.push({
      id: 'confirmMatch',
      label: 'Confirm Password matches Password',
      passed: passwordsMatch,
    });
  }

  const errors: string[] = [];
  if (!hasMinLength) {
    errors.push(`Password must be at least ${PATIENT_PASSWORD_MIN_LENGTH} characters long.`);
  } else if (!hasMaxLength) {
    errors.push(`Password must not exceed ${PATIENT_PASSWORD_MAX_LENGTH} characters.`);
  }
  if (!hasLowercase) {
    errors.push('Password must include at least one lowercase letter (a–z).');
  }
  if (!hasUppercase) {
    errors.push('Password must include at least one uppercase letter (A–Z).');
  }
  if (!hasSpecialChar) {
    errors.push('Password must include at least one special character (e.g. @, #, $, %, !).');
  }
  if (/\s/.test(value)) {
    errors.push('Password must not contain spaces.');
  }
  if (includeConfirmCheck && !passwordsMatch) {
    errors.push('Confirm Password must match Password.');
  }

  return {
    isValid,
    isPasswordValid,
    rules: {
      hasValidLength,
      hasLowercase,
      hasUppercase,
      hasSpecialChar,
      hasNoSpaces,
      passwordsMatch,
    },
    checks,
    errors,
  };
}
