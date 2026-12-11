/**
 * CareBridge Patient Registration Password Validation & Email Verification Test Suite
 *
 * Verifies:
 * 1. Patient-only role classification (patient & patientAttendant included; Admin & Providers excluded)
 * 2. Password length boundaries (min 8, max 12; rejects 7 and 13)
 * 3. Password character rules (lowercase, uppercase, special char, no spaces)
 * 4. Confirm password matching rule
 * 5. AuthContext & AuthPage implementation checks (Firebase sendEmailVerification, reload, emailVerified gating,
 *    Admin & Provider bypass, auto-check listeners, Resend & I've Verified buttons, Show/Hide password)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isPatientAuthRole,
  validatePatientPassword,
  PATIENT_PASSWORD_MIN_LENGTH,
  PATIENT_PASSWORD_MAX_LENGTH
} from '../src/utils/patientAuth';

interface TestResult {
  id: string;
  name: string;
  status: 'PASS' | 'FAIL';
  details: string;
}

const results: TestResult[] = [];

function runTest(id: string, name: string, fn: () => string) {
  try {
    const details = fn();
    results.push({ id, name, status: 'PASS', details });
    console.log(`[PASS] ${id}: ${name} - ${details}`);
  } catch (err: any) {
    results.push({ id, name, status: 'FAIL', details: err?.message || String(err) });
    console.error(`[FAIL] ${id}: ${name} - ${err?.message || String(err)}`);
  }
}

console.log('====================================================');
console.log('PATIENT EMAIL VERIFICATION & PASSWORD VALIDATION SUITE');
console.log('====================================================\n');

runTest('PV-1', 'Role scoping includes only patient roles', () => {
  assert.equal(isPatientAuthRole('patient'), true);
  assert.equal(isPatientAuthRole('patientAttendant'), true);
  assert.equal(isPatientAuthRole('patient_attendant'), true);
  assert.equal(isPatientAuthRole('attendant'), true);

  // Admin and Provider roles must remain completely excluded
  assert.equal(isPatientAuthRole('admin'), false);
  assert.equal(isPatientAuthRole('hospital'), false);
  assert.equal(isPatientAuthRole('bloodBank'), false);
  assert.equal(isPatientAuthRole('oxygenProvider'), false);
  assert.equal(isPatientAuthRole('ambulanceProvider'), false);
  assert.equal(isPatientAuthRole('doctor'), false);
  assert.equal(isPatientAuthRole(null), false);
  assert.equal(isPatientAuthRole(undefined), false);

  return 'Patient roles matched; Admin and all 5 provider roles excluded.';
});

runTest('PV-2', 'Valid passwords at 8 and 12 characters pass all rules', () => {
  assert.equal(PATIENT_PASSWORD_MIN_LENGTH, 8);
  assert.equal(PATIENT_PASSWORD_MAX_LENGTH, 12);

  const minValid = validatePatientPassword('Care@123', 'Care@123');
  assert.equal(minValid.isValid, true);
  assert.equal(minValid.errors.length, 0);
  assert.equal(minValid.checks.every((c) => c.passed), true);

  const maxValid = validatePatientPassword('Bridge#2026!', 'Bridge#2026!');
  assert.equal(maxValid.isValid, true);
  assert.equal(maxValid.errors.length, 0);

  return 'Accepted valid 8-char ("Care@123") and 12-char ("Bridge#2026!") passwords with matching confirmation.';
});

runTest('PV-3', 'Rejects passwords shorter than 8 or longer than 12 characters', () => {
  const tooShort = validatePatientPassword('Ab1@567', 'Ab1@567');
  assert.equal(tooShort.isValid, false);
  assert.equal(tooShort.rules.hasValidLength, false);

  const tooLong = validatePatientPassword('Ab1@567890123', 'Ab1@567890123');
  assert.equal(tooLong.isValid, false);
  assert.equal(tooLong.rules.hasValidLength, false);

  return 'Rejected 7-char and 13-char passwords cleanly.';
});

runTest('PV-4', 'Enforces lowercase, uppercase, special character, and no spaces', () => {
  const noLower = validatePatientPassword('CARE@1234', 'CARE@1234');
  assert.equal(noLower.isValid, false);
  assert.equal(noLower.rules.hasLowercase, false);

  const noUpper = validatePatientPassword('care@1234', 'care@1234');
  assert.equal(noUpper.isValid, false);
  assert.equal(noUpper.rules.hasUppercase, false);

  const noSpecial = validatePatientPassword('Care12345', 'Care12345');
  assert.equal(noSpecial.isValid, false);
  assert.equal(noSpecial.rules.hasSpecialChar, false);

  const withSpace = validatePatientPassword('Care @123', 'Care @123');
  assert.equal(withSpace.isValid, false);
  assert.equal(withSpace.rules.hasNoSpaces, false);

  const spaceNotSpecial = validatePatientPassword('Care 1234', 'Care 1234');
  assert.equal(spaceNotSpecial.rules.hasSpecialChar, false);
  assert.equal(spaceNotSpecial.rules.hasNoSpaces, false);

  // Check common special characters mentioned in requirements
  for (const sym of ['@', '#', '$', '%', '!']) {
    const res = validatePatientPassword(`Care${sym}123`, `Care${sym}123`);
    assert.equal(res.isValid, true, `Expected symbol ${sym} to satisfy special char rule`);
  }

  return 'All character-class and no-space rules strictly enforced.';
});

runTest('PV-5', 'Enforces Confirm Password match and rejects empty input', () => {
  const mismatch = validatePatientPassword('Care@123', 'Care@124');
  assert.equal(mismatch.isPasswordValid, true);
  assert.equal(mismatch.rules.passwordsMatch, false);
  assert.equal(mismatch.isValid, false);

  const empty = validatePatientPassword('', '');
  assert.equal(empty.isValid, false);
  assert.equal(empty.rules.hasNoSpaces, false);
  assert.equal(empty.rules.passwordsMatch, false);

  return 'Mismatched and empty confirm passwords rejected.';
});

runTest('PV-6', 'AuthContext uses Firebase sendEmailVerification + reload + patient-only gating', () => {
  const authContextPath = path.resolve(process.cwd(), 'src/context/AuthContext.tsx');
  const src = fs.readFileSync(authContextPath, 'utf8');

  assert.ok(src.includes('sendEmailVerification'), 'AuthContext must use Firebase sendEmailVerification');
  assert.ok(src.includes('reload'), 'AuthContext must use Firebase reload() to refresh emailVerified');
  assert.ok(src.includes('isPatientAuthRole(profile.role)'), 'Login/auth state must gate only patient roles');
  assert.ok(src.includes('isPatientAuthRole(params.role)'), 'Signup must apply patient verification/password checks only to patient roles');
  assert.ok(src.includes('visibilitychange'), 'AuthContext must auto-check verification status on visibility change');
  assert.ok(src.includes("addEventListener('focus'"), 'AuthContext must auto-check verification status on window focus');
  assert.ok(src.includes('setInterval'), 'AuthContext must periodically check verification status while pending');

  return 'Firebase sendEmailVerification, reload(), patient-only gating, and automatic verification polling verified.';
});

runTest('PV-7', 'AuthPage renders patient password indicators, Show/Hide toggle, and verification actions', () => {
  const authPagePath = path.resolve(process.cwd(), 'src/components/auth/AuthPage.tsx');
  const src = fs.readFileSync(authPagePath, 'utf8');

  assert.ok(src.includes('Password requirements'), 'Patient password requirements box present');
  assert.ok(src.includes("I've Verified My Email"), "I've Verified My Email button present");
  assert.ok(src.includes('Resend Verification Email'), 'Resend Verification Email button present');
  assert.ok(src.includes('Verification Reminder'), 'Login verification reminder present');
  assert.ok(src.includes("showPassword ? 'Hide password' : 'Show password'"), 'Show/Hide Password toggle present');
  assert.ok(
    src.includes('isPatientRegistration && !patientPasswordValidation.isValid'),
    'Submit disabled/blocked when patient password requirements are unmet'
  );

  return 'AuthPage UI controls and patient-only guards verified.';
});

runTest('PV-8', 'App.tsx blocks dashboard rendering when needsEmailVerification is true', () => {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const src = fs.readFileSync(appPath, 'utf8');

  assert.ok(
    src.includes("currentScreen === 'dashboard' && currentUser && !needsEmailVerification"),
    'Dashboard screen gated on verified currentUser and !needsEmailVerification'
  );

  return 'App.tsx dashboard guard confirmed.';
});

console.log('\n====================================================');
const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
console.log(`SUMMARY: TOTAL ${results.length} | PASS ${passed} | FAIL ${failed}`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
