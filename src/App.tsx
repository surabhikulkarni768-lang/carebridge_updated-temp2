/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { app, auth, db } from './config/firebase';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Header } from './components/common/Header';
import { LandingPage } from './components/landing/LandingPage';
import { AuthPage } from './components/auth/AuthPage';
import { HospitalDashboard } from './components/hospital/HospitalDashboard';
import { BloodBankDashboard } from './components/blood/BloodBankDashboard';
import { OxygenDashboard } from './components/oxygen/OxygenDashboard';
import { AmbulanceDashboard } from './components/ambulance/AmbulanceDashboard';
import { DoctorDashboard } from './components/doctor/DoctorDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { CaseFeedbackModal } from './components/patient/CaseFeedbackModal';
import { NearbyHospitalsMap } from './components/patient/NearbyHospitalsMap';
import {
  DEFAULT_SEARCH_RADIUS_KM,
  assessGpsAccuracy,
  formatAccuracyMeters,
  formatDistanceKm,
  mergeHospitalsWithFirestoreData,
  findNearbyHospitalsByCoordinates,
  findNearbyFirestoreResourcesByCoordinates,
  resolveManualAddressToCoordinates,
  getGoogleMapsDirectionsUrl,
  buildProvidersLookup,
  type GpsLocationReading,
  type HospitalProvider
} from './services/hospitalDirectoryService';
import {
  dataStore,
  type ResourceRequestDraft,
  fetchPatientLinksFromFirestore,
  savePatientLinkToFirestore,
  deletePatientLinkFromFirestore,
  fetchCasesForAttendantFromFirestore,
  saveCaseToFirestore,
  createEmergencyCase,
  validateEmergencyCasePayload,
  fetchRequestsForCasesFromFirestore,
  subscribePatientLinksFromFirestore,
  subscribeCasesForAttendantFromFirestore,
  subscribeFeedbackForPatientFromFirestore,
  subscribeNotificationsForUserFromFirestore,
  subscribeTripsForCasesFromFirestore,
  subscribeHospitalProfilesFromFirestore,
  subscribeBloodBankProfilesFromFirestore,
  subscribeOxygenProfilesFromFirestore,
  subscribeAmbulanceProfilesFromFirestore,
  markNotificationReadInFirestore,
  isCaseCompletedStatus
} from './services/dataService';
import type {
  PatientLink,
  ResourceRequest as DataResourceRequest,
  EmergencyCategory,
  EmergencyPriority,
  EmergencyCase as EmergencyCaseRecord,
  EmergencyCase as DomainEmergencyCase,
  CaseStatus,
  EmergencyServiceStatus,
  CaseFeedback,
  NotificationItem,
  HospitalProfile,
  BloodBankProfile,
  OxygenProfile,
  AmbulanceProfile
} from './types';
import {
  Heart,
  Activity,
  Check,
  Search,
  MapPin,
  Lock,
  User,
  Users,
  UserPlus,
  Trash2,
  X,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  FileText,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  Phone,
  Clock,
  Copy,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Eye,
  Home,
  CheckCheck,
  Building2,
  Bell,
  History,
  Settings,
  Layers,
  PlusCircle,
  Stethoscope,
  Droplet,
  Wind,
  Navigation,
  Star,
  MessageSquare,
  Database,
  Bed,
  HeartPulse,
  Truck,
  Crosshair
} from 'lucide-react';

// ==========================================
// 1. REUSABLE CUSTOM MEDICAL ILLUSTRATION ICONS
// Designed to match the exact illustrations in the approved screenshots
// ==========================================

// CareBridge Official Logo Icon
function CareBridgeLogoIcon({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="18" r="6" fill="#0E7490" />
      <circle cx="32" cy="18" r="6" fill="#0284C7" />
      <circle cx="24" cy="11" r="5" fill="#00707E" />
      <path
        d="M10 36C10 29.3726 15.3726 24 22 24H26C32.6274 24 38 29.3726 38 36C38 37.1046 37.1046 38 36 38H12C10.8954 38 10 37.1046 10 36Z"
        fill="#0F4C81"
      />
      <path
        d="M17 38C17 34.134 20.134 31 24 31C27.866 31 31 34.134 31 38"
        stroke="#E0F2FE"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Icon: Hospital Beds (Patient lying down with IV drip)
function HospitalBedIcon({ isSelected = false }: { isSelected?: boolean }) {
  const primary = isSelected ? '#FFFFFF' : '#00707E';
  const secondary = isSelected ? '#BAE6FD' : '#38BDF8';
  return (
    <svg viewBox="0 0 80 60" fill="none" className="w-16 h-12" xmlns="http://www.w3.org/2000/svg">
      {/* Bed frame */}
      <rect x="18" y="32" width="54" height="6" rx="2" fill={primary} />
      <rect x="16" y="24" width="4" height="24" rx="2" fill={primary} />
      <rect x="70" y="28" width="4" height="20" rx="2" fill={primary} />
      {/* Mattress */}
      <rect x="20" y="27" width="50" height="6" rx="2" fill={secondary} />
      {/* Patient */}
      <circle cx="30" cy="22" r="4.5" fill="#FBBF24" />
      <path d="M26 26.5C28 26 34 26 36 27C38 28 46 29 50 29" stroke={primary} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M35 29C35 29 44 28 58 29" fill="#10B981" />
      {/* IV Drip stand */}
      <path d="M10 12V48M7 12H13M10 15V18" stroke={primary} strokeWidth="2" strokeLinecap="round" />
      <rect x="8" y="16" width="4" height="7" rx="1.5" fill="#EF4444" />
      <path d="M10 23C10 26 15 28 26 27" stroke={secondary} strokeWidth="1.5" strokeDasharray="2 2" />
    </svg>
  );
}

// Icon: ICU Facilities (Monitor with waveform & IV pump and bed)
function IcuFacilityIcon({ isSelected = false }: { isSelected?: boolean }) {
  const primary = isSelected ? '#FFFFFF' : '#00707E';
  const secondary = isSelected ? '#BAE6FD' : '#38BDF8';
  return (
    <svg viewBox="0 0 80 60" fill="none" className="w-16 h-12" xmlns="http://www.w3.org/2000/svg">
      {/* Bed */}
      <rect x="18" y="34" width="54" height="5" rx="2" fill={primary} />
      <rect x="16" y="28" width="4" height="18" rx="2" fill={primary} />
      <rect x="70" y="30" width="4" height="16" rx="2" fill={primary} />
      <rect x="20" y="30" width="49" height="5" rx="2" fill={secondary} />
      {/* Patient pillow & inclined bed */}
      <path d="M20 30L32 23H40" stroke={primary} strokeWidth="3" strokeLinecap="round" />
      {/* ICU Vital Sign Monitor */}
      <rect x="18" y="6" width="22" height="15" rx="2" fill={primary} />
      <rect x="20" y="8" width="18" height="11" rx="1" fill="#042F2E" />
      <path d="M22 13.5H25L26.5 10L28.5 16.5L30.5 12L32 13.5H36" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M29 21V28" stroke={primary} strokeWidth="2" />
      {/* Infusion Pumps Pole */}
      <path d="M60 8V34" stroke={primary} strokeWidth="2" />
      <rect x="56" y="11" width="8" height="6" rx="1" fill={secondary} />
      <rect x="56" y="19" width="8" height="6" rx="1" fill={secondary} />
    </svg>
  );
}

// Icon: Blood Component (Red blood droplet with white medical cross)
function BloodDropIcon({ isSelected = false }: { isSelected?: boolean }) {
  return (
    <svg viewBox="0 0 60 60" fill="none" className="w-14 h-12" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M30 6C30 6 12 24 12 36C12 45.9411 20.0589 54 30 54C39.9411 54 48 45.9411 48 36C48 24 30 6 30 6Z"
        fill="#DC2626"
      />
      <path
        d="M26 24C26 24 17 33 17 39C17 41.5 18 44 20 46"
        stroke="#FCA5A5"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* White cross */}
      <rect x="27.5" y="30" width="5" height="15" rx="1.5" fill="#FFFFFF" />
      <rect x="22.5" y="35" width="15" height="5" rx="1.5" fill="#FFFFFF" />
    </svg>
  );
}

// Icon: Oxygen Tank (Green cylinder with pressure gauge, tubing, and cross)
function OxygenTankIcon({ isSelected = false }: { isSelected?: boolean }) {
  return (
    <svg viewBox="0 0 60 60" fill="none" className="w-14 h-12" xmlns="http://www.w3.org/2000/svg">
      {/* Cylinder body */}
      <rect x="22" y="18" width="18" height="34" rx="9" fill="#10B981" />
      <rect x="24" y="20" width="14" height="30" rx="7" fill="#059669" />
      {/* Cap & neck */}
      <rect x="27" y="11" width="8" height="8" rx="2" fill="#64748B" />
      <rect x="29" y="8" width="4" height="4" fill="#475569" />
      {/* Pressure gauge */}
      <circle cx="38" cy="13" r="4.5" fill="#F8FAFC" stroke="#475569" strokeWidth="1.5" />
      <path d="M38 13L39.5 11.5" stroke="#DC2626" strokeWidth="1.2" strokeLinecap="round" />
      {/* White cross badge */}
      <rect x="29" y="29" width="4" height="12" rx="1" fill="#FFFFFF" />
      <rect x="25" y="33" width="12" height="4" rx="1" fill="#FFFFFF" />
      {/* Tubing */}
      <path d="M42 14C47 16 48 23 45 28" stroke="#38BDF8" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

// Icon: Ambulance Vehicle (Clean emergency van with red cross and beacon)
function AmbulanceVehicleIcon({ isSelected = false }: { isSelected?: boolean }) {
  return (
    <svg viewBox="0 0 80 50" fill="none" className="w-18 h-12" xmlns="http://www.w3.org/2000/svg">
      {/* Body */}
      <path
        d="M12 34V16C12 14.8954 12.8954 14 14 14H52V34H12Z"
        fill="#FFFFFF"
        stroke="#334155"
        strokeWidth="2"
      />
      {/* Cabin */}
      <path
        d="M52 18H62C63.5 18 67 21 69 24L71 30C71.5 31.5 71 34 69 34H52V18Z"
        fill="#FFFFFF"
        stroke="#334155"
        strokeWidth="2"
      />
      {/* Windshield */}
      <path d="M54 20H61C62.5 20 64.5 22 66 25L67 28H54V20Z" fill="#38BDF8" />
      {/* Stripe */}
      <rect x="12" y="27" width="40" height="4" fill="#DC2626" />
      {/* Red cross on side */}
      <rect x="28" y="17" width="4" height="10" fill="#DC2626" />
      <rect x="25" y="20" width="10" height="4" fill="#DC2626" />
      {/* Emergency roof beacon */}
      <rect x="36" y="11" width="8" height="3" rx="1.5" fill="#EF4444" />
      {/* Wheels */}
      <circle cx="24" cy="35" r="6" fill="#1E293B" />
      <circle cx="24" cy="35" r="2.5" fill="#94A3B8" />
      <circle cx="58" cy="35" r="6" fill="#1E293B" />
      <circle cx="58" cy="35" r="2.5" fill="#94A3B8" />
    </svg>
  );
}

// Icon: Doctor Assistance (Physician with emergency stethoscope)
function DoctorAssistanceIcon({ isSelected = false }: { isSelected?: boolean }) {
  const primary = isSelected ? '#FFFFFF' : '#00707E';
  const secondary = isSelected ? '#BAE6FD' : '#38BDF8';
  return (
    <svg viewBox="0 0 60 60" fill="none" className="w-14 h-12" xmlns="http://www.w3.org/2000/svg">
      <circle cx="30" cy="18" r="8" fill={primary} />
      <path d="M16 48C16 38 22 34 30 34C38 34 44 38 44 48" fill={secondary} />
      <path d="M24 28V36C24 39.3 26.7 42 30 42C33.3 42 36 39.3 36 36V28" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="30" cy="44" r="3" fill="#DC2626" />
    </svg>
  );
}

// Stethoscope illustration for Login Card
function StethoscopeIllustration() {
  return (
    <div className="relative w-16 h-16 flex items-center justify-center">
      <svg viewBox="0 0 64 64" fill="none" className="w-16 h-16" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="32" r="26" fill="#E0F2FE" />
        {/* Stethoscope tube */}
        <path
          d="M23 16V28C23 34 28 38 34 38C40 38 45 34 45 28V16"
          stroke="#00707E"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path d="M34 38V44C34 47 37 49 40 47L43 45" stroke="#00707E" strokeWidth="3" strokeLinecap="round" />
        <circle cx="45" cy="44" r="4.5" fill="#0F4C81" stroke="#BAE6FD" strokeWidth="1.5" />
        {/* Red cross heart */}
        <circle cx="47" cy="18" r="8" fill="#EF4444" />
        <rect x="45.5" y="13" width="3" height="10" rx="1" fill="white" />
        <rect x="42" y="16.5" width="10" height="3" rx="1" fill="white" />
        <circle cx="21" cy="16" r="2.5" fill="#0F4C81" />
      </svg>
    </div>
  );
}

// Medical Clipboard illustration for Register Card
function MedicalClipboardIllustration() {
  return (
    <div className="relative w-16 h-16 flex items-center justify-center">
      <svg viewBox="0 0 64 64" fill="none" className="w-16 h-16" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="32" r="26" fill="#E6F4F6" />
        {/* Clipboard */}
        <rect x="18" y="14" width="28" height="36" rx="4" fill="#FFFFFF" stroke="#00707E" strokeWidth="2.5" />
        <rect x="25" y="11" width="14" height="6" rx="2" fill="#0F4C81" />
        {/* Lines */}
        <line x1="24" y1="26" x2="38" y2="26" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
        <line x1="24" y1="32" x2="40" y2="32" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
        <line x1="24" y1="38" x2="34" y2="38" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
        {/* Heart badge with pulse */}
        <circle cx="44" cy="42" r="9" fill="#DC2626" />
        <path
          d="M39 42H41.5L42.5 39.5L44.5 44.5L46 41L47 42H49"
          stroke="white"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

// ==========================================
// 2. MAIN APPLICATION COMPONENT
// ==========================================

export interface ResourceStatusItem {
  resource: string;
  status: string;
  code?: 'pending' | 'dispatched' | 'reserved' | 'in-review' | 'completed' | string;
  detail: string;
  updatedAt?: string;
}

export interface EmergencyCase {
  caseId: string;
  patientUid?: string;
  patientId?: string;
  requesterUid?: string;
  requesterRole?: string;
  createdBy?: 'patient' | 'attendant';
  attendantUid?: string;
  status: 'Active' | 'Dispatched' | 'Under Review' | 'Completed' | 'Submitted' | 'Accepted' | 'Rejected' | 'In Progress' | 'Cancelled' | 'REQUESTED' | string;
  createdAt: string;
  dateStr: string;
  patientName: string;
  patientAge: string;
  patientGender: string;
  patientBloodGroup: string;
  patientPhone?: string;
  patientCondition: string;
  conditionSummary?: string;
  urgencyLevel?: 'immediate' | 'emergency' | 'urgent' | 'semi-urgent';
  priority?: 'Critical' | 'High' | 'Medium' | 'Low';
  category?: string;
  requiredServices?: string[];
  resourcesNeeded?: string[];
  attendantName: string;
  attendantRelation: string;
  attendantPhone: string;
  incidentAddress: string;
  location?: {
    address: string;
    city?: string;
    state?: string;
    landmark?: string;
    coordinates?: {
      lat: number;
      lng: number;
    };
  };
  triagePriority: 'immediate' | 'emergency' | 'urgent' | 'semi-urgent';
  emergencyDescription: string;
  contactPerson?: string;
  contactPhone?: string;
  notes?: string;
  providerName: string;
  providerDetails: string;
  providerRating: string;
  resourcesList: string[];
  individualStatuses: ResourceStatusItem[];
  rejectionReason?: string;
  assignedHospitalUid?: string;
  assignedHospitalName?: string;
  assignedAmbulanceUid?: string;
  assignedAmbulanceName?: string;
  assignedBloodBankUid?: string;
  assignedBloodBankName?: string;
  assignedOxygenUid?: string;
  assignedOxygenName?: string;
  updatedAt?: string;
  serviceStatuses?: Record<string, any>;
  quotas?: any;
}

const normalizeTriagePriority = (priority?: string): EmergencyCase['triagePriority'] => {
  switch (priority) {
    case 'immediate':
    case 'emergency':
    case 'urgent':
    case 'semi-urgent':
      return priority;
    default:
      return 'urgent';
  }
};

function CareBridgeApp() {
  const {
    currentUser,
    activeRole,
    loading,
    logout,
    needsEmailVerification,
    pendingVerificationUser,
    clearPendingVerification
  } = useAuth();

  // Navigation: 'landing' | 'login' | 'signup' | 'forgot' | 'selection' | 'case-details' | 'case-confirmation' | 'dashboard'
  const [currentScreen, setCurrentScreen] = useState<'landing' | 'login' | 'signup' | 'forgot' | 'selection' | 'case-details' | 'case-confirmation' | 'dashboard'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('emailVerified') === '1') {
        return 'login';
      }
    }
    return 'landing';
  });

  // Returning user session restoration & patient email verification guard:
  useEffect(() => {
    if (!loading) {
      if (currentUser) {
        // Authenticated (and email-verified for patients) user -> show role dashboard
        if (currentScreen === 'landing' || currentScreen === 'login' || currentScreen === 'signup' || currentScreen === 'forgot') {
          setCurrentScreen('dashboard');
        }
      } else if (needsEmailVerification) {
        // Unverified patient cannot access patient dashboard or authenticated emergency screens
        if (
          currentScreen === 'dashboard' ||
          currentScreen === 'selection' ||
          currentScreen === 'case-details' ||
          currentScreen === 'case-confirmation'
        ) {
          setCurrentScreen('login');
        }
      } else {
        // Unauthenticated visitor: if attempting to view a dashboard, redirect to landing
        if (currentScreen === 'dashboard') {
          setCurrentScreen('landing');
        }
      }
    }
  }, [currentUser, needsEmailVerification, loading]);

  // Task 2 verification: confirm Firebase module initialization in dev/runtime
  useEffect(() => {
    if (app && db && auth) {
      console.log('[CareBridge App] Firebase module successfully connected:', {
        appName: app.name,
        authReady: Boolean(auth),
        firestoreReady: Boolean(db),
      });
    }
  }, []);

  // Screen B (Selection) State - hydrated from localStorage if available
  const [selectedResources, setSelectedResources] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('carebridge_selected_resources');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      // fallback
    }
    return { beds: true, icu: true, blood: true, oxygen: true, ambulance: true };
  });

  const [searchLocation, setSearchLocation] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('carebridge_location');
      if (saved) return saved;
    } catch (e) {}
    return 'Hubballi, Karnataka, India';
  });

  const [selectedProviderId, setSelectedProviderId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('carebridge_provider_id');
      if (saved) return saved;
    } catch (e) {}
    return 'prov-01';
  });

  // Toggle resource in Screen B and persist
  const toggleResource = (key: string) => {
    setSelectedResources((prev) => {
      const updated = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('carebridge_selected_resources', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };

  const handleSelectProvider = (id: string) => {
    setSelectedProviderId(id);
    try {
      localStorage.setItem('carebridge_provider_id', id);
    } catch (e) {}
  };

  const handleUpdateLocation = (loc: string) => {
    setSearchLocation(loc);
    try {
      localStorage.setItem('carebridge_location', loc);
    } catch (e) {}
  };

  // Screen C (Emergency Case Details) Form State
  const [patientName, setPatientName] = useState('');
  const [patientId, setPatientId] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState('Male');
  const [patientBloodGroup, setPatientBloodGroup] = useState('Unknown');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientCondition, setPatientCondition] = useState('');
  const [attendantName, setAttendantName] = useState('');
  const [attendantRelation, setAttendantRelation] = useState('Attendant');
  const [attendantPhone, setAttendantPhone] = useState('');
  const [attendantConsentFingerprint, setAttendantConsentFingerprint] = useState<string | null>(null);
  const [incidentAddress, setIncidentAddress] = useState('Hubballi, Karnataka');
  const [triagePriority, setTriagePriority] = useState<'immediate' | 'emergency' | 'urgent' | 'semi-urgent'>('immediate');
  const [emergencyPriority, setEmergencyPriority] = useState<'Critical' | 'High' | 'Medium' | 'Low'>('Critical');
  const [emergencyCategory, setEmergencyCategory] = useState<EmergencyCategory>('Cardiac emergency');
  const [bloodUnitsRequired, setBloodUnitsRequired] = useState('2');
  const [oxygenTypeRequired, setOxygenTypeRequired] = useState<'cylinder' | 'concentrator' | 'both'>('cylinder');
  const [oxygenQuantityRequired, setOxygenQuantityRequired] = useState('2');
  const [ambulanceTypeRequired, setAmbulanceTypeRequired] = useState<'ALS' | 'BLS' | 'Patient Transport'>('ALS');
  const [doctorTypeRequired, setDoctorTypeRequired] = useState('Emergency Physician');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [emergencyDescription, setEmergencyDescription] = useState('');
  const [isSubmittingEmergency, setIsSubmittingEmergency] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationPermissionStatus, setLocationPermissionStatus] = useState<'idle' | 'prompted' | 'granted' | 'denied'>('idle');

  // Linked Patients State for Attendants
  const [linkedPatients, setLinkedPatients] = useState<PatientLink[]>([]);
  const [selectedLinkedPatientId, setSelectedLinkedPatientId] = useState<string>('');
  const [isLinkPatientModalOpen, setIsLinkPatientModalOpen] = useState(false);

  // New Patient Link Form Fields
  const [newPatientName, setNewPatientName] = useState('');
  const [newPatientRelation, setNewPatientRelation] = useState('Parent');
  const [newPatientAge, setNewPatientAge] = useState('');
  const [newPatientGender, setNewPatientGender] = useState('Male');
  const [newPatientBloodGroup, setNewPatientBloodGroup] = useState('Unknown');
  const [newPatientPhone, setNewPatientPhone] = useState('');
  const [newPatientNotes, setNewPatientNotes] = useState('');
  const [newPatientUid, setNewPatientUid] = useState('');
  const [newPatientConsent, setNewPatientConsent] = useState(true);
  const [linkPatientErrors, setLinkPatientErrors] = useState<Record<string, string>>({});
  const [isLinkingSubmitting, setIsLinkingSubmitting] = useState(false);
  const [linkingSuccessMsg, setLinkingSuccessMsg] = useState<string | null>(null);

  // Validation & Submission States - hydrated from localStorage if available
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submissionSuccess, setSubmissionSuccess] = useState<string | null>(null);
  const [isSubmittingCase, setIsSubmittingCase] = useState(false);
  const submissionLockRef = useRef(false);
  const submissionKeyRef = useRef<{ fingerprint: string; caseId: string } | null>(null);
  const [submittedCase, setSubmittedCase] = useState<EmergencyCase | null>(null);

  // Resource requests associated with active cases
  const [requestsList, setRequestsList] = useState<DataResourceRequest[]>([]);

  // Multi-case list for Patient/Attendant Emergency Dashboard
  // NOTE: Initialized to empty array so real authenticated users (like Sahana S.)
  // never see hardcoded demo cases from other users.
  const [casesList, setCasesList] = useState<EmergencyCase[]>([]);

  // Dashboard Tab State: 'cases' | 'track' | 'patients' | 'notifications' | 'history' | 'profile'
  const [dashboardTab, setDashboardTab] = useState<'cases' | 'track' | 'patients' | 'notifications' | 'history' | 'profile'>('cases');
  const [selectedDashboardCase, setSelectedDashboardCase] = useState<EmergencyCase | null>(null);
  const [historyRecords, setHistoryRecords] = useState<EmergencyCaseRecord[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [attendantLinks, setAttendantLinks] = useState<{ attendantUid: string; activeConsent: boolean }[]>([]);
  const [attendantUidInput, setAttendantUidInput] = useState('');
  const [savingAttendantUid, setSavingAttendantUid] = useState<string | null>(null);
  const [historyNotice, setHistoryNotice] = useState<string | null>(null);
  const [selectedCaseFromHistory, setSelectedCaseFromHistory] = useState(false);

  // Completed-Case Patient Feedback & Live Notification State
  const [submittedFeedbackList, setSubmittedFeedbackList] = useState<CaseFeedback[]>([]);
  const [feedbackModalCase, setFeedbackModalCase] = useState<EmergencyCase | null>(null);
  const [dismissedFeedbackNoticeIds, setDismissedFeedbackNoticeIds] = useState<string[]>([]);
  const [dashboardNotifications, setDashboardNotifications] = useState<NotificationItem[]>([]);

  const feedbackByCaseId = useMemo(() => {
    const map: Record<string, CaseFeedback> = {};
    submittedFeedbackList.forEach((item) => {
      map[item.caseId] = item;
    });
    return map;
  }, [submittedFeedbackList]);

  const completedCasesPendingFeedback = useMemo(
    () =>
      casesList.filter(
        (c) => isCaseCompletedStatus(c.status) && !feedbackByCaseId[c.caseId]
      ),
    [casesList, feedbackByCaseId]
  );

  const visibleFeedbackNotices = useMemo(
    () =>
      completedCasesPendingFeedback.filter(
        (c) => !dismissedFeedbackNoticeIds.includes(c.caseId)
      ),
    [completedCasesPendingFeedback, dismissedFeedbackNoticeIds]
  );

  // Additional Resource Request State (for active emergency cases)
  const [isAdditionalResourceModalOpen, setIsAdditionalResourceModalOpen] = useState(false);
  const [additionalResourceType, setAdditionalResourceType] = useState<'bed' | 'icu' | 'blood' | 'oxygen' | 'ambulance' | 'doctor'>('blood');
  const [additionalBloodGroup, setAdditionalBloodGroup] = useState('B+');
  const [additionalBloodUnits, setAdditionalBloodUnits] = useState('2');
  const [additionalOxygenType, setAdditionalOxygenType] = useState<'cylinder' | 'concentrator'>('cylinder');
  const [additionalOxygenQty, setAdditionalOxygenQty] = useState('2');
  const [additionalAmbulanceType, setAdditionalAmbulanceType] = useState<'ALS' | 'BLS' | 'Patient Transport'>('ALS');
  const [additionalAmbulanceAddress, setAdditionalAmbulanceAddress] = useState('');
  const [additionalDoctorType, setAdditionalDoctorType] = useState('Emergency Physician');
  const [additionalUrgency, setAdditionalUrgency] = useState<'immediate' | 'emergency' | 'urgent'>('emergency');
  const [additionalResourceNotes, setAdditionalResourceNotes] = useState('');
  const [isSubmittingAdditionalResource, setIsSubmittingAdditionalResource] = useState(false);
  const [additionalResourceSuccess, setAdditionalResourceSuccess] = useState<string | null>(null);
  const [additionalResourceError, setAdditionalResourceError] = useState<string | null>(null);

  // Effect: Sync authenticated attendant profile & fetch their authorized linked patients and cases
  useEffect(() => {
    if (!currentUser) {
      setCasesList([]);
      setLinkedPatients([]);
      setRequestsList([]);
      return;
    }

    let isMounted = true;

    // Populate default attendant details from authenticated user
    setAttendantName(currentUser.displayName || '');
    setAttendantPhone(currentUser.phone || '');
    setContactPerson(currentUser.displayName || '');
    setContactPhone(currentUser.phone || '');

    if (currentUser.role === 'patient') {
      setPatientName(currentUser.displayName || '');
      setPatientId(currentUser.uid);
      setPatientPhone(currentUser.phone || '');
      setAttendantRelation('Self');
      if (currentUser.address) {
        setIncidentAddress(`${currentUser.address}, ${currentUser.city || 'Hubballi'}`);
      }
    }

    const loadAttendantData = async () => {
      try {
        // 1. Fetch authorized patient links for this attendant
        const links = await fetchPatientLinksFromFirestore(currentUser.uid);
        if (!isMounted) return;
        setLinkedPatients(links);

        if (currentUser.role !== 'patient' && links.length > 0) {
          const firstLinked = links[0];
          setSelectedLinkedPatientId(firstLinked.id);
          setPatientName(firstLinked.patientName);
          setPatientId(firstLinked.patientUid);
          setPatientAge(String(firstLinked.patientAge || ''));
          setPatientGender(firstLinked.patientGender || 'Male');
          setPatientBloodGroup(firstLinked.patientBloodGroup || 'Unknown');
          setPatientPhone(firstLinked.emergencyContactPhone || '');
          setAttendantRelation(firstLinked.relationship || 'Attendant');
          setContactPhone(firstLinked.emergencyContactPhone || currentUser.phone || '');
        }

        const linkedPatientUids = links.map((l) => l.patientUid);

        // 2. Fetch emergency cases strictly for this attendant and their authorized linked patients
        const authorizedCases = await fetchCasesForAttendantFromFirestore(currentUser.uid, linkedPatientUids);
        if (!isMounted) return;

        // Map to EmergencyCase view objects
        const formatted: EmergencyCase[] = authorizedCases.map((c) => {
          const liveTrip = dataStore.getTripForCase(c.caseId);
          const computedStatus = liveTrip
            ? (liveTrip.status === 'completed'
                ? 'COMPLETED'
                : ['arrived', 'picked_up', 'in_transit', 'delivered'].includes(liveTrip.status)
                  ? 'IN_PROGRESS'
                  : ['dispatched', 'en_route'].includes(liveTrip.status)
                    ? 'DISPATCHED'
                    : c.status)
            : c.status;

          const baseStatuses = (c.individualStatuses && c.individualStatuses.length > 0)
            ? [...c.individualStatuses]
            : (c.resourceRequests && c.resourceRequests.length > 0)
              ? c.resourceRequests.map((r) => ({
                  resource: r.resourceType.toUpperCase(),
                  detail: r.providerName ? `Assigned: ${r.providerName}` : (r.details?.notes || 'Requested'),
                  status: r.status
                }))
              : [
                  ...(c.assignedHospitalName ? [{ resource: 'Hospital', detail: `Assigned: ${c.assignedHospitalName}`, status: c.status }] : []),
                  ...(c.assignedAmbulanceName ? [{ resource: 'Ambulance', detail: `Assigned: ${c.assignedAmbulanceName}`, status: c.status }] : []),
                  ...(c.assignedBloodBankName ? [{ resource: 'Blood Bank', detail: `Assigned: ${c.assignedBloodBankName}`, status: c.status }] : []),
                  ...(c.assignedOxygenName ? [{ resource: 'Oxygen', detail: `Assigned: ${c.assignedOxygenName}`, status: c.status }] : [])
                ];

          if (liveTrip) {
            const ambIdx = baseStatuses.findIndex((s) => s.resource?.toLowerCase().includes('ambulance'));
            const tripStatusDisplayMap: Record<string, string> = {
              dispatched: 'Dispatched',
              en_route: 'En Route',
              arrived: 'Arrived at Scene',
              picked_up: 'Patient Picked Up',
              in_transit: 'In Transit',
              delivered: 'Delivered',
              completed: 'Completed'
            };
            const liveStatusText = tripStatusDisplayMap[liveTrip.status] || liveTrip.status.replace('_', ' ');
            const liveDetailText = `Ambulance (${liveTrip.vehicleId}) - ${liveStatusText}`;
            if (ambIdx >= 0) {
              baseStatuses[ambIdx] = {
                ...baseStatuses[ambIdx],
                status: liveStatusText as any,
                detail: liveDetailText,
                code: (liveTrip.status === 'completed' ? 'completed' : 'dispatched') as any
              };
            } else {
              baseStatuses.push({
                resource: 'Ambulance Services',
                status: liveStatusText as any,
                detail: liveDetailText,
                code: (liveTrip.status === 'completed' ? 'completed' : 'dispatched') as any
              });
            }
          }

          return {
            ...c,
            caseId: c.caseId,
            patientUid: c.patientUid || c.patientId || currentUser.uid,
            status: computedStatus as any,
            createdAt: new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            dateStr: new Date(c.createdAt).toLocaleDateString(),
            patientName: c.patientName,
            patientAge: String(c.patientAge || 0),
            patientGender: c.patientGender || 'Unknown',
            patientBloodGroup: c.patientBloodGroup || 'Unknown',
            patientCondition: c.conditionSummary || c.patientCondition || 'Emergency Medical Request',
            conditionSummary: c.conditionSummary || c.patientCondition || 'Emergency Medical Request',
            location: c.location || { address: c.incidentAddress || 'Hubballi', city: 'Hubballi' },
            resourcesNeeded: c.resourcesNeeded || [],
            attendantName: c.attendant?.name || currentUser.displayName || 'Sahana S.',
            attendantRelation: c.attendant?.relation || 'Attendant',
            attendantPhone: c.attendant?.phone || currentUser.phone || '',
            incidentAddress: c.location?.address || c.incidentAddress || 'Hubballi',
            triagePriority: normalizeTriagePriority(c.urgencyLevel || c.triagePriority),
            emergencyDescription: c.conditionSummary || c.emergencyDescription || 'Emergency Medical Request',
            providerName: 'CareBridge Emergency Network',
            providerDetails: 'Verified Emergency Response Network',
            providerRating: '4.9 Stars',
            assignedAmbulanceName: c.assignedAmbulanceName || (liveTrip ? (dataStore.getAmbulanceProfile(liveTrip.providerUid)?.providerName || 'SwiftCare Emergency Ambulance') : undefined),
            resourcesList: (c.resourcesNeeded || []).map((r) =>
              r === 'bed'
                ? 'Hospital Beds'
                : r === 'icu'
                ? 'ICU Facilities'
                : r === 'blood'
                ? 'Blood'
                : r === 'oxygen'
                ? 'Oxygen'
                : 'Ambulance Services'
            ),
            individualStatuses: baseStatuses
          };
        });

        setCasesList(formatted);

        // 3. Fetch resource requests for these authorized cases
        const caseIds = authorizedCases.map((c) => c.caseId);
        const reqs = await fetchRequestsForCasesFromFirestore(caseIds);
        if (!isMounted) return;
        setRequestsList(reqs);
      } catch (err) {
        console.error('[CareBridge] Error loading attendant data:', err);
      }
    };

    loadAttendantData();

    // Set up real-time Firestore onSnapshot listener for patient links
    const unsubLinks = subscribePatientLinksFromFirestore(currentUser.uid, (links) => {
      if (!isMounted) return;
      setLinkedPatients(links);
    });

    // Set up real-time Firestore onSnapshot listener for emergency cases
    const unsubCases = subscribeCasesForAttendantFromFirestore(currentUser.uid, [], (cases) => {
      if (!isMounted) return;
      if (cases.length > 0) {
        const formatted: EmergencyCase[] = cases.map((c) => {
          const liveTrip = dataStore.getTripForCase(c.caseId);
          const computedStatus = liveTrip
            ? (liveTrip.status === 'completed'
                ? 'COMPLETED'
                : ['arrived', 'picked_up', 'in_transit', 'delivered'].includes(liveTrip.status)
                  ? 'IN_PROGRESS'
                  : ['dispatched', 'en_route'].includes(liveTrip.status)
                    ? 'DISPATCHED'
                    : c.status)
            : c.status;

          const baseStatuses = (c.individualStatuses && c.individualStatuses.length > 0)
            ? [...c.individualStatuses]
            : (c.resourceRequests && c.resourceRequests.length > 0)
              ? c.resourceRequests.map((r) => ({
                  resource: r.resourceType.toUpperCase(),
                  detail: r.providerName ? `Assigned: ${r.providerName}` : (r.details?.notes || 'Requested'),
                  status: r.status
                }))
              : [
                  ...(c.assignedHospitalName ? [{ resource: 'Hospital', detail: `Assigned: ${c.assignedHospitalName}`, status: c.status }] : []),
                  ...(c.assignedAmbulanceName ? [{ resource: 'Ambulance', detail: `Assigned: ${c.assignedAmbulanceName}`, status: c.status }] : []),
                  ...(c.assignedBloodBankName ? [{ resource: 'Blood Bank', detail: `Assigned: ${c.assignedBloodBankName}`, status: c.status }] : []),
                  ...(c.assignedOxygenName ? [{ resource: 'Oxygen', detail: `Assigned: ${c.assignedOxygenName}`, status: c.status }] : [])
                ];

          if (liveTrip) {
            const ambIdx = baseStatuses.findIndex((s) => s.resource?.toLowerCase().includes('ambulance'));
            const tripStatusDisplayMap: Record<string, string> = {
              dispatched: 'Dispatched',
              en_route: 'En Route',
              arrived: 'Arrived at Scene',
              picked_up: 'Patient Picked Up',
              in_transit: 'In Transit',
              delivered: 'Delivered',
              completed: 'Completed'
            };
            const liveStatusText = tripStatusDisplayMap[liveTrip.status] || liveTrip.status.replace('_', ' ');
            const liveDetailText = `Ambulance (${liveTrip.vehicleId}) - ${liveStatusText}`;
            if (ambIdx >= 0) {
              baseStatuses[ambIdx] = {
                ...baseStatuses[ambIdx],
                status: liveStatusText as any,
                detail: liveDetailText,
                code: (liveTrip.status === 'completed' ? 'completed' : 'dispatched') as any
              };
            } else {
              baseStatuses.push({
                resource: 'Ambulance Services',
                status: liveStatusText as any,
                detail: liveDetailText,
                code: (liveTrip.status === 'completed' ? 'completed' : 'dispatched') as any
              });
            }
          }

          return {
            ...c,
            caseId: c.caseId,
            patientUid: c.patientUid || c.patientId || currentUser.uid,
            status: computedStatus as any,
            createdAt: new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            dateStr: new Date(c.createdAt).toLocaleDateString(),
            patientName: c.patientName,
            patientAge: String(c.patientAge || 0),
            patientGender: c.patientGender || 'Unknown',
            patientBloodGroup: c.patientBloodGroup || 'Unknown',
            patientCondition: c.conditionSummary || c.patientCondition || 'Emergency Medical Request',
            conditionSummary: c.conditionSummary || c.patientCondition || 'Emergency Medical Request',
            location: c.location || { address: c.incidentAddress || 'Hubballi', city: 'Hubballi' },
            resourcesNeeded: c.resourcesNeeded || [],
            attendantName: c.attendant?.name || currentUser.displayName || 'Sahana S.',
            attendantRelation: c.attendant?.relation || 'Attendant',
            attendantPhone: c.attendant?.phone || currentUser.phone || '',
            incidentAddress: c.location?.address || c.incidentAddress || 'Hubballi',
            triagePriority: normalizeTriagePriority(c.urgencyLevel || c.triagePriority),
            emergencyDescription: c.conditionSummary || c.emergencyDescription || 'Emergency Medical Request',
            providerName: 'CareBridge Emergency Network',
            providerDetails: 'Verified Emergency Response Network',
            providerRating: '4.9 Stars',
            assignedAmbulanceName: c.assignedAmbulanceName || (liveTrip ? (dataStore.getAmbulanceProfile(liveTrip.providerUid)?.providerName || 'SwiftCare Emergency Ambulance') : undefined),
            resourcesList: (c.resourcesNeeded || []).map((r) =>
              r === 'bed'
                ? 'Hospital Beds'
                : r === 'icu'
                ? 'ICU Facilities'
                : r === 'blood'
                ? 'Blood'
                : r === 'oxygen'
                ? 'Oxygen'
                : 'Ambulance Services'
            ),
            individualStatuses: baseStatuses
          };
        });
        setCasesList(formatted);
      }
    });

    return () => {
      isMounted = false;
      unsubLinks();
      unsubCases();
    };
  }, [currentUser]);

  // Subscribe to submitted feedback records for this patient / attendant and linked patients
  useEffect(() => {
    if (!currentUser) {
      setSubmittedFeedbackList([]);
      setFeedbackModalCase(null);
      setDismissedFeedbackNoticeIds([]);
      setDashboardNotifications([]);
      return;
    }

    const linkedPatientUids = linkedPatients.map((l) => l.patientUid).filter(Boolean);
    const unsubFeedback = subscribeFeedbackForPatientFromFirestore(
      currentUser.uid,
      linkedPatientUids,
      (records) => {
        setSubmittedFeedbackList(records);
      }
    );

    const unsubNotifications = subscribeNotificationsForUserFromFirestore(
      currentUser.uid,
      (items) => {
        setDashboardNotifications(items);
      },
      () => {},
      currentUser.role
    );

    return () => {
      unsubFeedback();
      unsubNotifications();
    };
  }, [currentUser?.uid, currentUser?.role, linkedPatients]);

  // Subscribe to live ambulance trips for this user's active cases across devices
  useEffect(() => {
    if (!currentUser || casesList.length === 0) return;
    const caseIds = casesList.map((c) => c.caseId).filter(Boolean);
    if (caseIds.length === 0) return;
    return subscribeTripsForCasesFromFirestore(caseIds, () => {});
  }, [currentUser?.uid, casesList.map((c) => c.caseId).join(',')]);

  // Synchronize open dashboard case modal with live casesList updates
  useEffect(() => {
    if (!selectedDashboardCase) return;
    const updated = casesList.find((c) => c.caseId === selectedDashboardCase.caseId);
    if (updated && (
      updated.status !== selectedDashboardCase.status ||
      (updated as any).updatedAt !== (selectedDashboardCase as any).updatedAt ||
      JSON.stringify(updated.individualStatuses) !== JSON.stringify(selectedDashboardCase.individualStatuses)
    )) {
      setSelectedDashboardCase(updated);
    }
  }, [casesList, selectedDashboardCase]);

  const [copiedCaseId, setCopiedCaseId] = useState(false);
  const [isViewCaseModalOpen, setIsViewCaseModalOpen] = useState(false);

  useEffect(() => {
    if (dashboardTab !== 'history') return;
    const canViewHistory = currentUser?.role === 'patient' ||
      currentUser?.role === 'patientAttendant' ||
      currentUser?.role === 'patient_attendant' ||
      currentUser?.role === 'attendant';
    if (!currentUser || !canViewHistory) {
      setHistoryRecords([]);
      setIsHistoryLoading(false);
      setHistoryError('Emergency history is available only to patients and authorized patient attendants.');
      return;
    }

    setIsHistoryLoading(true);
    setHistoryError(null);
    const unsubscribeHistory = dataStore.subscribeToEmergencyHistory(
      currentUser.uid,
      (records) => {
        setHistoryRecords(records);
        setIsHistoryLoading(false);
      },
      (message) => {
        setHistoryError(message);
        setIsHistoryLoading(false);
      }
    );
    const unsubscribeAttendants = dataStore.subscribeToPatientAttendants(
      currentUser.uid,
      (links) => {
        setAttendantLinks(links);
      },
      setHistoryError
    );

    return () => {
      unsubscribeHistory();
      unsubscribeAttendants();
    };
  }, [dashboardTab, currentUser?.uid, currentUser?.role]);

  // Real-time Firestore Provider Availability & Coordinate-Based Nearby Hospital Discovery
  const [showMap, setShowMap] = useState<boolean>(true);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [firestoreHospitals, setFirestoreHospitals] = useState<HospitalProfile[]>([]);
  const [firestoreBloodBanks, setFirestoreBloodBanks] = useState<BloodBankProfile[]>([]);
  const [firestoreOxygenProfiles, setFirestoreOxygenProfiles] = useState<OxygenProfile[]>([]);
  const [firestoreAmbulanceProfiles, setFirestoreAmbulanceProfiles] = useState<AmbulanceProfile[]>([]);
  const [patientGpsReading, setPatientGpsReading] = useState<GpsLocationReading | null>(null);
  const [gpsPermissionState, setGpsPermissionState] = useState<'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable' | 'timeout'>('idle');
  const [manualAddressInput, setManualAddressInput] = useState<string>('');
  const [isGeocodingManual, setIsGeocodingManual] = useState<boolean>(false);
  const [manualAddressError, setManualAddressError] = useState<string | null>(null);
  const manualAddressInputRef = useRef<HTMLInputElement | null>(null);

  // Subscribe to real-time Firestore availability for hospitals and emergency resources
  useEffect(() => {
    const unsubHosp = subscribeHospitalProfilesFromFirestore(setFirestoreHospitals);
    const unsubBlood = subscribeBloodBankProfilesFromFirestore(setFirestoreBloodBanks);
    const unsubOxy = subscribeOxygenProfilesFromFirestore(setFirestoreOxygenProfiles);
    const unsubAmb = subscribeAmbulanceProfilesFromFirestore(setFirestoreAmbulanceProfiles);
    return () => {
      unsubHosp();
      unsubBlood();
      unsubOxy();
      unsubAmb();
    };
  }, []);

  const allMergedHospitals = useMemo(
    () => mergeHospitalsWithFirestoreData(firestoreHospitals),
    [firestoreHospitals]
  );

  const gpsAccuracyAssessment = useMemo(
    () =>
      patientGpsReading
        ? assessGpsAccuracy(patientGpsReading.accuracyMeters, patientGpsReading.source)
        : null,
    [patientGpsReading]
  );

  const coordinateSearchResult = useMemo(() => {
    if (!patientGpsReading) return null;
    return findNearbyHospitalsByCoordinates(
      { lat: patientGpsReading.lat, lng: patientGpsReading.lng },
      allMergedHospitals,
      selectedResources,
      DEFAULT_SEARCH_RADIUS_KM
    );
  }, [patientGpsReading, allMergedHospitals, selectedResources]);

  const nearbyFirestoreResources = useMemo(() => {
    if (!patientGpsReading) {
      return { withinRadius: [], outsideRadiusFallback: [] };
    }
    return findNearbyFirestoreResourcesByCoordinates(
      { lat: patientGpsReading.lat, lng: patientGpsReading.lng },
      firestoreBloodBanks,
      firestoreOxygenProfiles,
      firestoreAmbulanceProfiles,
      DEFAULT_SEARCH_RADIUS_KM
    );
  }, [patientGpsReading, firestoreBloodBanks, firestoreOxygenProfiles, firestoreAmbulanceProfiles]);

  const nearbyHospitals = useMemo(() => {
    return coordinateSearchResult ? coordinateSearchResult.displayedHospitals : [];
  }, [coordinateSearchResult]);

  const PROVIDERS = useMemo(() => {
    return buildProvidersLookup(nearbyHospitals.length > 0 ? nearbyHospitals : allMergedHospitals);
  }, [nearbyHospitals, allMergedHospitals]);

  const selectedHospital = useMemo(() => {
    return (
      nearbyHospitals.find((h) => h.id === selectedProviderId) ||
      allMergedHospitals.find((h) => h.id === selectedProviderId) ||
      nearbyHospitals[0] ||
      null
    );
  }, [nearbyHospitals, allMergedHospitals, selectedProviderId]);

  useEffect(() => {
    if (nearbyHospitals.length > 0) {
      const exists = nearbyHospitals.some((h) => h.id === selectedProviderId);
      if (!exists) {
        setSelectedProviderId(nearbyHospitals[0].id);
      }
    }
  }, [nearbyHospitals, selectedProviderId]);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGpsPermissionState('unavailable');
      setLocationNotice('Geolocation is not supported by your browser. Please enter your street address or coordinates manually below.');
      return;
    }
    setIsLocating(true);
    setGpsPermissionState('requesting');
    setManualAddressError(null);
    setLocationNotice('Requesting permission for your device GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude, accuracy } = pos.coords;
        const reading: GpsLocationReading = {
          lat: latitude,
          lng: longitude,
          accuracyMeters: Number.isFinite(accuracy) ? accuracy : null,
          source: 'gps',
          capturedAt: new Date().toISOString()
        };
        setPatientGpsReading(reading);
        setGpsPermissionState('granted');
        const locString = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        handleUpdateLocation(locString);
        setIncidentAddress(`GPS (${locString})`);
        setLocationPermissionStatus('granted');
        const assessment = assessGpsAccuracy(reading.accuracyMeters, 'gps');
        setLocationNotice(
          `GPS captured: ${locString} (${assessment.label}).`
        );
      },
      (err) => {
        setIsLocating(false);
        if (err.code === 1) {
          setGpsPermissionState('denied');
          setLocationNotice('GPS permission denied. You can allow location in browser settings or enter your exact street address / coordinates below.');
        } else if (err.code === 2) {
          setGpsPermissionState('unavailable');
          setLocationNotice('GPS position is currently unavailable. Please retry or enter your street address / coordinates manually.');
        } else {
          setGpsPermissionState('timeout');
          setLocationNotice('GPS request timed out. Retry for a better fix or enter your street address / coordinates manually.');
        }
      },
      { timeout: 12000, enableHighAccuracy: true, maximumAge: 0 }
    );
  };

  const handleManualAddressSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = manualAddressInput.trim();
    if (!raw) {
      setManualAddressError('Please enter a street address, landmark, or latitude, longitude (e.g. 15.3524, 75.1328).');
      return;
    }
    setIsGeocodingManual(true);
    setManualAddressError(null);
    try {
      const resolved = await resolveManualAddressToCoordinates(raw);
      if (!resolved) {
        setManualAddressError(
          'Could not resolve coordinates for that address. Try including the city/area or enter exact coordinates as "latitude, longitude" (e.g. 15.3524, 75.1328).'
        );
        return;
      }
      const reading: GpsLocationReading = {
        lat: resolved.lat,
        lng: resolved.lng,
        accuracyMeters: null,
        source: resolved.source,
        label: resolved.resolvedLabel,
        capturedAt: new Date().toISOString()
      };
      setPatientGpsReading(reading);
      const coordLabel = `${resolved.lat.toFixed(5)}, ${resolved.lng.toFixed(5)}`;
      handleUpdateLocation(resolved.resolvedLabel || coordLabel);
      setIncidentAddress(resolved.resolvedLabel || raw);
      setLocationNotice(`Location coordinates set to ${coordLabel} (${resolved.resolvedLabel}).`);
    } finally {
      setIsGeocodingManual(false);
    }
  };

  const getAttendantConsentFingerprint = () => JSON.stringify({
    patientUid: currentUser?.uid,
    linkedPatientUid: selectedLinkedPatientId || patientId.trim(),
    patientName: patientName.trim(),
    patientAge: patientAge.trim(),
    patientGender,
    patientBloodGroup,
    patientCondition: patientCondition.trim(),
    attendantName: (attendantName || contactPerson || patientName).trim(),
    attendantRelation,
    attendantPhone: (attendantPhone || contactPhone).trim().replace(/[\s().-]/g, ''),
    incidentAddress: incidentAddress.trim(),
    emergencyDescription: emergencyDescription.trim(),
    selectedResources,
    triagePriority,
    searchLocation
  });

  // Explicit GPS location permission handler (strictly non-silent)
  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setLocationPermissionStatus('denied');
      setFormErrors((prev) => ({
        ...prev,
        incidentAddress: 'Geolocation is not supported by your browser. Please enter location manually.'
      }));
      return;
    }
    setIsLocating(true);
    setLocationPermissionStatus('prompted');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude.toFixed(4);
        const lng = position.coords.longitude.toFixed(4);
        const gpsLocation = `Emergency GPS (${lat}, ${lng}) - Hubballi Region`;
        setIncidentAddress(gpsLocation);
        setLocationPermissionStatus('granted');
        setIsLocating(false);
        setFormErrors((prev) => {
          const next = { ...prev };
          delete next.incidentAddress;
          delete next.location;
          return next;
        });
      },
      (error) => {
        console.warn('Geolocation error:', error.message);
        setLocationPermissionStatus('denied');
        setIsLocating(false);
        setFormErrors((prev) => ({
          ...prev,
          incidentAddress: 'Location access was denied or unavailable. Please enter address manually.'
        }));
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };
  // Validate and submit emergency case (Phase 2A Specification)
  // Validate and submit emergency case (Phase 2A Specification)
  const handleSubmitCase = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submissionLockRef.current) return;
    setSubmissionError(null);
    setSubmissionSuccess(null);
    const errors: Record<string, string> = {};

    const isPatientSelf = currentUser?.role === 'patient';
    const isAttendantRole = currentUser?.role === 'patientAttendant' || currentUser?.role === 'patient_attendant' || currentUser?.role === 'attendant';

    // 1. Patient Information
    if (!patientName.trim()) {
      errors.patientName = 'Patient full name is required';
    }
    if (!patientAge.trim() || !Number.isInteger(Number(patientAge)) || Number(patientAge) <= 0 || Number(patientAge) > 125) {
      errors.patientAge = 'Please enter a valid patient age (1–125)';
    }
    if (!patientGender.trim()) {
      errors.patientGender = 'Gender is required';
    }
    if (!patientCondition.trim()) {
      errors.patientCondition = 'Primary condition or complaint is required';
    }
    let assignedPatientUid = '';
    if (isPatientSelf) {
      assignedPatientUid = currentUser.uid;
    } else if (isAttendantRole) {
      const activeLinked = linkedPatients.find(
        (link) => link.id === selectedLinkedPatientId || link.patientUid === patientId.trim()
      );
      if (!activeLinked) {
        errors.authorization = 'Select a patient linked to your attendant account.';
      } else if (!activeLinked.consentGranted || activeLinked.consentStatus !== 'granted') {
        errors.consent = 'Active patient consent is required before submitting this emergency case.';
      } else {
        assignedPatientUid = activeLinked.patientUid;
      }
    } else {
      errors.authorization = 'Sign in with a patient or authorized attendant account to submit an emergency case.';
    }

    // 2. Emergency Information
    if (!emergencyDescription.trim()) {
      errors.emergencyDescription = 'Please describe the emergency condition';
    }

    // 3. Location
    if (!incidentAddress.trim()) {
      errors.incidentAddress = 'Emergency incident address / landmark is required';
    }

    // 4. Contact Details
    const effectiveContactPerson = contactPerson.trim() || attendantName.trim() || patientName.trim() || currentUser?.displayName || '';
    const effectiveContactPhone = contactPhone.trim() || attendantPhone.trim() || patientPhone.trim() || currentUser?.phone || '';
    const normalizedContactPhone = effectiveContactPhone.replace(/[\s().-]/g, '');
    if (!effectiveContactPerson) {
      errors.contactPerson = 'Contact person name is required';
    }
    if (!/^\+?[1-9]\d{7,14}$/.test(normalizedContactPhone)) {
      errors.contactPhone = 'Please enter a valid emergency contact phone number (at least 8 digits)';
    }
    if (!attendantRelation.trim()) {
      errors.attendantRelation = 'Please select the contact relationship';
    }
    if (
      isPatientSelf && attendantRelation !== 'Self' &&
      !attendantConsentFingerprint
    ) {
      errors.attendantConsent = 'Confirm that the patient has consented to this submission';
    }

    const finalAttendantName = isAttendantRole ? (attendantName.trim() || effectiveContactPerson) : (effectiveContactPerson || patientName.trim());
    const finalAttendantPhone = normalizedContactPhone;
    const finalAttendantRelation = attendantRelation.trim() || (isPatientSelf ? 'Self' : 'Attendant');

    // 5. Active Resources / Services
    const activeResources: string[] = [];
    if (selectedResources.beds) activeResources.push('Hospital admission (Bed)');
    if (selectedResources.icu) activeResources.push('Hospital admission (ICU)');
    if (selectedResources.blood) activeResources.push('Blood requirement');
    if (selectedResources.oxygen) activeResources.push('Oxygen supply');
    if (selectedResources.ambulance) activeResources.push('Ambulance');
    if (selectedResources.doctor) activeResources.push('Doctor assistance');

    if (activeResources.length === 0) {
      errors.resources = 'Please select at least one required service (Hospital Bed, ICU, Blood, Oxygen, Ambulance, or Doctor assistance)';
    }

    // 6. Service Specific Validations
    if (selectedResources.blood) {
      if (!patientBloodGroup || patientBloodGroup === 'Unknown' || !patientBloodGroup.trim()) {
        errors.bloodGroup = 'Please specify a valid blood group (e.g. A+, B+, O+, AB+) for transfusion';
      }
      if (!bloodUnitsRequired || Number(bloodUnitsRequired) <= 0) {
        errors.bloodUnits = 'Please enter at least 1 unit of blood';
      }
    }

    if (selectedResources.oxygen) {
      if (!oxygenTypeRequired) {
        errors.oxygenType = 'Please specify oxygen supply type (cylinder, concentrator, or both)';
      }
      if (!oxygenQuantityRequired || Number(oxygenQuantityRequired) <= 0) {
        errors.oxygenQuantity = 'Please enter at least 1 oxygen unit';
      }
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    if (!currentUser) {
      setSubmissionError('Sign in before submitting an emergency case.');
      return;
    }

    // 7. Duplicate Submission Prevention
    if (isSubmittingEmergency) return;
    setIsSubmittingEmergency(true);
    setFormErrors({});
    setSubmissionError(null);
    submissionLockRef.current = true;
    setIsSubmittingCase(true);

    try {
      const requestCity = searchLocation.split(',')[0].trim() || currentUser.city;
      const requesterUid = currentUser.uid;
      const requesterRole = currentUser.role;
      const submissionFingerprint = getAttendantConsentFingerprint();
      if (submissionKeyRef.current?.fingerprint !== submissionFingerprint) {
        try {
          const savedKey = sessionStorage.getItem('carebridge_emergency_submission_key');
          const parsedKey = savedKey ? JSON.parse(savedKey) as { fingerprint?: string; caseId?: string } : null;
          if (parsedKey?.fingerprint === submissionFingerprint && parsedKey.caseId) {
            submissionKeyRef.current = { fingerprint: parsedKey.fingerprint, caseId: parsedKey.caseId };
          }
        } catch (storageError) {
          console.warn('Could not restore emergency submission key:', storageError);
        }
        if (submissionKeyRef.current?.fingerprint !== submissionFingerprint) {
          const randomSuffix = Math.floor(1000 + Math.random() * 9000);
          submissionKeyRef.current = {
            fingerprint: submissionFingerprint,
            caseId: `CB-${Date.now()}-${randomSuffix}`
          };
          try {
            sessionStorage.setItem(
              'carebridge_emergency_submission_key',
              JSON.stringify(submissionKeyRef.current)
            );
          } catch (storageError) {
            console.warn('Could not persist emergency submission key:', storageError);
          }
        }
      }
      const newCaseId = submissionKeyRef.current.caseId;
      const now = new Date();
      const nowTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const nowDateStr = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const individualStatuses = activeResources.map((res) => {
        const normalizedResource = res.toLocaleLowerCase();
        if (normalizedResource.includes('icu')) {
          return {
            resource: 'ICU Facilities',
            status: 'Under Clinical Review',
            code: 'in-review' as const,
            detail: 'ICU clinical team is reviewing the emergency request',
            updatedAt: 'Just now'
          };
        }
        if (normalizedResource.includes('hospital') || normalizedResource.includes('bed')) {
          return {
            resource: 'Hospital Beds',
            status: 'Pending Bed Allocation',
            code: 'pending' as const,
            detail: 'Emergency room notified • Inpatient triage bed reservation initiated',
            updatedAt: 'Just now'
          };
        }
        if (normalizedResource.includes('blood')) {
          return {
            resource: 'Blood Units',
            status: 'Cross-Match Requested',
            code: 'in-review' as const,
            detail: `Requisition sent for ${patientBloodGroup || 'B+'} blood units`,
            updatedAt: 'Just now'
          };
        }
        if (normalizedResource.includes('oxygen')) {
          return {
            resource: 'Oxygen Supply',
            status: 'Reserved & Staged',
            code: 'reserved' as const,
            detail: 'High-flow oxygen regulator allocated for patient intake',
            updatedAt: 'Just now'
          };
        }
        if (normalizedResource.includes('doctor')) {
          return {
            resource: 'Doctor Consultation',
            status: 'Awaiting Physician Review',
            code: 'in-review' as const,
            detail: `Physician consultation requested (${doctorTypeRequired})`,
            updatedAt: 'Just now'
          };
        }
        return {
          resource: 'Ambulance Services',
          status: 'Dispatched • En Route',
          code: 'dispatched' as const,
          detail: 'Ambulance request sent to an active provider',
          updatedAt: 'Just now'
        };
      });

      const newCaseData: EmergencyCase = {
        caseId: newCaseId,
        patientUid: assignedPatientUid,
        patientId: assignedPatientUid,
        requesterUid,
        requesterRole,
        createdBy: isAttendantRole ? 'attendant' : 'patient',
        ...(isAttendantRole ? { attendantUid: requesterUid } : {}),
        status: 'Submitted',
        createdAt: now.toISOString(),
        dateStr: nowDateStr,
        patientName: patientName.trim(),
        patientAge: patientAge.trim(),
        patientGender,
        patientBloodGroup,
        patientCondition: patientCondition.trim(),
        attendantName: finalAttendantName,
        attendantRelation: finalAttendantRelation,
        attendantPhone: finalAttendantPhone,
        incidentAddress: incidentAddress.trim(),
        triagePriority,
        emergencyDescription: emergencyDescription.trim(),
        providerName: 'Matching verified providers',
        providerDetails: 'Requests are routed to active verified providers',
        providerRating: 'Verified provider directory',
        resourcesList: activeResources,
        individualStatuses
      };

      const requestDrafts: ResourceRequestDraft[] = [];
      if (selectedResources.beds) {
        requestDrafts.push({
          resourceType: 'bed',
          providerRole: 'hospital',
          details: { bedType: 'General Emergency Bed', notes: emergencyDescription.trim() }
        });
      }
      if (selectedResources.icu) {
        requestDrafts.push({
          resourceType: 'icu',
          providerRole: 'hospital',
          details: { bedType: 'ICU Bed', notes: emergencyDescription.trim() }
        });
      }
      if (selectedResources.blood) {
        requestDrafts.push({
          resourceType: 'blood',
          providerRole: 'bloodBank',
          details: { bloodGroup: patientBloodGroup, units: Number(bloodUnitsRequired), notes: 'Emergency transfusion requirement' }
        });
      }
      if (selectedResources.oxygen) {
        requestDrafts.push({
          resourceType: 'oxygen',
          providerRole: 'oxygenProvider',
          details: {
            cylinders: oxygenTypeRequired === 'concentrator' ? 0 : Number(oxygenQuantityRequired),
            concentrators: oxygenTypeRequired === 'cylinder' ? 0 : Number(oxygenQuantityRequired),
            oxygenType: oxygenTypeRequired,
            notes: 'High-flow oxygen support'
          }
        });
      }
      if (selectedResources.ambulance) {
        requestDrafts.push({
          resourceType: 'ambulance',
          providerRole: 'ambulanceProvider',
          details: {
            vehicleType: ambulanceTypeRequired,
            pickupAddress: incidentAddress.trim()
          }
        });
      }
      if (selectedResources.doctor) {
        requestDrafts.push({
          resourceType: 'doctor',
          providerRole: 'doctor',
          details: { doctorType: doctorTypeRequired, notes: emergencyDescription.trim() }
        });
      }

      const emergencyCase: EmergencyCaseRecord = {
        caseId: newCaseId,
        submissionFingerprint,
        patientUid: assignedPatientUid,
        requesterUid,
        requesterRole,
        ...(isAttendantRole ? { attendantUid: requesterUid } : {}),
        patientName: patientName.trim(),
        patientAge: Number(patientAge.trim()),
        patientGender,
        patientBloodGroup,
        category: emergencyCategory,
        priority: emergencyPriority,
        conditionSummary: patientCondition.trim(),
        urgencyLevel: triagePriority,
        resourcesNeeded: [...requestDrafts.map((request) => request.resourceType)],
        requiredServices: activeResources,
        location: {
          city: requestCity,
          address: incidentAddress.trim(),
          state: currentUser.state || 'Karnataka',
          ...(patientGpsReading
            ? { coordinates: { lat: patientGpsReading.lat, lng: patientGpsReading.lng } }
            : {})
        },
        ...(patientGpsReading
          ? { incidentCoordinates: { lat: patientGpsReading.lat, lng: patientGpsReading.lng } }
          : {}),
        ...(selectedHospital?.name ? { matchedHospitalName: selectedHospital.name } : {}),
        attendant: {
          ...(isAttendantRole ? { uid: requesterUid } : {}),
          name: finalAttendantName,
          relation: finalAttendantRelation,
          phone: finalAttendantPhone
        },
        ...(isAttendantRole ? {
          createdBy: 'attendant',
          attendantConsent: {
            granted: true,
            givenByUid: assignedPatientUid,
            grantedAt: now.toISOString()
          }
        } : attendantRelation !== 'Self' ? {
          createdBy: 'patient',
          attendantConsent: {
            granted: true,
            givenByUid: requesterUid,
            grantedAt: now.toISOString()
          }
        } : {}),
        status: 'Submitted',
        requestCount: requestDrafts.length,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString()
      };

      const { hospitalName, alreadySubmitted } = await dataStore.createEmergencySubmission(
        emergencyCase,
        requestDrafts,
        requestCity
      );
      newCaseData.providerName = hospitalName;
      newCaseData.providerDetails = 'Emergency provider matched from the active directory';
      newCaseData.providerRating = 'Verified provider';

      setSubmissionSuccess(
        alreadySubmitted
          ? 'This emergency case was already saved. No duplicate was created.'
          : 'Emergency case submitted successfully.'
      );
      setSubmittedCase(newCaseData);
      setCasesList((prev) => {
        const updated = [newCaseData, ...prev.filter((c) => c.caseId !== newCaseData.caseId)];
        try {
          localStorage.setItem('carebridge_cases_list', JSON.stringify(updated));
        } catch (storageError) {
          console.warn('Could not cache submitted case locally:', storageError);
        }
        return updated;
      });
      try {
        localStorage.setItem('carebridge_active_case', JSON.stringify(newCaseData));
      } catch (storageError) {
        console.warn('Could not cache active case locally:', storageError);
      }
      setCurrentScreen('case-confirmation');
    } catch (err) {
      console.error('[CareBridge App] Emergency submission failed:', err);
      setSubmissionError(err instanceof Error ? err.message : 'Emergency case could not be saved. Please try again.');
    } finally {
      submissionLockRef.current = false;
      setIsSubmittingCase(false);
      setIsSubmittingEmergency(false);
    }
  };

  const copyCaseId = (id: string) => {
    navigator.clipboard?.writeText(id);
    setCopiedCaseId(true);
    setTimeout(() => setCopiedCaseId(false), 2500);
  };

  const handleRequestAdditionalResourceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCase = selectedDashboardCase || casesList[0];
    if (!targetCase) {
      setAdditionalResourceError('No active emergency case selected to add resources to.');
      return;
    }
    setIsSubmittingAdditionalResource(true);
    setAdditionalResourceError(null);
    setAdditionalResourceSuccess(null);

    try {
      let details: DataResourceRequest['details'] = {};
      if (additionalResourceType === 'blood') {
        details = {
          bloodGroup: additionalBloodGroup,
          units: Number(additionalBloodUnits) || 1,
          notes: additionalResourceNotes.trim() || 'Additional emergency blood units requested'
        };
      } else if (additionalResourceType === 'oxygen') {
        details = {
          oxygenType: additionalOxygenType,
          cylinders: additionalOxygenType === 'cylinder' ? Number(additionalOxygenQty) || 1 : 0,
          concentrators: additionalOxygenType === 'concentrator' ? Number(additionalOxygenQty) || 1 : 0,
          notes: additionalResourceNotes.trim() || 'Additional high-flow oxygen requested'
        };
      } else if (additionalResourceType === 'ambulance') {
        details = {
          vehicleType: additionalAmbulanceType,
          pickupAddress: additionalAmbulanceAddress.trim() || targetCase.location?.address || targetCase.incidentAddress || 'Current incident location',
          notes: additionalResourceNotes.trim() || 'Additional ambulance dispatch requested'
        };
      } else if (additionalResourceType === 'doctor') {
        details = {
          doctorType: additionalDoctorType,
          specialty: additionalDoctorType,
          notes: additionalResourceNotes.trim() || 'Physician consultation requested'
        };
      } else if (additionalResourceType === 'icu') {
        details = {
          bedType: 'ICU Bed',
          notes: additionalResourceNotes.trim() || 'ICU critical care allocation requested'
        };
      } else {
        details = {
          bedType: 'Hospital Inpatient Bed',
          notes: additionalResourceNotes.trim() || 'Hospital admission bed requested'
        };
      }

      await dataStore.requestAdditionalResource(targetCase.caseId, {
        resourceType: additionalResourceType,
        details,
        urgency: additionalUrgency,
        notes: additionalResourceNotes.trim()
      });

      setAdditionalResourceSuccess('Additional resource requested successfully! It has been routed to the Central Coordinator / Admin for provider assignment.');
      setCasesList((prev) =>
        prev.map((c) =>
          c.caseId === targetCase.caseId
            ? {
                ...c,
                resourcesNeeded: Array.from(new Set([...(c.resourcesNeeded || []), additionalResourceType])),
                resourcesList: Array.from(new Set([...(c.resourcesList || []), additionalResourceType])),
                individualStatuses: [
                  ...(c.individualStatuses || []),
                  {
                    resource: additionalResourceType.toUpperCase(),
                    status: 'Pending Admin Assignment',
                    code: 'pending' as const,
                    detail: additionalResourceNotes.trim() || `Additional ${additionalResourceType} requested`,
                    updatedAt: 'Just now'
                  }
                ]
              }
            : c
        )
      );
      if (selectedDashboardCase && selectedDashboardCase.caseId === targetCase.caseId) {
        setSelectedDashboardCase((prev) =>
          prev
            ? {
                ...prev,
                resourcesNeeded: Array.from(new Set([...(prev.resourcesNeeded || []), additionalResourceType])),
                resourcesList: Array.from(new Set([...(prev.resourcesList || []), additionalResourceType])),
                individualStatuses: [
                  ...(prev.individualStatuses || []),
                  {
                    resource: additionalResourceType.toUpperCase(),
                    status: 'Pending Admin Assignment',
                    code: 'pending' as const,
                    detail: additionalResourceNotes.trim() || `Additional ${additionalResourceType} requested`,
                    updatedAt: 'Just now'
                  }
                ]
              }
            : null
        );
      }

      setTimeout(() => {
        setIsAdditionalResourceModalOpen(false);
        setAdditionalResourceSuccess(null);
        setAdditionalResourceNotes('');
      }, 2000);
    } catch (err) {
      console.error('Failed to request additional resource:', err);
      setAdditionalResourceError(err instanceof Error ? err.message : 'Could not submit resource request. Please try again.');
    } finally {
      setIsSubmittingAdditionalResource(false);
    }
  };

  const resetCaseForm = () => {
    if (currentUser?.role === 'patient') {
      setPatientName(currentUser.displayName || '');
      setPatientId(currentUser.uid);
      setPatientPhone(currentUser.phone || '');
      setContactPerson(currentUser.displayName || '');
      setContactPhone(currentUser.phone || '');
      setAttendantName(currentUser.displayName || '');
      setAttendantPhone(currentUser.phone || '');
      setAttendantRelation('Self');
    } else {
      const linked = linkedPatients.find((l) => l.id === selectedLinkedPatientId) || linkedPatients[0];
      if (linked) {
        setPatientName(linked.patientName);
        setPatientId(linked.patientUid);
        setPatientAge(String(linked.patientAge || ''));
        setPatientGender(linked.patientGender || 'Male');
        setPatientBloodGroup(linked.patientBloodGroup || 'Unknown');
        setPatientPhone(linked.emergencyContactPhone || '');
        setAttendantRelation(linked.relationship || 'Attendant');
        setContactPerson(currentUser?.displayName || '');
        setContactPhone(currentUser?.phone || linked.emergencyContactPhone || '');
        setAttendantName(currentUser?.displayName || '');
        setAttendantPhone(currentUser?.phone || linked.emergencyContactPhone || '');
      } else {
        setPatientName('');
        setPatientId('');
        setPatientAge('');
        setPatientGender('Male');
        setPatientBloodGroup('Unknown');
        setPatientPhone('');
        setAttendantRelation('Attendant');
        setContactPerson(currentUser?.displayName || '');
        setContactPhone(currentUser?.phone || '');
        setAttendantName(currentUser?.displayName || '');
        setAttendantPhone(currentUser?.phone || '');
      }
    }
    setPatientCondition('');
    setAttendantConsentFingerprint(null);
    setEmergencyDescription('');
    setAdditionalNotes('');
    setIncidentAddress(searchLocation || 'Hubballi, Karnataka');
    setFormErrors({});
    setSubmissionError(null);
    setSubmissionSuccess(null);
    submissionKeyRef.current = null;
    try {
      sessionStorage.removeItem('carebridge_emergency_submission_key');
    } catch (storageError) {
      console.warn('Could not clear emergency submission key:', storageError);
    }
  };

  const handleLinkPatientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!newPatientName.trim()) {
      errs.name = 'Patient full name is required';
    }
    if (!newPatientAge.trim() || isNaN(Number(newPatientAge)) || Number(newPatientAge) <= 0 || Number(newPatientAge) > 125) {
      errs.age = 'Please enter a valid age (1-125)';
    }
    if (!newPatientRelation.trim()) {
      errs.relation = 'Relationship is required';
    }
    if (!newPatientConsent) {
      errs.consent = 'Patient or legal guardian consent must be confirmed before linking and accessing patient records.';
    }
    if (Object.keys(errs).length > 0) {
      setLinkPatientErrors(errs);
      return;
    }
    setLinkPatientErrors({});
    setIsLinkingSubmitting(true);

    try {
      const pUid = newPatientUid.trim() || ('pat-' + Date.now().toString().slice(-6));
      const linkId = `${currentUser?.uid || 'att'}_${pUid}`;
      const newLink: PatientLink = {
        id: linkId,
        attendantUid: currentUser?.uid || 'patient-demo-01',
        attendantName: currentUser?.displayName || 'Sahana S.',
        attendantEmail: currentUser?.email || 'sahana2006@gmail.com',
        patientUid: pUid,
        patientName: newPatientName.trim(),
        relationship: newPatientRelation.trim(),
        patientAge: Number(newPatientAge.trim()),
        patientGender: newPatientGender,
        patientBloodGroup: newPatientBloodGroup,
        emergencyContactPhone: newPatientPhone.trim() || currentUser?.phone || '',
        medicalNotes: newPatientNotes.trim(),
        consentGranted: true,
        consentStatus: 'granted',
        consentDate: new Date().toISOString(),
        consentType: newPatientRelation === 'Guardian' || newPatientRelation === 'Parent' ? 'legal_guardian_consent' : 'explicit_patient_consent',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await savePatientLinkToFirestore(newLink);
      setLinkedPatients((prev) => [newLink, ...prev.filter((l) => l.id !== linkId)]);
      setSelectedLinkedPatientId(newLink.id);
      setLinkingSuccessMsg(`Patient ${newLink.patientName} successfully linked to your attendant account.`);

      // Reset fields
      setNewPatientName('');
      setNewPatientAge('');
      setNewPatientPhone('');
      setNewPatientNotes('');
      setNewPatientUid('');
      setTimeout(() => {
        setIsLinkPatientModalOpen(false);
        setLinkingSuccessMsg(null);
      }, 1200);
    } catch (err: any) {
      setLinkPatientErrors({ general: err.message || 'Failed to link patient' });
    } finally {
      setIsLinkingSubmitting(false);
    }
  };

  const handleRemovePatientLink = async (linkId: string) => {
    if (!confirm('Are you sure you want to unlink this patient record?')) return;
    await deletePatientLinkFromFirestore(linkId);
    setLinkedPatients((prev) => prev.filter((l) => l.id !== linkId));
    if (selectedLinkedPatientId === linkId) {
      setSelectedLinkedPatientId('');
    }
  };

  const handleReturnToDashboard = () => {
    setCurrentScreen('dashboard');
  };

  const handleCreateNewCase = () => {
    resetCaseForm();
    setCurrentScreen('selection');
  };

  const handleAttendantConsent = async (attendantUid: string, activeConsent: boolean) => {
    if (!currentUser || currentUser.role !== 'patient') return;
    setSavingAttendantUid(attendantUid);
    setHistoryError(null);
    setHistoryNotice(null);
    try {
      await dataStore.setPatientAttendantConsent(currentUser.uid, attendantUid, activeConsent);
      if (activeConsent) setAttendantUidInput('');
      setHistoryNotice(activeConsent ? 'Attendant linked with active consent.' : 'Attendant access revoked.');
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Could not update attendant consent.');
    } finally {
      setSavingAttendantUid(null);
    }
  };

  const openHistoryDetails = (record: EmergencyCaseRecord) => {
    const createdAt = new Date(record.createdAt);
    const status = isCaseCompletedStatus(record.status)
      ? 'Completed'
      : String(record.status || '').toUpperCase() === 'CANCELLED'
        ? 'Cancelled'
        : String(record.status || '').toUpperCase() === 'REJECTED'
          ? 'Rejected'
          : record.status || 'Active';
    const resourceNames: Record<string, string> = {
      bed: 'Hospital Bed',
      icu: 'ICU',
      blood: 'Blood',
      oxygen: 'Oxygen',
      ambulance: 'Ambulance',
      doctor: 'Doctor'
    };
    setSelectedDashboardCase({
      ...record,
      caseId: record.caseId,
      patientUid: record.patientUid || record.patientId || currentUser?.uid,
      status,
      createdAt: createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      dateStr: createdAt.toLocaleDateString(),
      patientName: record.patientName,
      patientAge: String(record.patientAge),
      patientGender: record.patientGender,
      patientBloodGroup: record.patientBloodGroup || 'Not provided',
      patientCondition: record.conditionSummary || record.patientCondition || 'Emergency Medical Request',
      attendantName: record.attendant?.name || 'Not provided',
      attendantRelation: record.attendant?.relation || 'Not provided',
      attendantPhone: record.attendant?.phone || 'Not provided',
      incidentAddress: record.location?.address || 'Not provided',
      triagePriority: normalizeTriagePriority(record.urgencyLevel),
      emergencyDescription: record.conditionSummary || record.patientCondition || 'Emergency Medical Request',
      providerName: record.assignedHospitalName || record.matchedHospitalName || 'Not assigned',
      providerDetails: 'Emergency case record',
      providerRating: 'Verified provider',
      resourcesNeeded: record.resourcesNeeded || [],
      resourcesList: (record.resourcesNeeded || []).map((resource) => resourceNames[resource] || resource),
      individualStatuses: (record.resourceRequests || []).map((request) => ({
        resource: request.resourceType,
        detail: request.details.notes || request.details.urgency || '',
        status: String(request.status).replaceAll('_', ' '),
        code: ['COMPLETED', 'completed'].includes(String(request.status)) ? 'completed' :
          ['ACCEPTED', 'accepted'].includes(String(request.status)) ? 'reserved' : 'pending',
        updatedAt: request.updatedAt || ''
      }))
    });
    setSelectedCaseFromHistory(true);
  };

  const openFeedbackForHistoryRecord = (record: EmergencyCaseRecord) => {
    const existing = casesList.find((c) => c.caseId === record.caseId);
    if (existing) {
      setFeedbackModalCase(existing);
      return;
    }
    const createdAt = new Date(record.createdAt);
    setFeedbackModalCase({
      ...record,
      caseId: record.caseId,
      patientUid: record.patientUid || record.patientId || currentUser?.uid,
      status: record.status,
      createdAt: createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      dateStr: createdAt.toLocaleDateString(),
      patientName: record.patientName,
      patientAge: String(record.patientAge || ''),
      patientGender: record.patientGender || 'Unknown',
      patientBloodGroup: record.patientBloodGroup || 'Unknown',
      patientCondition: record.conditionSummary || record.patientCondition || 'Emergency Medical Request',
      attendantName: record.attendant?.name || currentUser?.displayName || 'Patient',
      attendantRelation: record.attendant?.relation || 'Self',
      attendantPhone: record.attendant?.phone || currentUser?.phone || '',
      incidentAddress: record.location?.address || 'Not provided',
      triagePriority: normalizeTriagePriority(record.urgencyLevel),
      emergencyDescription: record.conditionSummary || record.patientCondition || 'Emergency Medical Request',
      providerName: record.assignedHospitalName || record.matchedHospitalName || 'CareBridge Emergency Network',
      providerDetails: 'Emergency case record',
      providerRating: 'Verified provider',
      resourcesNeeded: record.resourcesNeeded || [],
      resourcesList: record.resourcesList || [],
      individualStatuses: record.individualStatuses || []
    });
  };

  const handleSelectHeaderNotification = (notif: NotificationItem) => {
    const targetCaseId = notif.relatedCaseId || notif.emergencyId;
    if (!targetCaseId) return;
    const isPatientOrAttendant =
      !activeRole ||
      activeRole === 'patient' ||
      activeRole === 'patientAttendant' ||
      activeRole === 'patient_attendant' ||
      activeRole === 'attendant';
    if (!isPatientOrAttendant) return;

    setCurrentScreen('dashboard');
    const matchedCase = casesList.find((c) => c.caseId === targetCaseId);
    if (
      matchedCase &&
      (notif.type === 'feedback_available' ||
        isCaseCompletedStatus(notif.newStatus) ||
        isCaseCompletedStatus(matchedCase.status))
    ) {
      setFeedbackModalCase(matchedCase);
    } else if (matchedCase) {
      setSelectedDashboardCase(matchedCase);
    }
  };

  return (
    <div className="min-h-screen w-screen bg-[#F0F4F8] text-slate-900 font-sans flex flex-col justify-between selection:bg-teal-100 selection:text-teal-900">
      {/* Global CareBridge Official Header & Notification Telemetry */}
      <Header
        onNavigateLanding={() => setCurrentScreen('landing')}
        onOpenLogin={() => setCurrentScreen('login')}
        onOpenSignup={() => setCurrentScreen('signup')}
        onSelectNotification={handleSelectHeaderNotification}
      />

      {/* Patient Email Verification Reminder Bar when navigating back to public site */}
      {needsEmailVerification && pendingVerificationUser && currentScreen === 'landing' && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-950 text-xs px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 z-30 font-sans">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Email verification pending</strong> for{' '}
              <span className="font-mono font-semibold">{pendingVerificationUser.email}</span>. Verify your email address to access the patient dashboard.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentScreen('login')}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              Verify Email
            </button>
            <button
              type="button"
              onClick={() => void clearPendingVerification()}
              className="px-2.5 py-1 rounded-lg border border-amber-300 hover:bg-amber-100 text-amber-900 font-semibold text-xs transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Administrative Inspection Bar (Visible Only When Authenticated As Coordinator/Admin) */}
      {currentUser?.role === 'admin' && (
        <div className="bg-[#0b2849] text-white text-xs px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-blue-950 z-30 font-sans">
          <div className="flex items-center gap-2">
            <span className="font-bold uppercase tracking-wider text-[10px] bg-purple-600 px-2 py-0.5 rounded text-white font-mono">
              Central Coordinator Oversight
            </span>
          </div>

          <div className="flex items-center gap-2 font-medium text-xs">
            <button
              onClick={() => setCurrentScreen('landing')}
              className={`px-2 py-0.5 rounded transition-colors ${
                currentScreen === 'landing' ? 'bg-teal-400 text-slate-900 font-bold' : 'text-slate-300 hover:text-white'
              }`}
            >
              Public Portal
            </button>
            <span className="text-slate-400">/</span>
            <button
              onClick={() => setCurrentScreen('dashboard')}
              className={`px-2 py-0.5 rounded transition-colors ${
                currentScreen === 'dashboard' ? 'bg-teal-400 text-slate-900 font-bold' : 'text-slate-300 hover:text-white'
              }`}
            >
              Admin Dashboard
            </button>
          </div>
        </div>
      )}

      {/* PUBLIC LANDING PAGE (First-Time Visitor Experience) */}
      {currentScreen === 'landing' && (
        <LandingPage
          onStartEmergency={() => {
            if (!currentUser) {
              setCurrentScreen('login');
            } else {
              setCurrentScreen('selection');
            }
          }}
          onOpenLogin={() => setCurrentScreen('login')}
          onOpenSignup={() => setCurrentScreen('signup')}
        />
      )}

      {/* AUTHENTICATION VIEW (Dedicated Login / Sign Up / Forgot Password) */}
      {(currentScreen === 'login' || currentScreen === 'signup' || currentScreen === 'forgot') && (
        <AuthPage
          initialMode={currentScreen}
          onNavigateHome={() => setCurrentScreen('landing')}
          onSuccessRedirect={() => setCurrentScreen('dashboard')}
        />
      )}


      {/* ============================================================== */}
      {/* SCREEN B: EMERGENCY RESOURCE SELECTION (Matches Screenshot 2)   */}
      {/* ============================================================== */}
      {currentScreen === 'selection' && (
        <div className="flex-1 flex flex-col relative overflow-y-auto">
          {/* Top Bar with CareBridge Logo & Title */}
          <div className="bg-[#EEF3F8] px-6 py-4 flex flex-wrap items-center justify-between border-b border-slate-200 z-10">
            <div className="flex items-center gap-3">
              <CareBridgeLogoIcon className="h-9 w-9" />
              <span className="text-2xl font-bold tracking-tight text-[#0F3868]">CareBridge</span>
              <span className="text-slate-400 text-xl font-light">|</span>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F3868] tracking-tight">
                Emergency Resource Selection
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentScreen('login')}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white px-3 py-1.5 rounded-lg border border-slate-300 shadow-2xs transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Login</span>
              </button>
            </div>
          </div>

          {/* Main Body with Blue Band Accent */}
          <div className="flex-1 relative p-4 sm:p-6 lg:p-10 flex flex-col justify-between">
            {/* Background Blue Band across Middle */}
            <div className="absolute inset-x-0 top-16 bottom-16 bg-[#0F4C81] z-0 pointer-events-none"></div>

            {/* Foreground Two Panels Grid: strictly side-by-side on desktop and laptop screens (md:grid-cols-2) */}
            <div className="relative z-10 w-full max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 items-stretch my-auto">
              
              {/* PANEL 1: "1. Select Resources" (Left White Card) */}
              <div className="bg-white rounded-3xl shadow-xl p-6 sm:p-7 border border-slate-100 flex flex-col justify-between">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-5 tracking-tight">
                    1. Select Resources
                  </h2>

                  {/* Resource Cards Layout: Row 1 (3 items), Row 2 (2 items centered) */}
                  <div className="space-y-3.5">
                    {/* Top Row: 3 items with equal width */}
                    <div className="grid grid-cols-3 gap-3.5">
                      {/* Hospital Beds */}
                      <div
                        onClick={() => toggleResource('beds')}
                        className={`relative cursor-pointer rounded-2xl p-3 flex flex-col items-center justify-between text-center transition-all h-32 sm:h-34 border-2 ${
                          selectedResources.beds
                            ? 'bg-[#00707E] text-white border-[#00707E] shadow-md'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-teal-300'
                        }`}
                      >
                        {selectedResources.beds && (
                          <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-white text-[#00707E] flex items-center justify-center shadow-xs">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </div>
                        )}
                        <HospitalBedIcon isSelected={selectedResources.beds} />
                        <span className="text-xs font-bold leading-tight mt-1">Hospital Beds</span>
                      </div>

                      {/* ICU Facilities */}
                      <div
                        onClick={() => toggleResource('icu')}
                        className={`relative cursor-pointer rounded-2xl p-3 flex flex-col items-center justify-between text-center transition-all h-32 sm:h-34 border-2 ${
                          selectedResources.icu
                            ? 'bg-white text-slate-900 border-[#00707E] shadow-md'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-teal-300'
                        }`}
                      >
                        {selectedResources.icu && (
                          <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-[#00707E] text-white flex items-center justify-center shadow-xs">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </div>
                        )}
                        <IcuFacilityIcon isSelected={false} />
                        <span className="text-xs font-bold leading-tight mt-1">ICU Facilities</span>
                      </div>

                      {/* Blood */}
                      <div
                        onClick={() => toggleResource('blood')}
                        className={`relative cursor-pointer rounded-2xl p-3 flex flex-col items-center justify-between text-center transition-all h-32 sm:h-34 border-2 ${
                          selectedResources.blood
                            ? 'bg-white text-slate-900 border-[#00707E] shadow-md'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-teal-300'
                        }`}
                      >
                        {selectedResources.blood && (
                          <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-[#00707E] text-white flex items-center justify-center shadow-xs">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </div>
                        )}
                        <BloodDropIcon isSelected={false} />
                        <span className="text-xs font-bold leading-tight mt-1">Blood</span>
                      </div>
                    </div>

                    {/* Bottom Row: 3 items with equal width */}
                    <div className="grid grid-cols-3 gap-3.5">
                      {/* Oxygen */}
                      <div
                        onClick={() => toggleResource('oxygen')}
                        className={`relative cursor-pointer rounded-2xl p-3 flex flex-col items-center justify-between text-center transition-all h-32 sm:h-34 border-2 ${
                          selectedResources.oxygen
                            ? 'bg-[#00707E] text-white border-[#00707E] shadow-md'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-teal-300'
                        }`}
                      >
                        {selectedResources.oxygen && (
                          <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-white text-[#00707E] flex items-center justify-center shadow-xs">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </div>
                        )}
                        <OxygenTankIcon isSelected={selectedResources.oxygen} />
                        <span className="text-xs font-bold leading-tight mt-1">Oxygen Supply</span>
                      </div>

                      {/* Ambulance Services */}
                      <div
                        onClick={() => toggleResource('ambulance')}
                        className={`relative cursor-pointer rounded-2xl p-3 flex flex-col items-center justify-between text-center transition-all h-32 sm:h-34 border-2 ${
                          selectedResources.ambulance
                            ? 'bg-[#00707E] text-white border-[#00707E] shadow-md'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-teal-300'
                        }`}
                      >
                        {selectedResources.ambulance && (
                          <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-white text-[#00707E] flex items-center justify-center shadow-xs">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </div>
                        )}
                        <AmbulanceVehicleIcon isSelected={selectedResources.ambulance} />
                        <span className="text-xs font-bold leading-tight mt-1">Ambulance</span>
                      </div>

                      {/* Doctor Assistance */}
                      <div
                        onClick={() => toggleResource('doctor')}
                        className={`relative cursor-pointer rounded-2xl p-3 flex flex-col items-center justify-between text-center transition-all h-32 sm:h-34 border-2 ${
                          selectedResources.doctor
                            ? 'bg-[#00707E] text-white border-[#00707E] shadow-md'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-teal-300'
                        }`}
                      >
                        {selectedResources.doctor && (
                          <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-white text-[#00707E] flex items-center justify-center shadow-xs">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </div>
                        )}
                        <DoctorAssistanceIcon isSelected={selectedResources.doctor} />
                        <span className="text-xs font-bold leading-tight mt-1">Doctor Support</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                  Tip: Tap cards to toggle required resources for this emergency case.
                </div>
              </div>

              {/* PANEL 2: "2. Patient GPS Location & Nearby Available Hospitals (2 km Radius)" */}
              <div className="bg-[#EEF3F8] rounded-3xl shadow-xl p-5 sm:p-7 border border-slate-200/60 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-[#0F3868] tracking-tight">
                        2. Nearby Hospitals &amp; Live Availability
                      </h2>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Coordinate-based search within a <strong>{DEFAULT_SEARCH_RADIUS_KM} km radius</strong> with live Firestore bed &amp; ICU updates.
                      </p>
                    </div>
                    {coordinateSearchResult && (
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full shrink-0 border ${
                          coordinateSearchResult.usedOutsideRadiusFallback
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {coordinateSearchResult.usedOutsideRadiusFallback
                          ? `${coordinateSearchResult.displayedHospitals.length} Closest Outside ${DEFAULT_SEARCH_RADIUS_KM} km`
                          : `${coordinateSearchResult.eligibleWithinRadius.length} Eligible Within ${DEFAULT_SEARCH_RADIUS_KM} km`}
                      </span>
                    )}
                  </div>

                  {/* Primary GPS Permission Request + Manual Address / Coordinates Entry */}
                  <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs space-y-2.5 mb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleDetectLocation}
                        disabled={isLocating}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#00707E] hover:bg-[#005B66] disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
                      >
                        <Crosshair className={`h-4 w-4 ${isLocating ? 'animate-spin' : ''}`} />
                        <span>
                          {isLocating
                            ? 'Requesting GPS Location...'
                            : patientGpsReading?.source === 'gps'
                              ? 'Refresh My GPS Location'
                              : 'Use My Current GPS Location'}
                        </span>
                      </button>

                      {firestoreHospitals.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                          <Database className="h-3 w-3 text-emerald-600" />
                          <span>Firestore Live Sync Active</span>
                        </span>
                      )}
                    </div>

                    {/* Manual Street Address or Coordinates Input */}
                    <form onSubmit={handleManualAddressSubmit} className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                        <input
                          ref={manualAddressInputRef}
                          type="text"
                          value={manualAddressInput}
                          onChange={(e) => {
                            setManualAddressInput(e.target.value);
                            if (manualAddressError) setManualAddressError(null);
                          }}
                          placeholder="Or enter street address / lat, lng (e.g. 15.3524, 75.1328)..."
                          aria-label="Enter manual street address or latitude and longitude"
                          className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={isGeocodingManual}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white text-xs font-bold transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Search className="h-3.5 w-3.5" />
                        <span>{isGeocodingManual ? 'Locating...' : 'Locate'}</span>
                      </button>
                    </form>

                    {manualAddressError && (
                      <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                        <span>{manualAddressError}</span>
                      </div>
                    )}

                    {/* Permission / Status Notice */}
                    {locationNotice && !patientGpsReading && (
                      <div
                        role="status"
                        className={`text-xs font-medium px-3 py-2 rounded-xl flex items-start gap-2 border ${
                          gpsPermissionState === 'denied' || gpsPermissionState === 'unavailable' || gpsPermissionState === 'timeout'
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : 'bg-teal-50 text-teal-900 border-teal-200'
                        }`}
                      >
                        <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{locationNotice}</span>
                      </div>
                    )}
                  </div>

                  {/* Separate GPS Accuracy vs 2 km Search Radius Telemetry Card */}
                  {patientGpsReading && gpsAccuracyAssessment && (
                    <div
                      role={gpsAccuracyAssessment.tier === 'poor' ? 'alert' : 'status'}
                      className={`mb-3 rounded-2xl p-3.5 border text-xs space-y-2 shadow-2xs ${
                        gpsAccuracyAssessment.tier === 'good'
                          ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                          : gpsAccuracyAssessment.tier === 'caution'
                            ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                            : gpsAccuracyAssessment.tier === 'poor'
                              ? 'bg-red-50 border-red-300 text-red-950'
                              : 'bg-sky-50/80 border-sky-200 text-slate-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold bg-white/90 border border-slate-200 px-2 py-0.5 rounded-md text-[#0F3868]">
                            Lat: {patientGpsReading.lat.toFixed(5)}, Lng: {patientGpsReading.lng.toFixed(5)}
                          </span>
                          <span className="font-bold bg-white/90 border border-teal-200 text-[#00707E] px-2 py-0.5 rounded-md">
                            Search Radius: {DEFAULT_SEARCH_RADIUS_KM} km
                          </span>
                        </div>
                        <span
                          className={`font-extrabold px-2.5 py-0.5 rounded-full text-[11px] border ${
                            gpsAccuracyAssessment.tier === 'good'
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : gpsAccuracyAssessment.tier === 'caution'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : gpsAccuracyAssessment.tier === 'poor'
                                  ? 'bg-red-100 text-red-900 border-red-300'
                                  : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {gpsAccuracyAssessment.label}
                        </span>
                      </div>

                      <p className="text-[11px] leading-relaxed">
                        {gpsAccuracyAssessment.message}
                      </p>

                      {gpsAccuracyAssessment.recommendManualOrRetry && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleDetectLocation}
                            disabled={isLocating}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Retry Better GPS Fix</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => manualAddressInputRef.current?.focus()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-red-300 text-red-800 text-[11px] font-bold cursor-pointer"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>Enter Manual Address</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Interactive Map Header & Toggle */}
                  <div className="mb-3">
                    <div className="flex items-center justify-between mb-1.5 px-1">
                      <span className="text-xs font-bold text-[#0F3868] flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#00707E]" />
                        <span>
                          {patientGpsReading
                            ? 'Interactive Map — Your Location & Nearby Hospitals'
                            : 'Interactive Map (Enable GPS or Locate Address to Pin Your Position)'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowMap(!showMap)}
                        className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 px-2 py-0.5 rounded bg-white border border-slate-200 cursor-pointer"
                      >
                        {showMap ? 'Hide Map' : 'Show Map'}
                      </button>
                    </div>
                    {showMap && (
                      <NearbyHospitalsMap
                        patientLocation={patientGpsReading}
                        accuracyAssessment={gpsAccuracyAssessment}
                        hospitals={nearbyHospitals.length > 0 ? nearbyHospitals : allMergedHospitals.slice(0, 6)}
                        nearbyResources={
                          nearbyFirestoreResources.withinRadius.length > 0
                            ? nearbyFirestoreResources.withinRadius
                            : nearbyFirestoreResources.outsideRadiusFallback
                        }
                        selectedHospitalId={selectedProviderId}
                        onSelectHospital={handleSelectProvider}
                        searchRadiusKm={DEFAULT_SEARCH_RADIUS_KM}
                      />
                    )}
                  </div>

                  {/* Prompt before GPS / manual coordinates are provided */}
                  {!patientGpsReading ? (
                    <div className="bg-white rounded-2xl p-6 text-center border border-dashed border-teal-300 mb-4 space-y-2.5">
                      <div className="w-12 h-12 mx-auto rounded-2xl bg-teal-50 border border-teal-200 text-[#00707E] flex items-center justify-center">
                        <Navigation className="h-6 w-6" />
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Share GPS Location to Calculate Real Distances
                      </h3>
                      <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                        Click <strong>Use My Current GPS Location</strong> above to grant location access, capture your actual latitude and longitude, and view eligible hospitals within a <strong>{DEFAULT_SEARCH_RADIUS_KM} km radius</strong> — or enter your street address / coordinates manually.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Fallback Notice if no eligible hospital exists within 2 km */}
                      {coordinateSearchResult?.usedOutsideRadiusFallback && (
                        <div className="mb-3 p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-950 text-xs flex items-start gap-2.5">
                          <AlertTriangle className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-bold">
                              No eligible hospital with your selected resources was found within {DEFAULT_SEARCH_RADIUS_KM} km.
                            </p>
                            <p className="text-[11px] text-indigo-800 mt-0.5">
                              Showing the closest eligible hospitals outside the {DEFAULT_SEARCH_RADIUS_KM} km radius sorted by exact geographical distance so you still have options.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Eligible Hospitals List (Within 2 km or Closest Fallback Outside 2 km) */}
                      <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1 mb-3 scrollbar-thin">
                        {nearbyHospitals.length === 0 ? (
                          <div className="bg-white rounded-2xl p-6 text-center border border-slate-200 text-xs text-slate-500">
                            No eligible hospitals match the currently toggled resources. Try adjusting your resource toggles on the left.
                          </div>
                        ) : (
                          nearbyHospitals.map((hospital) => {
                            const isSelected = selectedProviderId === hospital.id;
                            const isWithin2Km = hospital.withinSearchRadius ?? hospital.distanceKm <= DEFAULT_SEARCH_RADIUS_KM;
                            const originStr = `${patientGpsReading.lat},${patientGpsReading.lng}`;
                            return (
                              <div
                                key={hospital.id}
                                className={`p-3.5 rounded-2xl bg-white border transition-all ${
                                  isSelected
                                    ? 'border-[#00707E] ring-2 ring-[#00707E]/30 shadow-sm bg-teal-50/20'
                                    : 'border-slate-200/80 hover:border-slate-300 shadow-2xs'
                                }`}
                              >
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                                      <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug">
                                        {hospital.name}
                                      </h3>
                                      <span
                                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                          isWithin2Km
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                            : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                        }`}
                                      >
                                        {isWithin2Km
                                          ? `Within ${DEFAULT_SEARCH_RADIUS_KM} km`
                                          : `Outside ${DEFAULT_SEARCH_RADIUS_KM} km`}
                                      </span>
                                      {hospital.isLiveFirestoreData && (
                                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                                          <Database className="w-2.5 h-2.5" /> Live Firestore
                                        </span>
                                      )}
                                    </div>

                                    <p className="text-xs text-slate-600 flex items-start gap-1 mb-1">
                                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                                      <span>{hospital.address}</span>
                                    </p>

                                    <p className="text-xs font-bold text-[#00707E] mb-2">
                                      {formatDistanceKm(hospital.distanceKm)} from your location • Est. travel: ~{hospital.etaMins} mins
                                    </p>

                                    {/* General Beds & ICU Beds Availability Highlight Row */}
                                    <div className="grid grid-cols-2 gap-2 mb-2">
                                      <div className="px-2.5 py-1.5 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-between text-xs">
                                        <span className="inline-flex items-center gap-1 font-semibold text-teal-900">
                                          <Bed className="h-3.5 w-3.5 text-teal-700" />
                                          General Beds
                                        </span>
                                        <span className="font-extrabold text-teal-950">
                                          {hospital.availableResources.beds}
                                          <span className="text-[10px] font-medium text-teal-700">
                                            /{hospital.availableResources.totalBeds}
                                          </span>
                                        </span>
                                      </div>

                                      <div className="px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-between text-xs">
                                        <span className="inline-flex items-center gap-1 font-semibold text-indigo-900">
                                          <HeartPulse className="h-3.5 w-3.5 text-indigo-600" />
                                          ICU Beds
                                        </span>
                                        <span className="font-extrabold text-indigo-950">
                                          {hospital.availableResources.icu}
                                          <span className="text-[10px] font-medium text-indigo-700">
                                            /{hospital.availableResources.totalIcu}
                                          </span>
                                        </span>
                                      </div>
                                    </div>

                                    {/* Secondary Resources Summary */}
                                    <div className="flex flex-wrap gap-1.5 mb-2">
                                      {typeof hospital.availableResources.ventilators === 'number' && hospital.availableResources.ventilators > 0 && (
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                                          Ventilators: {hospital.availableResources.ventilators}
                                        </span>
                                      )}
                                      {hospital.availableResources.bloodUnits > 0 && (
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 text-rose-900 border border-rose-200">
                                          Blood: {hospital.availableResources.bloodUnits} units
                                        </span>
                                      )}
                                      {hospital.availableResources.oxygenTanks > 0 && (
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-900 border border-cyan-200">
                                          Oxygen: {hospital.availableResources.oxygenTanks} tanks
                                        </span>
                                      )}
                                      {hospital.availableResources.ambulances > 0 && (
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200">
                                          Ambulances: {hospital.availableResources.ambulances}
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                                      <span>Updated: <span className="font-semibold text-slate-700">{hospital.latestUpdate}</span></span>
                                      <span>•</span>
                                      <a
                                        href={getGoogleMapsDirectionsUrl(hospital, originStr)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[#00707E] font-semibold hover:underline inline-flex items-center gap-0.5"
                                      >
                                        Directions <ExternalLink className="h-2.5 w-2.5" />
                                      </a>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleSelectProvider(hospital.id)}
                                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs shrink-0 self-start sm:self-center cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#0F3868] text-white ring-2 ring-teal-400'
                                        : 'bg-[#00707E] hover:bg-[#005B66] text-white'
                                    }`}
                                  >
                                    {isSelected ? 'Selected ✓' : 'Select Hospital'}
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Nearby Live Firestore Emergency Resources (Blood Banks, Oxygen, Ambulances) */}
                      {(nearbyFirestoreResources.withinRadius.length > 0 ||
                        nearbyFirestoreResources.outsideRadiusFallback.length > 0) && (
                        <div className="mb-4 bg-white rounded-2xl p-3.5 border border-slate-200/80 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <Database className="h-3.5 w-3.5 text-[#00707E]" />
                              <span>
                                {nearbyFirestoreResources.withinRadius.length > 0
                                  ? `Live Emergency Resources Within ${DEFAULT_SEARCH_RADIUS_KM} km`
                                  : `Nearest Live Emergency Resources (Outside ${DEFAULT_SEARCH_RADIUS_KM} km)`}
                              </span>
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(nearbyFirestoreResources.withinRadius.length > 0
                              ? nearbyFirestoreResources.withinRadius
                              : nearbyFirestoreResources.outsideRadiusFallback.slice(0, 4)
                            ).map((res) => (
                              <div
                                key={res.id}
                                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] space-y-0.5"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-bold text-slate-900 truncate flex items-center gap-1">
                                    {res.resourceKind === 'bloodBank' && <Droplet className="h-3 w-3 text-rose-600 shrink-0" />}
                                    {res.resourceKind === 'oxygenProvider' && <Wind className="h-3 w-3 text-sky-600 shrink-0" />}
                                    {res.resourceKind === 'ambulanceProvider' && <Truck className="h-3 w-3 text-amber-600 shrink-0" />}
                                    <span className="truncate">{res.name}</span>
                                  </span>
                                  <span className="font-mono font-bold text-[#00707E] shrink-0">
                                    {formatDistanceKm(res.distanceKm)}
                                  </span>
                                </div>
                                <p className="text-slate-600">{res.availabilitySummary}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Confirm & Proceed Button */}
                <button
                  type="button"
                  onClick={() => setCurrentScreen('case-details')}
                  className="w-full py-3.5 px-6 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white font-bold text-sm sm:text-base shadow-md transition-all active:scale-[0.99] text-center cursor-pointer"
                >
                  {selectedHospital
                    ? `Confirm & Proceed with ${selectedHospital.name}`
                    : 'Confirm & Proceed with Selection'}
                </button>
              </div>

            </div>

            {/* Mandatory Availability Disclaimer (Exact match to screenshot bottom note) */}
            <div className="relative z-10 text-center py-3 text-xs sm:text-sm text-slate-700 font-medium">
              *All availability data is real-time and reported by registered providers.*
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SCREEN C: EMERGENCY CASE DETAILS (Task 1.5)                     */}
      {/* ============================================================== */}
      {currentScreen === 'case-details' && (
        <div className="flex-1 flex flex-col relative overflow-y-auto">
          {/* Top Bar with CareBridge Logo & Title */}
          <div className="bg-[#EEF3F8] px-6 py-4 flex flex-wrap items-center justify-between border-b border-slate-200 z-10">
            <div className="flex items-center gap-3">
              <CareBridgeLogoIcon className="h-9 w-9" />
              <span className="text-2xl font-bold tracking-tight text-[#0F3868]">CareBridge</span>
              <span className="text-slate-400 text-xl font-light">|</span>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F3868] tracking-tight">
                Emergency Case Details
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentScreen('selection')}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white px-3 py-1.5 rounded-lg border border-slate-300 shadow-2xs transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Resource Selection</span>
              </button>
            </div>
          </div>

          {/* Main Body with Blue Band Accent */}
          <div className="flex-1 relative p-4 sm:p-6 lg:p-8 flex flex-col justify-between">
            {/* Background Blue Band across Middle */}
            <div className="absolute inset-x-0 top-16 bottom-16 bg-[#0F4C81] z-0 pointer-events-none"></div>

            {/* Main Two-Column Layout */}
            <div className="relative z-10 w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start my-auto">
              
              {/* LEFT COLUMN: Case Intake & Clinical Triage Form (7 Columns) */}
              <div className="lg:col-span-7 bg-white rounded-3xl shadow-xl p-6 sm:p-7 border border-slate-100">
                
                {/* Form Header */}
                <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 text-[#00707E] flex items-center justify-center shrink-0">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                        Emergency Patient Intake & Triage
                      </h2>
                      <p className="text-xs text-slate-500">
                        Please provide accurate clinical and contact details for emergency dispatch.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold font-mono px-2.5 py-1 rounded bg-teal-50 text-[#00707E] border border-teal-200 shrink-0 hidden sm:inline-block">
                    Step 3 of 3
                  </span>
                </div>

                <form onSubmit={handleSubmitCase} className="space-y-5">
                  
                  {/* SECTION 1: PATIENT INFORMATION */}
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-[#00707E]" />
                      <span>1. Patient Information</span>
                    </h3>

                    <div className="space-y-3">
                      {/* Patient Self Role: Auto-retrieved profile banner */}
                      {currentUser?.role === 'patient' && (
                        <div className="bg-teal-50/90 border border-teal-200 rounded-2xl p-4">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="h-4 w-4 text-[#00707E]" />
                              <span className="font-bold text-xs text-teal-950 uppercase tracking-wide">
                                Verified Patient Account Profile
                              </span>
                            </div>
                            <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-teal-300 text-teal-800 font-bold">
                              ID: {currentUser.uid}
                            </span>
                          </div>
                          <p className="text-xs text-teal-800 mb-3">
                            Emergency request initiated for yourself. Your patient record is automatically linked and verified.
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-white p-3 rounded-xl border border-teal-100 shadow-2xs">
                            <div>
                              <span className="text-slate-400 text-[10px] block font-medium">Patient Name</span>
                              <span className="font-bold text-slate-900">{currentUser.displayName || patientName || 'Patient'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 text-[10px] block font-medium">Patient ID</span>
                              <span className="font-mono text-xs font-semibold text-slate-800 truncate block">{currentUser.uid}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 text-[10px] block font-medium">Blood Group</span>
                              <span className="font-bold text-red-600">{patientBloodGroup || 'Unknown'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 text-[10px] block font-medium">Contact Phone</span>
                              <span className="font-semibold text-slate-800">{patientPhone || currentUser.phone || 'On file'}</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Attendant Role: Linked Patient Quick-Select or Link Prompt */}
                      {currentUser?.role !== 'patient' && (
                        linkedPatients.length > 0 ? (
                          <div className="bg-teal-50/80 border border-teal-200 rounded-xl p-3.5 space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                                <Users className="h-3.5 w-3.5 text-[#00707E]" />
                                <span>Select from Authorized Linked Patients:</span>
                              </label>
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full">
                                <ShieldCheck className="h-3 w-3" />
                                <span>Active Consent Verified</span>
                              </span>
                            </div>
                            <select
                              value={selectedLinkedPatientId}
                              onChange={(e) => {
                                const selected = linkedPatients.find((p) => p.id === e.target.value);
                                if (selected) {
                                  setSelectedLinkedPatientId(selected.id);
                                  setPatientName(selected.patientName);
                                  setPatientId(selected.patientUid);
                                  setPatientAge(String(selected.patientAge));
                                  setPatientGender(selected.patientGender);
                                  setPatientBloodGroup(selected.patientBloodGroup || 'Unknown');
                                  setAttendantRelation(selected.relationship || 'Guardian');
                                  if (selected.emergencyContactPhone) {
                                    setPatientPhone(selected.emergencyContactPhone);
                                    setContactPhone(selected.emergencyContactPhone);
                                  }
                                  if (selected.medicalNotes) setPatientCondition(selected.medicalNotes);
                                  if (formErrors.patientName) setFormErrors((prev) => ({ ...prev, patientName: '' }));
                                  if (formErrors.patientAge) setFormErrors((prev) => ({ ...prev, patientAge: '' }));
                                  if (formErrors.authorization) setFormErrors((prev) => ({ ...prev, authorization: '' }));
                                  if (formErrors.consent) setFormErrors((prev) => ({ ...prev, consent: '' }));
                                }
                              }}
                              className="w-full px-3 py-2 text-xs bg-white border border-teal-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-800"
                            >
                              {linkedPatients.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.patientName} (ID: {p.patientUid} • {p.relationship} • {p.patientAge}y • {p.patientBloodGroup})
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2">
                              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                              <div>
                                <p className="font-bold">No linked patients with active consent found</p>
                                <p className="text-amber-800 mt-0.5">
                                  You must link an authorized patient and record consent before creating an emergency case on their behalf.
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsLinkPatientModalOpen(true)}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 transition-colors shadow-2xs"
                            >
                              + Link Patient
                            </button>
                          </div>
                        )
                      )}

                      {/* Patient Full Name */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Patient Full Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={patientName}
                          onChange={(e) => {
                            setPatientName(e.target.value);
                            if (formErrors.patientName) setFormErrors((prev) => ({ ...prev, patientName: '' }));
                          }}
                          placeholder="e.g. Ramesh Kumar"
                          className={`w-full px-3.5 py-2 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900 ${
                            formErrors.patientName ? 'border-red-500 bg-red-50/20' : 'border-slate-300'
                          }`}
                        />
                        {formErrors.patientName && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> {formErrors.patientName}
                          </p>
                        )}
                      </div>

                      {/* Age, Gender & Blood Group Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* Age */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Age (Years) <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="125"
                            value={patientAge}
                            onChange={(e) => {
                              setPatientAge(e.target.value);
                              if (formErrors.patientAge) setFormErrors((prev) => ({ ...prev, patientAge: '' }));
                            }}
                            placeholder="e.g. 42"
                            className={`w-full px-3.5 py-2 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900 ${
                              formErrors.patientAge ? 'border-red-500 bg-red-50/20' : 'border-slate-300'
                            }`}
                          />
                          {formErrors.patientAge && (
                            <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                              <AlertCircle className="h-3 w-3" /> {formErrors.patientAge}
                            </p>
                          )}
                        </div>

                        {/* Gender */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Gender <span className="text-red-500">*</span>
                          </label>
                          <select
                            value={patientGender}
                            onChange={(e) => setPatientGender(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                          >
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>

                        {/* Blood Group */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Blood Group
                          </label>
                          <select
                            value={patientBloodGroup}
                            onChange={(e) => {
                              setPatientBloodGroup(e.target.value);
                              if (formErrors.bloodGroup) setFormErrors((prev) => ({ ...prev, bloodGroup: '' }));
                            }}
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                          >
                            <option value="A+">A+</option>
                            <option value="A-">A-</option>
                            <option value="B+">B+</option>
                            <option value="B-">B-</option>
                            <option value="AB+">AB+</option>
                            <option value="AB-">AB-</option>
                            <option value="O+">O+</option>
                            <option value="O-">O-</option>
                            <option value="Unknown">Unknown</option>
                          </select>
                        </div>
                      </div>

                      {/* Primary Complaint / Condition */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Primary Medical Condition / Chief Complaint <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={patientCondition}
                          onChange={(e) => {
                            setPatientCondition(e.target.value);
                            if (formErrors.patientCondition) setFormErrors((prev) => ({ ...prev, patientCondition: '' }));
                          }}
                          placeholder="e.g. Acute chest pain, shortness of breath, trauma"
                          className={`w-full px-3.5 py-2 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900 ${
                            formErrors.patientCondition ? 'border-red-500 bg-red-50/20' : 'border-slate-300'
                          }`}
                        />
                        {formErrors.patientCondition && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> {formErrors.patientCondition}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* SECTION 2: EMERGENCY INFORMATION */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 text-[#00707E]" />
                      <span>2. Emergency Information</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Emergency Category */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Emergency Category <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={emergencyCategory}
                          onChange={(e) => setEmergencyCategory(e.target.value as EmergencyCategory)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                        >
                          <option value="Accident">Accident</option>
                          <option value="Cardiac emergency">Cardiac emergency</option>
                          <option value="Respiratory emergency">Respiratory emergency</option>
                          <option value="Medical emergency">Medical emergency</option>
                          <option value="Trauma">Trauma</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      {/* Emergency Priority */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Emergency Priority Level <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={emergencyPriority}
                          onChange={(e) => {
                            const p = e.target.value as 'Critical' | 'High' | 'Medium' | 'Low';
                            setEmergencyPriority(p);
                            if (p === 'Critical') setTriagePriority('immediate');
                            else if (p === 'High') setTriagePriority('emergency');
                            else if (p === 'Medium') setTriagePriority('urgent');
                            else setTriagePriority('semi-urgent');
                          }}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                        >
                          <option value="Critical">Critical (Immediate resuscitation)</option>
                          <option value="High">High (Urgent intervention within 15m)</option>
                          <option value="Medium">Medium (Stabilization within 30m)</option>
                          <option value="Low">Low (Routine emergency care)</option>
                        </select>
                      </div>
                    </div>

                    {/* Clinical Urgency Badges */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <div
                        onClick={() => {
                          setTriagePriority('immediate');
                          setEmergencyPriority('Critical');
                        }}
                        className={`cursor-pointer rounded-xl p-2.5 border-2 text-left transition-all ${
                          emergencyPriority === 'Critical'
                            ? 'border-red-600 bg-red-50 ring-2 ring-red-400/20'
                            : 'border-slate-200 bg-white hover:border-red-300'
                        }`}
                      >
                        <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-red-600 text-white">Critical</span>
                        <div className="font-bold text-xs text-red-950 mt-1">Level 1 Immediate</div>
                      </div>
                      <div
                        onClick={() => {
                          setTriagePriority('emergency');
                          setEmergencyPriority('High');
                        }}
                        className={`cursor-pointer rounded-xl p-2.5 border-2 text-left transition-all ${
                          emergencyPriority === 'High'
                            ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400/20'
                            : 'border-slate-200 bg-white hover:border-amber-300'
                        }`}
                      >
                        <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-600 text-white">High</span>
                        <div className="font-bold text-xs text-amber-950 mt-1">Level 2 Emergency</div>
                      </div>
                      <div
                        onClick={() => {
                          setTriagePriority('urgent');
                          setEmergencyPriority('Medium');
                        }}
                        className={`cursor-pointer rounded-xl p-2.5 border-2 text-left transition-all ${
                          emergencyPriority === 'Medium'
                            ? 'border-yellow-500 bg-yellow-50 ring-2 ring-yellow-400/20'
                            : 'border-slate-200 bg-white hover:border-yellow-300'
                        }`}
                      >
                        <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-yellow-600 text-white">Medium</span>
                        <div className="font-bold text-xs text-yellow-950 mt-1">Level 3 Urgent</div>
                      </div>
                      <div
                        onClick={() => {
                          setTriagePriority('semi-urgent');
                          setEmergencyPriority('Low');
                        }}
                        className={`cursor-pointer rounded-xl p-2.5 border-2 text-left transition-all ${
                          emergencyPriority === 'Low'
                            ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400/20'
                            : 'border-slate-200 bg-white hover:border-emerald-300'
                        }`}
                      >
                        <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-600 text-white">Low</span>
                        <div className="font-bold text-xs text-emerald-950 mt-1">Level 4 Routine</div>
                      </div>
                    </div>

                    {/* Emergency Description */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Emergency Clinical Description & Vitals <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        rows={3}
                        value={emergencyDescription}
                        onChange={(e) => {
                          setEmergencyDescription(e.target.value);
                          if (formErrors.emergencyDescription) setFormErrors((prev) => ({ ...prev, emergencyDescription: '' }));
                        }}
                        placeholder="Describe present symptoms, injury mechanism, current vitals, and necessary on-scene care..."
                        className={`w-full px-3.5 py-2 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900 ${
                          formErrors.emergencyDescription ? 'border-red-500 bg-red-50/20' : 'border-slate-300'
                        }`}
                      />
                      {formErrors.emergencyDescription && (
                        <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                          <AlertCircle className="h-3 w-3" /> {formErrors.emergencyDescription}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* SECTION 3: REQUIRED SERVICES & SPECIFICATIONS */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-[#00707E]" />
                        <span>3. Required Services (Multi-Select)</span> <span className="text-red-500">*</span>
                      </h3>
                      <span className="text-[11px] text-slate-400">Select all that apply</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <label className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-all ${
                        selectedResources.beds ? 'bg-teal-50 border-[#00707E] text-teal-950 font-bold' : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        <input
                          type="checkbox"
                          checked={selectedResources.beds || false}
                          onChange={() => toggleResource('beds')}
                          className="rounded text-[#00707E] focus:ring-[#00707E]"
                        />
                        <span className="text-xs">Hospital Bed</span>
                      </label>

                      <label className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-all ${
                        selectedResources.icu ? 'bg-teal-50 border-[#00707E] text-teal-950 font-bold' : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        <input
                          type="checkbox"
                          checked={selectedResources.icu || false}
                          onChange={() => toggleResource('icu')}
                          className="rounded text-[#00707E] focus:ring-[#00707E]"
                        />
                        <span className="text-xs">ICU Facility</span>
                      </label>

                      <label className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-all ${
                        selectedResources.blood ? 'bg-teal-50 border-[#00707E] text-teal-950 font-bold' : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        <input
                          type="checkbox"
                          checked={selectedResources.blood || false}
                          onChange={() => toggleResource('blood')}
                          className="rounded text-[#00707E] focus:ring-[#00707E]"
                        />
                        <span className="text-xs">Blood Requirement</span>
                      </label>

                      <label className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-all ${
                        selectedResources.oxygen ? 'bg-teal-50 border-[#00707E] text-teal-950 font-bold' : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        <input
                          type="checkbox"
                          checked={selectedResources.oxygen || false}
                          onChange={() => toggleResource('oxygen')}
                          className="rounded text-[#00707E] focus:ring-[#00707E]"
                        />
                        <span className="text-xs">Oxygen Supply</span>
                      </label>

                      <label className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-all ${
                        selectedResources.ambulance ? 'bg-teal-50 border-[#00707E] text-teal-950 font-bold' : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        <input
                          type="checkbox"
                          checked={selectedResources.ambulance || false}
                          onChange={() => toggleResource('ambulance')}
                          className="rounded text-[#00707E] focus:ring-[#00707E]"
                        />
                        <span className="text-xs">Ambulance</span>
                      </label>

                      <label className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-all ${
                        selectedResources.doctor ? 'bg-teal-50 border-[#00707E] text-teal-950 font-bold' : 'bg-white border-slate-200 text-slate-700'
                      }`}>
                        <input
                          type="checkbox"
                          checked={selectedResources.doctor || false}
                          onChange={() => toggleResource('doctor')}
                          className="rounded text-[#00707E] focus:ring-[#00707E]"
                        />
                        <span className="text-xs">Doctor Assistance</span>
                      </label>
                    </div>

                    {formErrors.resources && (
                      <p className="text-xs text-red-600 flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" /> {formErrors.resources}
                      </p>
                    )}

                    {/* Specific Service Quota Inputs */}
                    {(selectedResources.blood || selectedResources.oxygen || selectedResources.ambulance || selectedResources.doctor) && (
                      <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-3">
                        <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider block">
                          Service Requirement Specifications
                        </span>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          {/* Blood Requirements */}
                          {selectedResources.blood && (
                            <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-2">
                              <span className="font-bold text-red-700 flex items-center gap-1">
                                <Droplet className="h-3.5 w-3.5" /> Blood Requirement Details
                              </span>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[10px] text-slate-500 font-medium block">Blood Group *</label>
                                  <select
                                    value={patientBloodGroup}
                                    onChange={(e) => setPatientBloodGroup(e.target.value)}
                                    className="w-full px-2 py-1 text-xs border rounded-lg bg-white"
                                  >
                                    <option value="A+">A+</option>
                                    <option value="A-">A-</option>
                                    <option value="B+">B+</option>
                                    <option value="B-">B-</option>
                                    <option value="AB+">AB+</option>
                                    <option value="AB-">AB-</option>
                                    <option value="O+">O+</option>
                                    <option value="O-">O-</option>
                                    <option value="Unknown">Unknown</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="text-[10px] text-slate-500 font-medium block">Units Required *</label>
                                  <input
                                    type="number"
                                    min="1"
                                    max="10"
                                    value={bloodUnitsRequired}
                                    onChange={(e) => setBloodUnitsRequired(e.target.value)}
                                    className="w-full px-2 py-1 text-xs border rounded-lg"
                                  />
                                </div>
                              </div>
                              {formErrors.bloodGroup && <p className="text-[10px] text-red-600">{formErrors.bloodGroup}</p>}
                              {formErrors.bloodUnits && <p className="text-[10px] text-red-600">{formErrors.bloodUnits}</p>}
                            </div>
                          )}

                          {/* Oxygen Requirements */}
                          {selectedResources.oxygen && (
                            <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-2">
                              <span className="font-bold text-sky-700 flex items-center gap-1">
                                <Wind className="h-3.5 w-3.5" /> Oxygen Supply Details
                              </span>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[10px] text-slate-500 font-medium block">Oxygen Type *</label>
                                  <select
                                    value={oxygenTypeRequired}
                                    onChange={(e) => setOxygenTypeRequired(e.target.value as any)}
                                    className="w-full px-2 py-1 text-xs border rounded-lg bg-white"
                                  >
                                    <option value="cylinder">Cylinder</option>
                                    <option value="concentrator">Concentrator</option>
                                    <option value="both">Both (Combined)</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="text-[10px] text-slate-500 font-medium block">Quantity *</label>
                                  <input
                                    type="number"
                                    min="1"
                                    max="10"
                                    value={oxygenQuantityRequired}
                                    onChange={(e) => setOxygenQuantityRequired(e.target.value)}
                                    className="w-full px-2 py-1 text-xs border rounded-lg"
                                  />
                                </div>
                              </div>
                              {formErrors.oxygenType && <p className="text-[10px] text-red-600">{formErrors.oxygenType}</p>}
                              {formErrors.oxygenQuantity && <p className="text-[10px] text-red-600">{formErrors.oxygenQuantity}</p>}
                            </div>
                          )}

                          {/* Ambulance Fleet Type */}
                          {selectedResources.ambulance && (
                            <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-2">
                              <span className="font-bold text-slate-800">Ambulance Fleet Type</span>
                              <select
                                value={ambulanceTypeRequired}
                                onChange={(e) => setAmbulanceTypeRequired(e.target.value as any)}
                                className="w-full px-2.5 py-1.5 text-xs border rounded-lg bg-white"
                              >
                                <option value="ALS">ALS (Advanced Life Support / Cardiac)</option>
                                <option value="BLS">BLS (Basic Life Support)</option>
                                <option value="Patient Transport">Patient Transport Service</option>
                              </select>
                            </div>
                          )}

                          {/* Doctor Assistance Specialty */}
                          {selectedResources.doctor && (
                            <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-2">
                              <span className="font-bold text-teal-800 flex items-center gap-1">
                                <Stethoscope className="h-3.5 w-3.5" /> Doctor Specialty
                              </span>
                              <select
                                value={doctorTypeRequired}
                                onChange={(e) => setDoctorTypeRequired(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs border rounded-lg bg-white"
                              >
                                <option value="Emergency Physician">Emergency Physician</option>
                                <option value="Cardiologist">Cardiologist (Cardiac Intervention)</option>
                                <option value="Trauma Surgeon">Trauma Surgeon</option>
                                <option value="Intensivist">Critical Care Intensivist</option>
                                <option value="General Physician">General Acute Physician</option>
                              </select>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* SECTION 4: CURRENT EMERGENCY LOCATION */}
                  <div className="pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#00707E]" />
                        <span>4. Current Emergency Location</span> <span className="text-red-500">*</span>
                      </h3>
                      <span className="text-[11px] text-slate-400">Manual or GPS with explicit permission</span>
                    </div>

                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <MapPin className="absolute left-3.5 top-2.5 h-4 w-4 text-red-500" />
                        <input
                          type="text"
                          value={incidentAddress}
                          onChange={(e) => {
                            setIncidentAddress(e.target.value);
                            if (formErrors.incidentAddress) setFormErrors((prev) => ({ ...prev, incidentAddress: '' }));
                          }}
                          placeholder="Street address, landmark, building name, Hubballi"
                          className={`w-full pl-10 pr-3.5 py-2 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900 ${
                            formErrors.incidentAddress ? 'border-red-500 bg-red-50/20' : 'border-slate-300'
                          }`}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleRequestLocation}
                        disabled={isLocating}
                        className="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-300 text-[#00707E] text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 shadow-2xs"
                        title="Query location only when explicitly tapped by user"
                      >
                        <Navigation className={`h-3.5 w-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                        <span>{isLocating ? 'Locating...' : 'Use Current Location'}</span>
                      </button>
                    </div>

                    {locationPermissionStatus === 'granted' && (
                      <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1 font-medium">
                        <Check className="h-3 w-3 stroke-[3]" /> Location obtained via explicit GPS permission.
                      </p>
                    )}
                    {formErrors.incidentAddress && (
                      <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" /> {formErrors.incidentAddress}
                      </p>
                    )}
                  </div>

                  {/* SECTION 5: CONTACT PERSON & PHONE */}
                  <div className="pt-3 border-t border-slate-100">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-[#00707E]" />
                      <span>5. Emergency Contact Person & Phone</span> <span className="text-red-500">*</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Contact Person Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={contactPerson}
                          onChange={(e) => {
                            setContactPerson(e.target.value);
                            setAttendantName(e.target.value);
                            if (formErrors.contactPerson) setFormErrors((prev) => ({ ...prev, contactPerson: '' }));
                          }}
                          placeholder="e.g. Sahana S. or Ramesh K."
                          className={`w-full px-3.5 py-2 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900 ${
                            formErrors.contactPerson ? 'border-red-500 bg-red-50/20' : 'border-slate-300'
                          }`}
                        />
                        {formErrors.contactPerson && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> {formErrors.contactPerson}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Contact Phone Number <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="tel"
                          value={contactPhone}
                          onChange={(e) => {
                            setContactPhone(e.target.value);
                            setAttendantPhone(e.target.value);
                            if (formErrors.contactPhone) setFormErrors((prev) => ({ ...prev, contactPhone: '' }));
                          }}
                          placeholder="+91 98451 98765"
                          className={`w-full px-3.5 py-2 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900 ${
                            formErrors.contactPhone ? 'border-red-500 bg-red-50/20' : 'border-slate-300'
                          }`}
                        />
                        {formErrors.contactPhone && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> {formErrors.contactPhone}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Relationship
                        </label>
                        <select
                          value={attendantRelation}
                          onChange={(e) => {
                            setAttendantRelation(e.target.value);
                            setFormErrors((prev) => ({ ...prev, attendantRelation: '', attendantConsent: '' }));
                          }}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                        >
                          <option value="Self">Self (Patient)</option>
                          <option value="Parent">Parent</option>
                          <option value="Spouse">Spouse</option>
                          <option value="Child">Child</option>
                          <option value="Sibling">Sibling</option>
                          <option value="Guardian">Guardian</option>
                          <option value="Friend">Friend</option>
                          <option value="Other">Other</option>
                        </select>
                        {formErrors.attendantRelation && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> {formErrors.attendantRelation}
                          </p>
                        )}
                      </div>
                    </div>
                    {attendantRelation !== 'Self' && (
                      <div className="mt-3">
                        <label className="flex items-start gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={Boolean(attendantConsentFingerprint)}
                            onChange={(e) => {
                              setAttendantConsentFingerprint(
                                e.target.checked ? 'granted' : null
                              );
                              if (e.target.checked) {
                                setFormErrors((prev) => ({ ...prev, attendantConsent: '' }));
                              }
                            }}
                            className="mt-0.5 accent-[#00707E]"
                          />
                          <span>
                            I confirm the patient has consented to sharing these details and requesting emergency resources.
                          </span>
                        </label>
                        {formErrors.attendantConsent && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> {formErrors.attendantConsent}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* SECTION 6: ADDITIONAL NOTES */}
                  <div className="pt-3 border-t border-slate-100">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Additional Notes / Special Instructions
                    </label>
                    <textarea
                      rows={2}
                      value={additionalNotes}
                      onChange={(e) => setAdditionalNotes(e.target.value)}
                      placeholder="e.g. Allergies to penicillin, patient is on 2nd floor, elevator available..."
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                    />

                    {formErrors.authorization && (
                      <p className="text-xs text-red-600 mt-2 p-2.5 bg-red-50 border border-red-200 rounded-lg flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                        <span>{formErrors.authorization}</span>
                      </p>
                    )}
                    {formErrors.consent && (
                      <p className="text-xs text-red-600 mt-2 p-2.5 bg-red-50 border border-red-200 rounded-lg flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                        <span>{formErrors.consent}</span>
                      </p>
                    )}
                    {formErrors.submit && (
                      <p className="text-xs text-red-600 mt-2 p-2.5 bg-red-50 border border-red-200 rounded-lg flex items-center gap-1.5">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                        <span>{formErrors.submit}</span>
                      </p>
                    )}
                  </div>

                </form>
              </div>

              {/* RIGHT COLUMN: Selected Resources Summary & Dispatch Action (5 Columns) */}
              <div className="lg:col-span-5 space-y-5">
                
                {/* CARD A: Confirmed Resources from Screen B */}
                <div className="bg-[#EEF3F8] rounded-3xl shadow-xl p-5 sm:p-6 border border-slate-200/60">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-sm text-[#0F3868] uppercase tracking-wider">
                      Selected Healthcare Resources
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCurrentScreen('selection')}
                      className="text-xs font-semibold text-[#00707E] hover:underline"
                    >
                      Change
                    </button>
                  </div>

                  {/* Target Provider Box */}
                  <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs mb-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wide bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                          Assigned Target Provider
                        </span>
                        <h4 className="font-bold text-sm text-slate-900 mt-1">
                          {PROVIDERS[selectedProviderId]?.name || "St. Luke's Medical Center"}
                        </h4>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {PROVIDERS[selectedProviderId]?.details || "5 Hospital Beds, 2 ICU"}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Rating: {PROVIDERS[selectedProviderId]?.rating || "4.8 Stars"}
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-xl bg-teal-50 border border-teal-200 text-[#00707E] flex items-center justify-center shrink-0">
                        <Heart className="h-4 w-4 fill-teal-600 text-teal-600" />
                      </div>
                    </div>
                  </div>

                  {/* Requested Resource Badges */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700 block">
                      Requested Resources for this Case:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {selectedResources.beds && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-teal-200 text-slate-800 text-xs font-semibold shadow-2xs">
                          <span className="h-2 w-2 rounded-full bg-[#00707E]"></span>
                          Hospital Beds
                        </span>
                      )}
                      {selectedResources.icu && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-teal-200 text-slate-800 text-xs font-semibold shadow-2xs">
                          <span className="h-2 w-2 rounded-full bg-[#00707E]"></span>
                          ICU Facilities
                        </span>
                      )}
                      {selectedResources.blood && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-teal-200 text-slate-800 text-xs font-semibold shadow-2xs">
                          <span className="h-2 w-2 rounded-full bg-[#00707E]"></span>
                          Blood Units
                        </span>
                      )}
                      {selectedResources.oxygen && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-teal-200 text-slate-800 text-xs font-semibold shadow-2xs">
                          <span className="h-2 w-2 rounded-full bg-[#00707E]"></span>
                          Oxygen Supply
                        </span>
                      )}
                      {selectedResources.ambulance && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-teal-200 text-slate-800 text-xs font-semibold shadow-2xs">
                          <span className="h-2 w-2 rounded-full bg-[#00707E]"></span>
                          Ambulance Service
                        </span>
                      )}
                      {selectedResources.doctor && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-teal-200 text-slate-800 text-xs font-semibold shadow-2xs">
                          <span className="h-2 w-2 rounded-full bg-[#00707E]"></span>
                          Doctor Assistance
                        </span>
                      )}
                    </div>
                    {formErrors.resources && (
                      <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" /> {formErrors.resources}
                      </p>
                    )}
                  </div>
                </div>

                {/* CARD B: Dispatch Action & Case Submission */}
                <div className="bg-white rounded-3xl shadow-xl p-5 sm:p-6 border border-slate-100 space-y-4">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Emergency Case Dispatch
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      A unique Case ID will be generated. Submitting alerts the emergency coordination team and reserves initial intake capacity.
                    </p>
                  </div>

                  {/* General Form Error Alert */}
                  {Object.keys(formErrors).length > 0 && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      <div className="text-xs text-red-700 font-medium leading-relaxed">
                        <p className="font-semibold">Please resolve the following before submitting this emergency case:</p>
                        <ul className="list-disc list-inside mt-1 space-y-0.5 text-[11px]">
                          {Object.entries(formErrors).map(([key, err]) => err ? (
                            <li key={key}>{err}</li>
                          ) : null)}
                        </ul>
                      </div>
                    </div>
                  )}

                  {submissionError && (
                    <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      <p className="text-xs text-red-700 font-medium leading-relaxed">{submissionError}</p>
                    </div>
                  )}

                  {/* Primary Submit Button */}
                  <button
                    type="button"
                    onClick={() => void handleSubmitCase()}
                    disabled={isSubmittingCase}
                    className="w-full py-3.5 px-6 rounded-xl bg-[#00707E] hover:bg-[#005B66] disabled:opacity-60 disabled:cursor-wait text-white font-bold text-sm sm:text-base shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-2"
                  >
                    <span>{isSubmittingCase ? 'Saving Emergency Case…' : 'Submit Emergency Case'}</span>
                    {!isSubmittingCase && <ArrowRight className="h-4 w-4" />}
                  </button>

                  {/* Secondary Back Button */}
                  <button
                    type="button"
                    onClick={() => setCurrentScreen('selection')}
                    className="w-full py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to Resource Selection</span>
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => setCurrentScreen('login')}
                      className="text-xs text-slate-400 hover:text-slate-600 hover:underline"
                    >
                      Return to Login Screen
                    </button>
                  </div>
                </div>

              </div>

            </div>

            {/* Mandatory Availability Disclaimer */}
            <div className="relative z-10 text-center py-3 text-xs sm:text-sm text-slate-700 font-medium">
              *All availability data is real-time and reported by registered providers.*
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SCREEN D: EMERGENCY CASE CONFIRMATION (Task 1.6)               */}
      {/* ============================================================== */}
      {currentScreen === 'case-confirmation' && (() => {
        // Fallback demo case if user jumps directly from top demo switcher
        const displayCase = submittedCase || {
          caseId: 'CB-2026-4829',
          createdAt: '07:10 AM',
          dateStr: 'Nov 1, 2026',
          patientName: linkedPatients[0]?.patientName || 'Emergency Patient',
          patientAge: linkedPatients[0]?.patientAge ? String(linkedPatients[0].patientAge) : '42',
          patientGender: linkedPatients[0]?.patientGender || 'Other',
          patientBloodGroup: linkedPatients[0]?.patientBloodGroup || 'Unknown',
          patientCondition: 'Emergency medical intake',
          attendantName: currentUser?.displayName || 'Sahana S.',
          attendantRelation: linkedPatients[0]?.relationship || 'Attendant',
          attendantPhone: linkedPatients[0]?.emergencyContactPhone || '+91 98451 98765',
          incidentAddress: searchLocation || 'Plot 42, Vidyanagar Main Road, Hubballi, Karnataka',
          triagePriority: 'immediate' as const,
          emergencyDescription: 'Patient experienced sudden severe substernal chest discomfort radiating to left arm with diaphoresis and shortness of breath. Immediate ICU facility and cardiac bed required.',
          providerName: PROVIDERS[selectedProviderId]?.name || "St. Luke's Medical Center",
          providerDetails: PROVIDERS[selectedProviderId]?.details || '5 Hospital Beds, 2 ICU',
          providerRating: PROVIDERS[selectedProviderId]?.rating || '4.8 Stars',
          resourcesList: ['Hospital Beds', 'ICU Facilities', 'Blood', 'Oxygen', 'Ambulance Services'],
          individualStatuses: [
            {
              resource: 'Ambulance Services',
              status: 'Dispatched • En Route',
              code: 'dispatched' as const,
              detail: 'Paramedic Vehicle AMB-04 en route • Estimated ETA: 8 minutes',
              updatedAt: '1 min ago'
            },
            {
              resource: 'Hospital Beds',
              status: 'Pending Bed Allocation',
              code: 'pending' as const,
              detail: 'Triage desk alerted • Reserving inpatient emergency ward bed',
              updatedAt: '2 mins ago'
            },
            {
              resource: 'ICU Facilities',
              status: 'Under Clinical Review',
              code: 'in-review' as const,
              detail: 'ICU intensivist reviewing clinical notes & cardiac vitals',
              updatedAt: '3 mins ago'
            },
            {
              resource: 'Blood Units',
              status: 'Cross-Match Requested',
              code: 'in-review' as const,
              detail: 'Blood bank reserve requisitioned for B+ units',
              updatedAt: 'Just now'
            },
            {
              resource: 'Oxygen Supply',
              status: 'Reserved & Staged',
              code: 'reserved' as const,
              detail: 'High-flow oxygen unit staged at reception bay',
              updatedAt: 'Just now'
            }
          ]
        };

        return (
          <div className="flex-1 flex flex-col relative overflow-y-auto">
            {/* Top Bar with CareBridge Logo & Title */}
            <div className="bg-[#EEF3F8] px-6 py-4 flex flex-wrap items-center justify-between border-b border-slate-200 z-10">
              <div className="flex items-center gap-3">
                <CareBridgeLogoIcon className="h-9 w-9" />
                <span className="text-2xl font-bold tracking-tight text-[#0F3868]">CareBridge</span>
                <span className="text-slate-400 text-xl font-light">|</span>
                <h1 className="text-xl sm:text-2xl font-bold text-[#0F3868] tracking-tight">
                  Emergency Case Confirmation
                </h1>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleReturnToDashboard}
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white px-3.5 py-1.5 rounded-lg border border-slate-300 shadow-2xs transition-colors"
                >
                  <Home className="h-3.5 w-3.5 text-[#00707E]" />
                  <span>Return to Dashboard</span>
                </button>
              </div>
            </div>

            {/* Main Body with Blue Band Accent */}
            <div className="flex-1 relative p-4 sm:p-6 lg:p-8 flex flex-col justify-between">
              {/* Background Blue Band across Middle */}
              <div className="absolute inset-x-0 top-16 bottom-16 bg-[#0F4C81] z-0 pointer-events-none"></div>
              {submissionSuccess && (
                <div role="status" className="relative z-10 w-full max-w-6xl mx-auto mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold rounded-xl flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {submissionSuccess}
                </div>
              )}

              {/* Foreground Two Panels Grid: strictly side-by-side on desktop (md:grid-cols-2) */}
              <div className="relative z-10 w-full max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 items-stretch my-auto">
                
                {/* PANEL 1: Case Overview & Patient Dossier (Left White Card) */}
                <div className="bg-white rounded-3xl shadow-xl p-6 sm:p-7 border border-slate-100 flex flex-col justify-between">
                  <div>
                    {/* Header with Verified Badge */}
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
                          <CheckCircle2 className="h-6 w-6 stroke-[2.5]" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                              Emergency Case Confirmed
                            </h2>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase tracking-wide">
                              Live
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            Broadcast to assigned emergency healthcare response team.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Unique Case ID Box */}
                    <div className="p-4 bg-teal-50 border border-teal-200 rounded-2xl mb-4 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-bold text-teal-800 uppercase tracking-wider block">
                          Unique CareBridge Case ID
                        </span>
                        <span className="font-mono text-xl sm:text-2xl font-bold text-[#0F3868]">
                          {displayCase.caseId}
                        </span>
                        <div className="text-[11px] text-teal-700 font-medium mt-0.5 flex items-center gap-2">
                          <Clock className="h-3 w-3" />
                          <span>Submitted: {displayCase.dateStr} at {displayCase.createdAt}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => copyCaseId(displayCase.caseId)}
                        className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-white border border-teal-300 text-[#00707E] hover:bg-teal-100 transition-colors shadow-2xs shrink-0"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>{copiedCaseId ? 'Copied!' : 'Copy ID'}</span>
                      </button>
                    </div>

                    {/* Patient & Incident Dossier */}
                    <div className="space-y-2.5 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200 text-slate-700">
                      <div className="flex justify-between items-center border-b border-slate-200/60 pb-1.5">
                        <span className="text-slate-500 font-medium">Patient Details:</span>
                        <span className="font-bold text-slate-900">
                          {displayCase.patientName} ({displayCase.patientAge}y, {displayCase.patientGender}) • Blood {displayCase.patientBloodGroup}
                        </span>
                      </div>

                      <div className="flex justify-between items-center border-b border-slate-200/60 pb-1.5">
                        <span className="text-slate-500 font-medium">Triage Urgency:</span>
                        <span className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[11px] px-2 py-0.5 rounded ${
                          displayCase.triagePriority === 'immediate'
                            ? 'bg-red-100 text-red-700 border border-red-300'
                            : displayCase.triagePriority === 'emergency'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : displayCase.triagePriority === 'urgent'
                            ? 'bg-yellow-100 text-yellow-800 border border-yellow-300'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        }`}>
                          <Activity className="h-3 w-3" />
                          Level {displayCase.triagePriority === 'immediate' ? '1 - Immediate' : displayCase.triagePriority === 'emergency' ? '2 - Emergency' : displayCase.triagePriority === 'urgent' ? '3 - Urgent' : '4 - Semi-Urgent'}
                        </span>
                      </div>

                      <div className="flex justify-between items-center border-b border-slate-200/60 pb-1.5">
                        <span className="text-slate-500 font-medium">Chief Complaint:</span>
                        <span className="font-bold text-slate-900 text-right">{displayCase.patientCondition}</span>
                      </div>

                      <div className="flex justify-between items-center border-b border-slate-200/60 pb-1.5">
                        <span className="text-slate-500 font-medium">Attendant & Phone:</span>
                        <span className="font-semibold text-slate-800">
                          {displayCase.attendantName} ({displayCase.attendantRelation}) • {displayCase.attendantPhone}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-red-500 shrink-0" />
                          <span>Incident Location:</span>
                        </span>
                        <span className="font-semibold text-slate-800 text-right">{displayCase.incidentAddress}</span>
                      </div>
                    </div>
                  </div>

                  {/* Simulated Data Indicator */}
                  <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center gap-1.5">
                    <span className="font-bold text-[#00707E]">[Simulated Frontend Data]</span>
                    <span>Saved in browser session state (Phase 1 preview).</span>
                  </div>
                </div>

                {/* PANEL 2: Assigned Provider & Individual Request Statuses (Right Soft-Blue Card) */}
                <div className="bg-[#EEF3F8] rounded-3xl shadow-xl p-6 sm:p-7 border border-slate-200/60 flex flex-col justify-between">
                  <div>
                    {/* Target Provider Card */}
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs mb-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wide bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                            Assigned Healthcare Provider
                          </span>
                          <h3 className="font-bold text-base text-slate-900 mt-1">
                            {displayCase.providerName}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {displayCase.providerDetails} • {displayCase.providerRating}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Hotline: {PROVIDERS[selectedProviderId]?.phone || '+91 836 225 1100'} • {PROVIDERS[selectedProviderId]?.address || 'Hubballi'}
                          </p>
                        </div>
                        <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 text-[#00707E] flex items-center justify-center shrink-0">
                          <Building2 className="h-5 w-5" />
                        </div>
                      </div>
                    </div>

                    {/* Individual Request Statuses */}
                    <div className="mb-5">
                      <div className="flex items-center justify-between mb-2.5">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F3868]">
                          Individual Resource Request Statuses
                        </h4>
                        <span className="text-[11px] text-slate-500 font-medium">Real-time status updates</span>
                      </div>

                      <div className="space-y-2.5">
                        {displayCase.individualStatuses.map((req, idx) => (
                          <div
                            key={idx}
                            className="bg-white rounded-xl p-3 border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-slate-900">{req.resource}</span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  req.code === 'dispatched'
                                    ? 'bg-teal-100 text-teal-800 border border-teal-300'
                                    : req.code === 'reserved'
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    : req.code === 'pending'
                                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                    : 'bg-blue-100 text-blue-800 border border-blue-300'
                                }`}>
                                  {req.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 mt-0.5">{req.detail}</p>
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono shrink-0 self-end sm:self-auto">
                              {req.updatedAt}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Functional Action Buttons */}
                  <div className="space-y-2.5 pt-2">
                    {/* View Emergency Case */}
                    <button
                      type="button"
                      onClick={() => setIsViewCaseModalOpen(true)}
                      className="w-full py-3.5 px-6 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white font-bold text-sm sm:text-base shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-2"
                    >
                      <Eye className="h-4 w-4" />
                      <span>View Emergency Case</span>
                    </button>

                    {/* Return to Dashboard */}
                    <button
                      type="button"
                      onClick={handleReturnToDashboard}
                      className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 shadow-2xs"
                    >
                      <Home className="h-4 w-4 text-[#00707E]" />
                      <span>Return to Dashboard</span>
                    </button>

                    {/* Create New Case Link */}
                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={handleCreateNewCase}
                        className="text-xs text-slate-500 hover:text-slate-800 hover:underline flex items-center justify-center gap-1 mx-auto"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Create New Emergency Case</span>
                      </button>
                    </div>
                  </div>
                </div>

              </div>

              {/* Mandatory Availability Disclaimer */}
              <div className="relative z-10 text-center py-3 text-xs sm:text-sm text-slate-700 font-medium">
                *All availability data is real-time and reported by registered providers.*
              </div>
            </div>

            {/* ============================================================== */}
            {/* VIEW EMERGENCY CASE MODAL (Task 1.6 Detailed Inspection)        */}
            {/* ============================================================== */}
            {isViewCaseModalOpen && (
              <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl shadow-2xl max-w-xl w-full p-6 sm:p-7 border border-slate-100 max-h-[90vh] overflow-y-auto">
                  
                  {/* Modal Header */}
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 text-[#00707E] flex items-center justify-center">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-base sm:text-lg">
                          Comprehensive Emergency Case Record
                        </h3>
                        <p className="text-xs text-slate-500 font-mono">Case ID: {displayCase.caseId}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setIsViewCaseModalOpen(false)}
                      className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                    >
                      ✕
                    </button>
                  </div>

                  {/* Digital Dispatch Badge */}
                  <div className="bg-teal-50 border border-teal-200 rounded-2xl p-3.5 mb-4 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-teal-800 uppercase tracking-wide block">
                        Dispatch Verification Code
                      </span>
                      <span className="font-mono text-base font-bold text-[#0F3868]">
                        DISPATCH-VERIFIED-{displayCase.caseId.slice(-4)}
                      </span>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-teal-300 text-teal-800">
                      Active Dispatch
                    </span>
                  </div>

                  {/* Full Case Timeline */}
                  <div className="mb-4">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Dispatch Event Timeline
                    </h4>
                    <div className="space-y-2 border-l-2 border-teal-500 pl-3 ml-2 text-xs text-slate-600">
                      <div>
                        <span className="font-bold text-slate-900">00:00</span> — Emergency case intake confirmed by attendant.
                      </div>
                      <div>
                        <span className="font-bold text-slate-900">+01 min</span> — Broadcast alert routed to {displayCase.providerName}.
                      </div>
                      <div>
                        <span className="font-bold text-slate-900">+02 min</span> — Resource reservation locks assigned for requested modules.
                      </div>
                      <div>
                        <span className="font-bold text-teal-700">Live</span> — Triage medical staff preparing receiving ward.
                      </div>
                    </div>
                  </div>

                  {/* Complete Clinical Overview */}
                  <div className="space-y-2 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200 mb-5">
                    <div>
                      <span className="text-slate-500 font-medium">Patient:</span>{' '}
                      <span className="font-bold text-slate-900">{displayCase.patientName}</span> ({displayCase.patientAge} years, {displayCase.patientGender})
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Blood Group:</span>{' '}
                      <span className="font-bold text-red-600">{displayCase.patientBloodGroup}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Condition & Complaint:</span>{' '}
                      <span className="font-semibold text-slate-900">{displayCase.patientCondition}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Clinical Notes:</span>{' '}
                      <span className="text-slate-700">{displayCase.emergencyDescription}</span>
                    </div>
                    <div className="pt-1 border-t border-slate-200/60">
                      <span className="text-slate-500 font-medium">Attendant:</span>{' '}
                      <span className="font-semibold text-slate-900">{displayCase.attendantName}</span> ({displayCase.attendantRelation}) • {displayCase.attendantPhone}
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Incident Location:</span>{' '}
                      <span className="font-semibold text-slate-900">{displayCase.incidentAddress}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Assigned Provider:</span>{' '}
                      <span className="font-bold text-[#00707E]">{displayCase.providerName}</span>
                    </div>
                  </div>

                  {/* Close Button */}
                  <button
                    onClick={() => setIsViewCaseModalOpen(false)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white font-semibold text-xs sm:text-sm transition-colors shadow-xs"
                  >
                    Close Case Record
                  </button>

                </div>
              </div>
            )}

          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* SCREEN E: ROLE DASHBOARDS (Patient, Hospital, Blood, Oxygen, Ambulance, Doctor, Admin) */}
      {/* ============================================================== */}
      {currentScreen === 'dashboard' && currentUser && !needsEmailVerification && (
        activeRole === 'hospital' ? (
          <HospitalDashboard />
        ) : activeRole === 'bloodBank' ? (
          <BloodBankDashboard />
        ) : activeRole === 'oxygenProvider' ? (
          <OxygenDashboard />
        ) : activeRole === 'ambulanceProvider' ? (
          <AmbulanceDashboard />
        ) : activeRole === 'doctor' ? (
          <DoctorDashboard />
        ) : activeRole === 'admin' ? (
          <AdminDashboard />
        ) : (() => {
        // Dynamic dashboard calculations from available casesList
        const totalCasesCount = casesList.length;
        const activeCasesCount = casesList.filter((c) => {
          const s = String(c.status || '').toUpperCase();
          return s !== 'COMPLETED' && s !== 'RESOLVED' && s !== 'CANCELLED' && s !== 'REJECTED';
        }).length;
        const completedCasesCount = casesList.filter((c) => {
          const s = String(c.status || '').toUpperCase();
          return s === 'COMPLETED' || s === 'RESOLVED';
        }).length;
        const pendingResourceCount = casesList.reduce((acc, c) => {
          const pendingInCase = c.individualStatuses?.filter(
            (s) => s.code === 'pending' || s.code === 'in-review' || s.code === 'reserved'
          ).length || 0;
          return acc + pendingInCase;
        }, 0);

        // Active case to highlight in Resource Request Summary (either first active case or submittedCase)
        const primaryActiveCase = casesList.find((c) => {
          const s = String(c.status || '').toUpperCase();
          return s !== 'COMPLETED' && s !== 'RESOLVED' && s !== 'CANCELLED';
        }) || casesList[0] || null;

        // Triage badge helper
        const getTriageBadge = (priority: string) => {
          switch (priority) {
            case 'immediate':
              return (
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-200 flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-600 animate-pulse" />
                  Immediate (Priority 1)
                </span>
              );
            case 'emergency':
              return (
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200">
                  Emergency (Priority 2)
                </span>
              );
            case 'urgent':
              return (
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Urgent (Priority 3)
                </span>
              );
            default:
              return (
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-sky-100 text-sky-800 border border-sky-200">
                  Semi-Urgent (Priority 4)
                </span>
              );
          }
        };

        // Emergency Case lifecycle status badge helper
        const getCaseStatusBadge = (status?: string, rejectionReason?: string) => {
          const s = String(status || '').toUpperCase();
          if (s === 'COMPLETED' || s === 'RESOLVED') {
            return (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                <CheckCheck className="h-3 w-3 text-emerald-600" />
                Completed
              </span>
            );
          }
          if (s === 'DISPATCHED') {
            return (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1 shadow-xs animate-pulse">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-600 animate-ping" />
                Ambulance Dispatched (En Route)
              </span>
            );
          }
          if (s === 'IN_PROGRESS') {
            return (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 text-teal-900 border border-teal-300 flex items-center gap-1 shadow-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-teal-600 animate-pulse" />
                Emergency Response In Progress
              </span>
            );
          }
          if (s === 'ASSIGNED') {
            return (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                Providers Assigned
              </span>
            );
          }
          if (s === 'ACCEPTED') {
            return (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-300 flex items-center gap-1">
                <Check className="h-3 w-3 text-indigo-600" />
                Dispatch Accepted
              </span>
            );
          }
          if (s === 'RESOURCE_CONFIRMED') {
            return (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-100 text-cyan-800 border border-cyan-300 flex items-center gap-1">
                <Check className="h-3 w-3 text-cyan-600" />
                Resources Confirmed
              </span>
            );
          }
          if (s === 'UNDER_REVIEW') {
            return (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-300 flex items-center gap-1">
                <Clock className="h-3 w-3 text-purple-600" />
                Under Coordinator Review
              </span>
            );
          }
          if (s === 'REJECTED') {
            return (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1" title={rejectionReason}>
                <X className="h-3 w-3 text-rose-600" />
                Declined {rejectionReason ? `(${rejectionReason})` : ''}
              </span>
            );
          }
          if (s === 'CANCELLED') {
            return (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300 flex items-center gap-1">
                Cancelled
              </span>
            );
          }
          return (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
              <Clock className="h-3 w-3 text-amber-600 animate-spin" />
              Awaiting Coordinator Review
            </span>
          );
        };

        return (
          <div className="flex-1 flex flex-col bg-[#EEF3F8]">
            
            {/* Top Navigation Bar */}
            <div className="bg-white px-4 sm:px-6 py-3.5 flex items-center justify-between border-b border-slate-200 shadow-2xs z-20">
              <div className="flex items-center gap-3">
                <CareBridgeLogoIcon className="h-9 w-9" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F3868]">CareBridge</span>
                    <span className="hidden sm:inline text-slate-300">|</span>
                    <span className="text-sm sm:text-base font-semibold text-slate-700 hidden sm:inline">
                      Patient Emergency Dashboard
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 flex items-center gap-1 font-medium sm:hidden">
                    Patient Emergency Dashboard
                  </span>
                </div>
              </div>

              {/* User Profile & Primary Action */}
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-xs text-slate-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="font-semibold text-slate-800">{currentUser?.displayName || 'Sahana S.'}</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-slate-500">Patient Attendant</span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsLinkPatientModalOpen(true)}
                  className="flex items-center gap-1 px-3 py-2 rounded-xl bg-teal-50 border border-teal-300 text-teal-900 hover:bg-teal-100 text-xs font-bold shadow-2xs transition-colors"
                >
                  <UserPlus className="h-4 w-4 text-teal-700" />
                  <span>+ Link Patient</span>
                </button>

                <button
                  type="button"
                  onClick={handleCreateNewCase}
                  className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors active:scale-[0.98]"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>+ New Emergency Case</span>
                </button>
              </div>
            </div>

            {/* Dashboard Hero & Overview Statistics */}
            <div className="bg-gradient-to-r from-[#0F3868] via-[#0F4C81] to-[#00707E] text-white px-4 sm:px-8 py-6 sm:py-8 shadow-inner">
              <div className="max-w-7xl mx-auto">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-500/20 border border-teal-300/30 text-teal-200 text-xs font-semibold mb-2">
                      <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
                      <span>Verified Attendant Command Center • Hubballi Zone</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      Welcome back, {currentUser?.displayName || 'Sahana S.'}
                    </h1>
                    <p className="text-xs sm:text-sm text-teal-100/90 mt-1 max-w-2xl">
                      Coordinate with authorized linked patients, dispatched ambulance units, and track hospital bed and ICU allocations in real-time.
                    </p>
                  </div>

                  {/* Emergency Hotline Banner */}
                  <div className="bg-white/10 backdrop-blur-xs border border-white/20 rounded-2xl p-3.5 flex items-center gap-3 self-start md:self-auto">
                    <div className="h-10 w-10 rounded-xl bg-red-600 text-white flex items-center justify-center shadow-xs">
                      <Phone className="h-5 w-5 animate-pulse" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold tracking-wider text-teal-200">
                        24/7 CareBridge Emergency Dispatch
                      </div>
                      <div className="text-base sm:text-lg font-mono font-extrabold text-white">
                        108 / +91 800 227 3274
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4 Calculated Dynamic Stat Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  
                  {/* Total Cases */}
                  <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-4 transition-all hover:bg-white/15">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-teal-100">Total Cases</span>
                      <Layers className="h-4 w-4 text-teal-300" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold mt-2 text-white">
                      {totalCasesCount}
                    </div>
                    <div className="text-[11px] text-teal-200/80 mt-1 flex items-center gap-1">
                      <span>Submitted records</span>
                    </div>
                  </div>

                  {/* Active Cases */}
                  <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-4 transition-all hover:bg-white/15">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-teal-100">Active Cases</span>
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold mt-2 text-emerald-300">
                      {activeCasesCount}
                    </div>
                    <div className="text-[11px] text-teal-200/80 mt-1">
                      <span>In dispatch & clinical intake</span>
                    </div>
                  </div>

                  {/* Completed Cases */}
                  <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-4 transition-all hover:bg-white/15">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-teal-100">Completed Cases</span>
                      <CheckCheck className="h-4 w-4 text-teal-300" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold mt-2 text-white">
                      {completedCasesCount}
                    </div>
                    <div className="text-[11px] text-teal-200/80 mt-1">
                      <span>Discharged & resolved</span>
                    </div>
                  </div>

                  {/* Pending Resource Requests */}
                  <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-4 transition-all hover:bg-white/15">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-teal-100">Pending Requests</span>
                      <Clock className="h-4 w-4 text-amber-300" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold mt-2 text-amber-300">
                      {pendingResourceCount}
                    </div>
                    <div className="text-[11px] text-teal-200/80 mt-1">
                      <span>Active resource allocations</span>
                    </div>
                  </div>

                </div>
              </div>
            </div>

            {/* Quick Actions & Navigation Bar */}
            <div className="bg-white border-b border-slate-200 px-4 sm:px-8 py-2.5 sticky top-0 z-10 shadow-2xs">
              <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 overflow-x-auto">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setDashboardTab('cases')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                      dashboardTab === 'cases'
                        ? 'bg-[#00707E] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>My Emergency Cases ({totalCasesCount})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDashboardTab('patients')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                      dashboardTab === 'patients'
                        ? 'bg-[#00707E] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Linked Patients ({linkedPatients.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDashboardTab('track')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                      dashboardTab === 'track'
                        ? 'bg-[#00707E] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Activity className="h-3.5 w-3.5" />
                    <span>Track Requests</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDashboardTab('notifications')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                      dashboardTab === 'notifications'
                        ? 'bg-[#00707E] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>Notifications</span>
                    {(dashboardNotifications.filter((n) => !n.isRead).length + completedCasesPendingFeedback.length) > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          dashboardTab === 'notifications'
                            ? 'bg-white text-[#00707E]'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {dashboardNotifications.filter((n) => !n.isRead).length + completedCasesPendingFeedback.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDashboardTab('history')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                      dashboardTab === 'history'
                        ? 'bg-[#00707E] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>Emergency History</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDashboardTab('profile')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                      dashboardTab === 'profile'
                        ? 'bg-[#00707E] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Profile Settings</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCreateNewCase}
                  className="hidden md:flex items-center gap-1 text-xs font-bold text-[#00707E] hover:text-[#005B66] hover:underline"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>+ Create Case</span>
                </button>
              </div>
            </div>

            {/* Main Dashboard Content Area */}
            <div className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6 lg:p-8 space-y-6">

              {/* Completed Emergency Feedback Notification Banner (Optional, Non-Blocking) */}
              {visibleFeedbackNotices.length > 0 && (
                <div
                  role="status"
                  aria-live="polite"
                  className="bg-gradient-to-r from-amber-50 via-white to-teal-50 border border-amber-300 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="h-10 w-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center shrink-0">
                        <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                            Emergency Case Completed — Share Your Feedback
                          </h3>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Optional
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {visibleFeedbackNotices.length === 1
                            ? `Emergency case ${visibleFeedbackNotices[0].caseId} is marked completed. A feedback form is now available to rate your overall experience, hospital/provider care, ambulance service (where applicable), and response time.`
                            : `You have ${visibleFeedbackNotices.length} completed emergency cases with an optional feedback form available.`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedFeedbackNoticeIds((prev) =>
                          Array.from(new Set([...prev, ...visibleFeedbackNotices.map((c) => c.caseId)]))
                        )
                      }
                      aria-label="Dismiss feedback notification"
                      className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                      title="Dismiss for now"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {visibleFeedbackNotices.map((completedCase) => (
                      <div
                        key={completedCase.caseId}
                        className="flex flex-wrap items-center justify-between gap-3 bg-white border border-amber-200 rounded-xl px-3.5 py-2.5 flex-1 min-w-[260px]"
                      >
                        <div className="text-xs">
                          <span className="font-mono font-extrabold text-[#0F3868]">
                            {completedCase.caseId}
                          </span>
                          <span className="text-slate-400 mx-1.5">•</span>
                          <span className="font-semibold text-slate-800">{completedCase.patientName}</span>
                          {completedCase.assignedHospitalName && (
                            <span className="text-slate-500 block text-[11px] mt-0.5">
                              Hospital: {completedCase.assignedHospitalName}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setFeedbackModalCase(completedCase)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#00707E] hover:bg-[#005B66] text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                        >
                          <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                          <span>Give Feedback</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 1: MY EMERGENCY CASES & RESOURCE SUMMARY */}
              {dashboardTab === 'cases' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  
                  {/* Left Column: My Emergency Cases (7 cols) */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="flex items-center justify-between pb-1">
                      <div>
                        <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                          <FileText className="h-5 w-5 text-[#00707E]" />
                          <span>My Emergency Cases</span>
                        </h2>
                        <p className="text-xs text-slate-500">
                          Submitted cases from this device with active triage and provider routing
                        </p>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-200 text-slate-800">
                        {casesList.length} {casesList.length === 1 ? 'Record' : 'Records'}
                      </span>
                    </div>

                    {/* Case Cards List or Empty State */}
                    {casesList.length === 0 ? (
                      currentUser?.role === 'patient' ? (
                        <div className="bg-white rounded-3xl p-8 sm:p-10 text-center border border-slate-200 shadow-xs">
                          <div className="h-16 w-16 mx-auto mb-4 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
                            <Activity className="h-8 w-8 text-[#00707E]" />
                          </div>
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold mb-3">
                            <User className="h-3.5 w-3.5 text-teal-600" />
                            <span>Patient Emergency Portal</span>
                          </div>
                          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                            No Active Emergency Requests
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
                            Welcome, <span className="font-semibold text-slate-900">{currentUser?.displayName || 'Patient'}</span>. You currently have no active emergency cases. If you require immediate emergency healthcare resources (hospital bed, ICU, oxygen, blood, doctor, or ambulance dispatch), submit an emergency request now.
                          </p>
                          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                            <button
                              type="button"
                              onClick={handleCreateNewCase}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm shadow-sm transition-all active:scale-[0.98]"
                            >
                              <PlusCircle className="h-4 w-4" />
                              <span>+ Create Emergency Request</span>
                            </button>
                          </div>
                          <div className="mt-8 pt-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                              <div className="font-bold text-slate-900 mb-1">1. Fast Intake</div>
                              <p className="text-slate-500 text-[11px]">Your profile and contact info are auto-retrieved.</p>
                            </div>
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                              <div className="font-bold text-slate-900 mb-1">2. Multi-Resource</div>
                              <p className="text-slate-500 text-[11px]">Bed, ICU, blood, oxygen, and ambulance coordinated.</p>
                            </div>
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                              <div className="font-bold text-slate-900 mb-1">3. Live Tracking</div>
                              <p className="text-slate-500 text-[11px]">Track real-time provider statuses and updates.</p>
                            </div>
                          </div>
                        </div>
                      ) : linkedPatients.length === 0 ? (
                        <div className="bg-white rounded-3xl p-8 sm:p-10 text-center border border-slate-200 shadow-xs">
                          <div className="h-16 w-16 mx-auto mb-4 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
                            <Users className="h-8 w-8" />
                          </div>
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold mb-3">
                            <User className="h-3.5 w-3.5 text-teal-600" />
                            <span>Patient Attendant Command</span>
                          </div>
                          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                            No Patients Linked to Your Account
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
                            Welcome, <span className="font-semibold text-slate-900">{currentUser?.displayName || 'Attendant'}</span>. As an authorized Patient Attendant, please register or link the patient you assist with verified consent to begin emergency resource coordination.
                          </p>
                          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                            <button
                              type="button"
                              onClick={() => setIsLinkPatientModalOpen(true)}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white font-bold text-xs sm:text-sm shadow-sm transition-all active:scale-[0.98]"
                            >
                              <UserPlus className="h-4 w-4" />
                              <span>+ Register / Link Patient</span>
                            </button>
                          </div>
                          <div className="mt-8 pt-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                              <div className="font-bold text-slate-900 mb-1">1. Link Patient</div>
                              <p className="text-slate-500 text-[11px]">Add dependent or family member with consent.</p>
                            </div>
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                              <div className="font-bold text-slate-900 mb-1">2. Request Care</div>
                              <p className="text-slate-500 text-[11px]">Instant bed, ICU, blood, O2 & ambulance dispatch.</p>
                            </div>
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                              <div className="font-bold text-slate-900 mb-1">3. Live Tracking</div>
                              <p className="text-slate-500 text-[11px]">Track responder updates in real time.</p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-white rounded-2xl p-8 sm:p-12 text-center border border-slate-200 shadow-xs">
                          <div className="h-16 w-16 mx-auto mb-4 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                            <FileText className="h-8 w-8 text-[#00707E]" />
                          </div>
                          <h3 className="text-base font-bold text-slate-800">No Active Emergency Cases for Linked Patients</h3>
                          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                            You have {linkedPatients.length} linked patient(s) with authorized relationship. When an emergency arises, create an emergency case to allocate hospital beds, ICU facilities, blood, oxygen, and ambulances.
                          </p>
                          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                            <button
                              type="button"
                              onClick={handleCreateNewCase}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-sm transition-colors"
                            >
                              <PlusCircle className="h-4 w-4" />
                              <span>+ Create New Emergency Case</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsLinkPatientModalOpen(true)}
                              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
                            >
                              <UserPlus className="h-4 w-4" />
                              <span>Link Another Patient</span>
                            </button>
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="space-y-3.5">
                        {casesList.map((c) => (
                          <div
                            key={c.caseId}
                            className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs hover:border-teal-300 transition-all group"
                          >
                            {/* Card Top: Case ID, Status, Timestamp */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs sm:text-sm font-extrabold text-[#0F3868] bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                  {c.caseId}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => copyCaseId(c.caseId)}
                                  className="text-slate-400 hover:text-slate-600 p-1 rounded hover:bg-slate-50"
                                  title="Copy Case ID"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                                <span className="text-[11px] text-slate-400 font-medium">
                                  {c.dateStr} • {c.createdAt}
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                {getCaseStatusBadge(c.status, c.rejectionReason)}
                              </div>
                            </div>

                            {/* Card Body: Patient Name, Triage, Condition */}
                            <div className="pt-3 pb-3 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <h3 className="font-extrabold text-slate-900 text-base">
                                    {c.patientName}
                                  </h3>
                                  <span className="text-xs text-slate-500 font-medium">
                                    ({c.patientAge}y • {c.patientGender})
                                  </span>
                                  {c.patientBloodGroup && c.patientBloodGroup !== 'Unknown' && (
                                    <span className="px-2 py-0.5 rounded font-bold text-xs bg-red-50 text-red-700 border border-red-200">
                                      {c.patientBloodGroup}
                                    </span>
                                  )}
                                </div>
                                {getTriageBadge(c.triagePriority)}
                              </div>

                              <div className="text-xs text-slate-700 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                                <span className="font-bold text-slate-900">Condition: </span>
                                <span>{c.patientCondition}</span>
                              </div>

                              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="flex items-center gap-1 text-slate-600">
                                  <Building2 className="h-3.5 w-3.5 text-[#00707E]" />
                                  <span className="font-semibold">{c.providerName}</span>
                                </span>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <User className="h-3.5 w-3.5 text-slate-400" />
                                  <span>Attendant: {c.attendantName} ({c.attendantRelation})</span>
                                </span>
                              </div>

                              {(c.assignedHospitalName || c.assignedAmbulanceName || c.assignedBloodBankName || c.assignedOxygenName) && (
                                <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5 text-[11px]">
                                  {c.assignedHospitalName && (
                                    <span className="bg-blue-50 text-blue-800 px-2 py-0.5 rounded font-semibold border border-blue-200">
                                      🏥 Hospital: {c.assignedHospitalName}
                                    </span>
                                  )}
                                  {c.assignedAmbulanceName && (
                                    <span className="bg-amber-50 text-amber-900 px-2 py-0.5 rounded font-semibold border border-amber-200">
                                      🚑 Ambulance: {c.assignedAmbulanceName}
                                    </span>
                                  )}
                                  {c.assignedBloodBankName && (
                                    <span className="bg-rose-50 text-rose-800 px-2 py-0.5 rounded font-semibold border border-rose-200">
                                      🩸 Blood Bank: {c.assignedBloodBankName}
                                    </span>
                                  )}
                                  {c.assignedOxygenName && (
                                    <span className="bg-sky-50 text-sky-800 px-2 py-0.5 rounded font-semibold border border-sky-200">
                                      💨 Oxygen: {c.assignedOxygenName}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Card Footer: Resources Requested + View Details Action */}
                            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1">
                                {c.resourcesList?.map((res) => (
                                  <span
                                    key={res}
                                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-800 border border-blue-200"
                                  >
                                    {res}
                                  </span>
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {isCaseCompletedStatus(c.status) && (
                                  feedbackByCaseId[c.caseId] ? (
                                    <button
                                      type="button"
                                      onClick={() => setFeedbackModalCase(c)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-all cursor-pointer"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                      <span>Feedback Submitted ({feedbackByCaseId[c.caseId].overallRating}/5)</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setFeedbackModalCase(c)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition-all cursor-pointer"
                                    >
                                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                                      <span>Give Feedback</span>
                                    </button>
                                  )
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCaseFromHistory(false);
                                    setSelectedDashboardCase(c);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#00707E] hover:text-white text-slate-800 text-xs font-bold transition-all"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>View Case Details</span>
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right Column: Resource Request Summary (5 cols) */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="pb-1">
                      <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                        <Activity className="h-5 w-5 text-[#00707E]" />
                        <span>Resource Request Summary</span>
                      </h2>
                      <p className="text-xs text-slate-500">
                        Live status for all 5 emergency resource categories
                      </p>
                    </div>

                    {/* Dynamic Emergency Resource Category Status Cards */}
                    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3.5">
                      
                      {primaryActiveCase ? (
                        <>
                          {/* Active Case Header for context */}
                          <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-3 flex items-center justify-between text-xs">
                            <div>
                              <span className="text-[10px] uppercase font-bold text-teal-800 tracking-wider block">
                                Tracking Case
                              </span>
                              <span className="font-mono font-bold text-[#0F3868]">
                                {primaryActiveCase.caseId} • {primaryActiveCase.patientName}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedDashboardCase(primaryActiveCase)}
                              className="text-xs font-semibold text-[#00707E] hover:underline"
                            >
                              Details →
                            </button>
                          </div>
                          {/* Dynamic resource statuses from active case */}
                          {primaryActiveCase.individualStatuses && primaryActiveCase.individualStatuses.length > 0 ? (
                            primaryActiveCase.individualStatuses.map((item) => {
                              const isBed = item.resource.toLowerCase().includes('bed');
                              const isIcu = item.resource.toLowerCase().includes('icu');
                              const isBlood = item.resource.toLowerCase().includes('blood');
                              const isOxygen = item.resource.toLowerCase().includes('oxygen');
                              const isAmb = item.resource.toLowerCase().includes('ambulance');

                              const badgeColor = isBlood
                                ? 'bg-red-100 text-red-800'
                                : isOxygen
                                ? 'bg-sky-100 text-sky-800'
                                : isAmb
                                ? 'bg-emerald-100 text-emerald-800'
                                : isIcu
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-amber-100 text-amber-800';

                              const tagAbbr = isBlood ? 'BLD' : isOxygen ? 'O2' : isAmb ? 'AMB' : isIcu ? 'ICU' : 'BED';

                              return (
                                <div
                                  key={item.resource}
                                  className="p-3 rounded-xl border border-slate-100 bg-slate-50/80 hover:bg-white hover:border-teal-200 transition-colors"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <div className={`h-8 w-8 rounded-lg ${badgeColor} flex items-center justify-center font-bold text-xs`}>
                                        {tagAbbr}
                                      </div>
                                      <div>
                                        <h4 className="text-xs font-bold text-slate-900">{item.resource}</h4>
                                        <p className="text-[11px] text-slate-500">{primaryActiveCase.providerName}</p>
                                      </div>
                                    </div>
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                                      {item.status}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-600 mt-2 pl-10 border-l-2 border-teal-500">
                                    {item.detail}
                                  </p>
                                </div>
                              );
                            })
                          ) : (
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                              Resources requested: {primaryActiveCase.resourcesList?.join(', ') || 'Emergency assistance'}. Awaiting provider assignment.
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="text-center py-8 px-4 border border-dashed border-slate-200 rounded-xl bg-slate-50/60">
                          <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 text-[#00707E] flex items-center justify-center mx-auto mb-2">
                            <Activity className="h-5 w-5" />
                          </div>
                          <h4 className="text-xs font-bold text-slate-800">No Active Resource Requests</h4>
                          <p className="text-[11px] text-slate-500 mt-1 max-w-xs mx-auto">
                            When an emergency case is initiated, live dispatch status for beds, ICU, blood units, oxygen supply, and ambulance fleets will update here in real time.
                          </p>
                          {linkedPatients.length > 0 ? (
                            <button
                              type="button"
                              onClick={handleCreateNewCase}
                              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#00707E] hover:bg-[#005B66] text-white text-xs font-bold shadow-2xs transition-colors"
                            >
                              <PlusCircle className="h-3.5 w-3.5" />
                              <span>Create Emergency Case</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setIsLinkPatientModalOpen(true)}
                              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#00707E] hover:bg-[#005B66] text-white text-xs font-bold shadow-2xs transition-colors"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              <span>Link a Patient</span>
                            </button>
                          )}
                        </div>
                      )}

                    </div>

                    {/* Quick Call Assistance Card */}
                    <div className="bg-gradient-to-br from-[#0F3868] to-[#00707E] text-white rounded-2xl p-4 shadow-sm flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-teal-200">Need Immediate Help?</h4>
                        <p className="text-xs text-white/90 mt-0.5">Direct triage support with hub coordinator</p>
                      </div>
                      <a
                        href="tel:108"
                        className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-xs"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>Call 108</span>
                      </a>
                    </div>

                  </div>

                </div>
              )}

              {/* TAB: LINKED PATIENTS */}
              {dashboardTab === 'patients' && (
                <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                        <Users className="h-5 w-5 text-[#00707E]" />
                        <span>Authorized Linked Patients</span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Family members and patients authorized under your attendant profile ({currentUser?.displayName || 'Sahana S.'})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsLinkPatientModalOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white font-bold text-xs shadow-sm transition-all"
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>+ Register / Link Patient</span>
                    </button>
                  </div>

                  {linkedPatients.length === 0 ? (
                    <div className="text-center py-12 px-4 max-w-md mx-auto">
                      <div className="h-14 w-14 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto mb-3">
                        <Users className="h-7 w-7" />
                      </div>
                      <h3 className="font-bold text-slate-900 text-base">No Patients Linked Yet</h3>
                      <p className="text-xs text-slate-500 mt-1 mb-5">
                        You currently have no patients associated with your account. Link a patient or family member to initiate emergency bed reservations, oxygen requests, and ambulance dispatch.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsLinkPatientModalOpen(true)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white font-bold text-xs shadow-sm transition-all"
                      >
                        <UserPlus className="h-4 w-4" />
                        <span>Link Patient Now</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {linkedPatients.map((patient) => (
                        <div
                          key={patient.id}
                          className="p-5 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-teal-300 transition-all shadow-xs flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
                              <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-teal-100 text-teal-800 font-extrabold flex items-center justify-center text-sm">
                                  {patient.patientName.charAt(0)}
                                </div>
                                <div>
                                  <h3 className="font-extrabold text-slate-900 text-base">{patient.patientName}</h3>
                                  <p className="text-xs text-slate-500 font-medium">
                                    {patient.relationship} • {patient.patientAge} years • {patient.patientGender}
                                  </p>
                                </div>
                              </div>
                              {patient.patientBloodGroup && patient.patientBloodGroup !== 'Unknown' && (
                                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-200">
                                  {patient.patientBloodGroup}
                                </span>
                              )}
                            </div>

                            <div className="py-3 space-y-2 text-xs">
                              <div className="flex items-center justify-between text-slate-600">
                                <span className="font-medium text-slate-500">Emergency Phone:</span>
                                <span className="font-semibold text-slate-900">{patient.emergencyContactPhone || 'Not specified'}</span>
                              </div>
                              <div className="flex items-center justify-between text-slate-600">
                                <span className="font-medium text-slate-500">Patient Consent:</span>
                                <span className="inline-flex items-center gap-1 font-bold text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                  <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                  <span>Verified & Active</span>
                                </span>
                              </div>
                              {patient.medicalNotes && (
                                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 text-slate-700">
                                  <span className="font-bold text-slate-900 block mb-0.5">Known Medical Notes / Allergies:</span>
                                  <span>{patient.medicalNotes}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setPatientName(patient.patientName);
                                setPatientAge(String(patient.patientAge));
                                setPatientGender(patient.patientGender);
                                setPatientBloodGroup(patient.patientBloodGroup || 'Unknown');
                                setAttendantRelation(patient.relationship || 'Guardian');
                                if (patient.emergencyContactPhone) setAttendantPhone(patient.emergencyContactPhone);
                                if (patient.medicalNotes) setPatientCondition(patient.medicalNotes);
                                setCurrentScreen('selection');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00707E] hover:bg-[#005B66] text-white text-xs font-bold transition-all shadow-2xs"
                            >
                              <PlusCircle className="h-3.5 w-3.5" />
                              <span>Open Emergency Case</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRemovePatientLink(patient.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                              title="Unlink this patient"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Unlink</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: TRACK REQUESTS */}
              {dashboardTab === 'track' && (
                <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                        <Activity className="h-5 w-5 text-[#00707E]" />
                        <span>Live Resource Request Tracker</span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Real-time status of bed allocations, ICU bookings, blood requisitions, and ambulance routes
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDashboardTab('cases')}
                      className="text-xs font-bold text-[#00707E] hover:underline"
                    >
                      ← Back to Cases
                    </button>
                  </div>

                  {casesList.length === 0 ? (
                    <div className="text-center py-12 px-4 max-w-md mx-auto">
                      <div className="h-14 w-14 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto mb-3">
                        <Activity className="h-7 w-7" />
                      </div>
                      <h3 className="font-bold text-slate-900 text-base">No Active Resource Requests</h3>
                      <p className="text-xs text-slate-500 mt-1 mb-5">
                        When you open an emergency case, requested resources will display their multi-stage verification and dispatch timeline here.
                      </p>
                      {linkedPatients.length > 0 ? (
                        <button
                          type="button"
                          onClick={handleCreateNewCase}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white font-bold text-xs shadow-sm transition-all"
                        >
                          <PlusCircle className="h-4 w-4" />
                          <span>Create Emergency Case</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsLinkPatientModalOpen(true)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white font-bold text-xs shadow-sm transition-all"
                        >
                          <UserPlus className="h-4 w-4" />
                          <span>Link Patient First</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {casesList.flatMap((c) =>
                        (c.individualStatuses || []).map((statusItem, idx) => (
                          <div key={`${c.caseId}-${idx}`} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-900">{statusItem.resource}</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800">
                                {statusItem.status}
                              </span>
                            </div>
                            <div className="w-full bg-slate-200 rounded-full h-1.5">
                              <div
                                className={`h-1.5 rounded-full ${
                                  statusItem.code === 'dispatched'
                                    ? 'bg-emerald-600 w-full'
                                    : statusItem.code === 'reserved'
                                    ? 'bg-teal-600 w-3/4'
                                    : 'bg-amber-500 w-1/2'
                                }`}
                              />
                            </div>
                            <p className="text-xs text-slate-600">{statusItem.detail}</p>
                            <div className="pt-2 border-t border-slate-200/60 text-[11px] text-slate-500 flex justify-between">
                              <span className="font-mono">{c.caseId}</span>
                              <span>{c.patientName}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: NOTIFICATIONS */}
              {dashboardTab === 'notifications' && (
                <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                        <Bell className="h-5 w-5 text-[#00707E]" />
                        <span>Dispatch Notifications</span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Live alerts from hospitals, ambulance pilots, and triage coordinators
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDashboardTab('cases')}
                      className="text-xs font-bold text-[#00707E] hover:underline"
                    >
                      ← Back to Cases
                    </button>
                  </div>

                  {completedCasesPendingFeedback.length === 0 && dashboardNotifications.length === 0 && casesList.length === 0 ? (
                    <div className="text-center py-10 px-4 max-w-md mx-auto">
                      <div className="h-12 w-12 rounded-2xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mx-auto mb-3">
                        <Bell className="h-6 w-6" />
                      </div>
                      <h3 className="font-bold text-slate-900 text-sm">No Notifications</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        All caught up. Live dispatch notifications, case completion alerts, and optional feedback invitations will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Feedback Available Notifications for Completed Cases */}
                      {completedCasesPendingFeedback.map((c) => (
                        <div
                          key={`fb-notif-${c.caseId}`}
                          className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                              <Star className="h-4 w-4 fill-white" />
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-extrabold text-slate-900">
                                  Case {c.caseId} Completed — Feedback Form Available
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  Optional
                                </span>
                              </div>
                              <p className="text-xs text-slate-700 mt-0.5">
                                Your emergency case for {c.patientName} has reached completed status. Share your experience rating and suggestions to help improve care.
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setFeedbackModalCase(c)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white text-xs font-bold shadow-xs shrink-0 cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Open Feedback Form</span>
                          </button>
                        </div>
                      ))}

                      {/* Live Firestore / DataStore Notifications */}
                      {dashboardNotifications.map((notif) => {
                        const relatedCase = casesList.find(
                          (c) => c.caseId === (notif.relatedCaseId || notif.emergencyId)
                        );
                        const canOpenFeedback =
                          relatedCase &&
                          isCaseCompletedStatus(relatedCase.status) &&
                          !feedbackByCaseId[relatedCase.caseId];
                        return (
                          <div
                            key={notif.id}
                            onClick={() => {
                              if (!notif.isRead) void markNotificationReadInFirestore(notif.id);
                            }}
                            className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                              notif.isRead
                                ? 'bg-white border-slate-200'
                                : 'bg-teal-50/70 border-teal-200'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                                notif.type === 'feedback_available' || isCaseCompletedStatus(notif.newStatus)
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-teal-600 text-white'
                              }`}>
                                {notif.type === 'feedback_available' || isCaseCompletedStatus(notif.newStatus) ? (
                                  <Star className="h-4 w-4" />
                                ) : (
                                  <Check className="h-4 w-4" />
                                )}
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-bold text-slate-900">{notif.title}</span>
                                  <span className="text-[10px] text-slate-400">
                                    {new Date(notif.createdAt).toLocaleString()}
                                  </span>
                                  {!notif.isRead && (
                                    <span className="h-2 w-2 rounded-full bg-teal-600" />
                                  )}
                                </div>
                                <p className="text-xs text-slate-600 mt-0.5">{notif.message}</p>
                              </div>
                            </div>
                            {canOpenFeedback && relatedCase && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!notif.isRead) void markNotificationReadInFirestore(notif.id);
                                  setFeedbackModalCase(relatedCase);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold shrink-0 cursor-pointer"
                              >
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                                <span>Give Feedback</span>
                              </button>
                            )}
                          </div>
                        );
                      })}

                      {/* Active Case Dispatch Fallback Summaries */}
                      {dashboardNotifications.length === 0 &&
                        casesList
                          .filter((c) => !isCaseCompletedStatus(c.status))
                          .map((c) => (
                            <div key={c.caseId} className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 flex items-start gap-3">
                              <div className="h-8 w-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                                <Check className="h-4 w-4" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-900">Case {c.caseId} Active Dispatch</span>
                                  <span className="text-[10px] text-slate-400">{c.createdAt}</span>
                                </div>
                                <p className="text-xs text-slate-600 mt-0.5">
                                  Emergency dispatch ongoing for {c.patientName} at {c.providerName}.
                                </p>
                              </div>
                            </div>
                          ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: EMERGENCY HISTORY */}
              {dashboardTab === 'history' && (
                <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                        <History className="h-5 w-5 text-[#00707E]" />
                        <span>Emergency History</span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Live emergency records available to you
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDashboardTab('cases')}
                      className="text-xs font-bold text-[#00707E] hover:underline"
                    >
                      ← Back to Cases
                    </button>
                  </div>

                  {currentUser?.role === 'patient' && (
                    <section className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Patient attendant access</h3>
                        <p className="text-xs text-slate-600 mt-1">
                          Share your account UID with an attendant. Add their registered UID to grant access to your emergency history; you can revoke it at any time.
                        </p>
                        <p className="mt-2 text-xs text-slate-700">
                          Your CareBridge UID: <span className="font-mono font-semibold select-all">{currentUser.uid}</span>
                        </p>
                      </div>
                      <form
                        className="flex flex-col sm:flex-row gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const uid = attendantUidInput.trim();
                          if (uid) void handleAttendantConsent(uid, true);
                        }}
                      >
                        <input
                          type="text"
                          value={attendantUidInput}
                          onChange={(event) => setAttendantUidInput(event.target.value)}
                          placeholder="Attendant’s registered account UID"
                          aria-label="Attendant's CareBridge account UID"
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                        <button
                          type="submit"
                          disabled={!attendantUidInput.trim() || savingAttendantUid !== null}
                          className="rounded-lg bg-[#00707E] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {savingAttendantUid === attendantUidInput.trim() ? 'Saving…' : 'Grant access'}
                        </button>
                      </form>
                      {attendantLinks.length > 0 && (
                        <div className="space-y-2">
                          {attendantLinks.map((link) => (
                            <div key={link.attendantUid} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                              <div>
                                <span className="font-mono text-xs font-semibold text-slate-800">{link.attendantUid}</span>
                                <span className={`ml-2 text-[10px] font-bold ${link.activeConsent ? 'text-emerald-700' : 'text-slate-500'}`}>
                                  {link.activeConsent ? 'Active consent' : 'Revoked'}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={savingAttendantUid !== null}
                                onClick={() => void handleAttendantConsent(link.attendantUid, !link.activeConsent)}
                                className="text-xs font-bold text-[#00707E] hover:underline disabled:opacity-50"
                              >
                                {link.activeConsent ? 'Revoke access' : 'Restore access'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {historyNotice && (
                    <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                      {historyNotice}
                    </div>
                  )}
                  {historyError && (
                    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                      {historyError}
                    </div>
                  )}
                  {isHistoryLoading ? (
                    <div role="status" className="py-10 text-center text-sm text-slate-500">
                      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#00707E] align-[-3px] mr-2" />
                      Loading emergency history…
                    </div>
                  ) : historyRecords.length === 0 ? (
                    historyError ? null : (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
                        <History className="mx-auto h-8 w-8 text-slate-400" />
                        <p className="mt-2 text-sm font-semibold text-slate-700">No emergency records found</p>
                        <p className="mt-1 text-xs text-slate-500">
                          Your own cases and cases shared with you using active consent will appear here.
                        </p>
                      </div>
                    )
                  ) : (
                    <div className="space-y-3">
                      {historyRecords.map((record) => (
                        <article key={record.caseId} className="rounded-xl border border-slate-200 bg-white p-4">
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                            <div className="space-y-1.5">
                              <p className="font-mono text-xs font-bold text-slate-900">{record.caseId}</p>
                              <p className="text-sm font-semibold text-slate-800">
                                Category: {record.conditionSummary || 'Emergency case'}
                              </p>
                              <p className="text-xs text-slate-600">
                                Priority: <span className="font-semibold capitalize">{record.urgencyLevel}</span>
                                <span className="mx-2 text-slate-300">•</span>
                                {new Date(record.createdAt).toLocaleString()}
                              </p>
                              <p className="text-xs text-slate-600">
                                Status: <span className="font-semibold capitalize">{record.status}</span>
                              </p>
                              {(record.resourceRequests || []).length > 0 && (
                                <div className="pt-1 space-y-1">
                                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Resource request statuses</p>
                                  {record.resourceRequests?.map((request) => (
                                    <p key={request.requestId} className="text-xs text-slate-600">
                                      <span className="font-semibold capitalize">{request.resourceType.replaceAll('_', ' ')}</span>: {String(request.status).replaceAll('_', ' ')}
                                    </p>
                                  ))}
                                </div>
                              )}
                              {Object.values(record.lifecycleHistory || {}).length > 0 && (
                                <div className="pt-1 space-y-1">
                                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Recent status updates</p>
                                  {[...Object.values(record.lifecycleHistory || {})]
                                    .sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp))
                                    .slice(0, 3)
                                    .map((event) => (
                                      <p key={event.eventId} className="text-xs text-slate-600">
                                        {event.previousStatus.replaceAll('_', ' ')} → {event.newStatus.replaceAll('_', ' ')} · {new Date(event.timestamp).toLocaleString()}
                                      </p>
                                    ))}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-wrap sm:flex-col items-stretch gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => openHistoryDetails(record)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-bold text-[#00707E] hover:bg-teal-100"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Open details
                              </button>
                              {isCaseCompletedStatus(record.status) && (
                                feedbackByCaseId[record.caseId] ? (
                                  <button
                                    type="button"
                                    onClick={() => openFeedbackForHistoryRecord(record)}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    Feedback ({feedbackByCaseId[record.caseId].overallRating}/5)
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openFeedbackForHistoryRecord(record)}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                                  >
                                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                                    Give Feedback
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: PROFILE SETTINGS */}
              {dashboardTab === 'profile' && (
                <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                        <Settings className="h-5 w-5 text-[#00707E]" />
                        <span>Attendant & Profile Settings</span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Primary attendant credentials and registered emergency contacts
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDashboardTab('cases')}
                      className="text-xs font-bold text-[#00707E] hover:underline"
                    >
                      ← Back to Cases
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                      <span className="text-slate-400 uppercase font-bold text-[10px]">Registered Attendant</span>
                      <p className="font-bold text-slate-900 text-sm">{currentUser?.displayName || 'Sahana S.'}</p>
                      <p className="text-slate-600">Email: {currentUser?.email || 'sahana2006@gmail.com'}</p>
                      <p className="text-[#00707E] font-bold">Role: Patient Attendant</p>
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                      <span className="text-slate-400 uppercase font-bold text-[10px]">Authorized Patient Network</span>
                      <p className="font-bold text-slate-900 text-sm">{linkedPatients.length} Linked Patient{linkedPatients.length === 1 ? '' : 's'}</p>
                      <p className="text-slate-600">
                        {linkedPatients.length > 0
                          ? linkedPatients.map((p) => p.patientName).join(', ')
                          : 'No patients linked yet'}
                      </p>
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                      <span className="text-slate-400 uppercase font-bold text-[10px]">Emergency Contact Phone</span>
                      <p className="font-bold text-slate-900 text-sm">
                        {linkedPatients[0]?.emergencyContactPhone || '+91 98451 98765'}
                      </p>
                      <p className="text-emerald-700 font-semibold">SMS Dispatch Alerts Enabled</p>
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                      <span className="text-slate-400 uppercase font-bold text-[10px]">Security Status</span>
                      <p className="font-bold text-emerald-700 text-sm">CareBridge Verified Attendant</p>
                      <p className="text-slate-600 truncate font-mono text-[11px]">UID: {currentUser?.uid || 'authenticated'}</p>
                    </div>
                  </div>
                </div>
              )}

            </div>

            {/* Mandatory Availability Disclaimer */}
            <div className="text-center py-4 text-xs sm:text-sm text-slate-600 font-medium border-t border-slate-200 bg-white/60">
              *All availability data is real-time and reported by registered providers.*
            </div>

            {/* ============================================================== */}
            {/* INTERACTIVE CASE DETAILS MODAL (Task 1.7 Requirement 5)         */}
            {/* ============================================================== */}
            {selectedDashboardCase && (
              <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl shadow-2xl max-w-xl w-full p-6 sm:p-7 border border-slate-100 max-h-[90vh] overflow-y-auto">
                  
                  {/* Modal Header */}
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 text-[#00707E] flex items-center justify-center">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-base sm:text-lg">
                          Emergency Case Record & Dossier
                        </h3>
                        <p className="text-xs text-slate-500 font-mono">Case ID: {selectedDashboardCase.caseId}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCaseFromHistory(false);
                        setSelectedDashboardCase(null);
                      }}
                      className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                    >
                      ✕
                    </button>
                  </div>

                  {/* Priority & Status Banner */}
                  <div className="bg-teal-50 border border-teal-200 rounded-2xl p-3.5 mb-4 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-teal-800 uppercase tracking-wide block">
                        Triage Priority
                      </span>
                      <div className="mt-1">
                        {getTriageBadge(selectedDashboardCase.triagePriority)}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                        Case Status
                      </span>
                      <div className="mt-1">
                        {getCaseStatusBadge(selectedDashboardCase.status, selectedDashboardCase.rejectionReason)}
                      </div>
                    </div>
                  </div>

                  {/* Patient & Attendant Dossier */}
                  <div className="space-y-2 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200 mb-4">
                    <div>
                      <span className="text-slate-500 font-medium">Patient:</span>{' '}
                      <span className="font-bold text-slate-900">{selectedDashboardCase.patientName}</span> ({selectedDashboardCase.patientAge} years, {selectedDashboardCase.patientGender})
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Blood Group:</span>{' '}
                      <span className="font-bold text-red-600">{selectedDashboardCase.patientBloodGroup}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Condition & Complaint:</span>{' '}
                      <span className="font-semibold text-slate-900">{selectedDashboardCase.patientCondition}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Clinical Description:</span>{' '}
                      <span className="text-slate-700">{selectedDashboardCase.emergencyDescription}</span>
                    </div>
                    <div className="pt-1 border-t border-slate-200/60">
                      <span className="text-slate-500 font-medium">Attendant:</span>{' '}
                      <span className="font-semibold text-slate-900">{selectedDashboardCase.attendantName}</span> ({selectedDashboardCase.attendantRelation}) • {selectedDashboardCase.attendantPhone}
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Incident Location:</span>{' '}
                      <span className="font-semibold text-slate-900">{selectedDashboardCase.incidentAddress}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Assigned Healthcare Providers:</span>{' '}
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {selectedDashboardCase.assignedHospitalName && (
                          <span className="bg-blue-50 text-blue-800 px-2 py-0.5 rounded font-semibold border border-blue-200">
                            🏥 Hospital: {selectedDashboardCase.assignedHospitalName}
                          </span>
                        )}
                        {selectedDashboardCase.assignedAmbulanceName && (
                          <span className="bg-amber-50 text-amber-900 px-2 py-0.5 rounded font-semibold border border-amber-200">
                            🚑 Ambulance: {selectedDashboardCase.assignedAmbulanceName}
                          </span>
                        )}
                        {selectedDashboardCase.assignedBloodBankName && (
                          <span className="bg-rose-50 text-rose-800 px-2 py-0.5 rounded font-semibold border border-rose-200">
                            🩸 Blood Bank: {selectedDashboardCase.assignedBloodBankName}
                          </span>
                        )}
                        {selectedDashboardCase.assignedOxygenName && (
                          <span className="bg-sky-50 text-sky-800 px-2 py-0.5 rounded font-semibold border border-sky-200">
                            💨 Oxygen: {selectedDashboardCase.assignedOxygenName}
                          </span>
                        )}
                        {!selectedDashboardCase.assignedHospitalName && !selectedDashboardCase.assignedAmbulanceName && !selectedDashboardCase.assignedBloodBankName && !selectedDashboardCase.assignedOxygenName && (
                          <span className="text-slate-400 italic font-normal">Coordinator assigning providers...</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Individual Resource Requests for this case */}
                  <div className="mb-4">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Associated Resource Requests
                    </h4>
                    <div className="space-y-2">
                      {selectedDashboardCase.individualStatuses?.map((item) => (
                        <div
                          key={item.resource}
                          className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-bold text-slate-900">{item.resource}</span>
                            <p className="text-[11px] text-slate-500">{item.detail}</p>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200 whitespace-nowrap">
                            {item.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    {isCaseCompletedStatus(selectedDashboardCase.status) && (
                      <div className="pb-1">
                        {feedbackByCaseId[selectedDashboardCase.caseId] ? (
                          <button
                            type="button"
                            onClick={() => {
                              const target = selectedDashboardCase;
                              setSelectedCaseFromHistory(false);
                              setSelectedDashboardCase(null);
                              setFeedbackModalCase(target);
                            }}
                            className="w-full py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            <span>
                              View Submitted Feedback ({feedbackByCaseId[selectedDashboardCase.caseId].overallRating}/5 Stars)
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const target = selectedDashboardCase;
                              setSelectedCaseFromHistory(false);
                              setSelectedDashboardCase(null);
                              setFeedbackModalCase(target);
                            }}
                            className="w-full py-2.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                            <span>Share Optional Feedback for This Completed Case</span>
                          </button>
                        )}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => copyCaseId(selectedDashboardCase.caseId)}
                        className="flex-1 py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>{copiedCaseId ? 'Copied!' : 'Copy Case ID'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCaseFromHistory(false);
                          setSelectedDashboardCase(null);
                        }}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#00707E] hover:bg-[#005B66] text-white font-semibold text-xs transition-colors shadow-xs"
                      >
                        Close
                      </button>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* COMPLETED CASE PATIENT FEEDBACK MODAL                          */}
            {/* ============================================================== */}
            {feedbackModalCase && currentUser && (
              <CaseFeedbackModal
                emergencyCase={feedbackModalCase}
                caseRequests={requestsList.filter((r) => r.caseId === feedbackModalCase.caseId)}
                currentUser={currentUser}
                existingFeedback={feedbackByCaseId[feedbackModalCase.caseId] || null}
                onClose={() => setFeedbackModalCase(null)}
                onSubmitted={(saved) => {
                  setSubmittedFeedbackList((prev) => [
                    saved,
                    ...prev.filter((item) => item.caseId !== saved.caseId)
                  ]);
                }}
              />
            )}

            {/* ============================================================== */}
            {/* REGISTER / LINK PATIENT MODAL (Task 1.7 Requirement 2)          */}
            {/* ============================================================== */}
            {isLinkPatientModalOpen && (
              <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 sm:p-7 border border-slate-100 max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 text-[#00707E] flex items-center justify-center">
                        <UserPlus className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-base sm:text-lg">
                          Link Patient to Your Profile
                        </h3>
                        <p className="text-xs text-slate-500">
                          Attendant: {currentUser?.displayName || 'Sahana S.'} ({currentUser?.email || 'sahana2006@gmail.com'})
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsLinkPatientModalOpen(false)}
                      className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <form onSubmit={handleLinkPatientSubmit} className="space-y-4">
                    {Object.keys(linkPatientErrors).length > 0 && (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-1">
                        {Object.values(linkPatientErrors).map((msg, i) => (
                          <div key={i} className="flex items-center gap-1.5">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                            <span>{msg}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Patient Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={newPatientName}
                        onChange={(e) => {
                          setNewPatientName(e.target.value);
                          if (linkPatientErrors.name) setLinkPatientErrors((prev) => ({ ...prev, name: '' }));
                        }}
                        placeholder="e.g. Ramesh Kumar"
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Relationship to Attendant <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={newPatientRelation}
                          onChange={(e) => setNewPatientRelation(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                        >
                          <option value="Parent">Parent</option>
                          <option value="Spouse">Spouse</option>
                          <option value="Child">Child</option>
                          <option value="Sibling">Sibling</option>
                          <option value="Grandparent">Grandparent</option>
                          <option value="Guardian">Guardian</option>
                          <option value="Friend">Friend</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Age (Years) <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="125"
                          required
                          value={newPatientAge}
                          onChange={(e) => {
                            setNewPatientAge(e.target.value);
                            if (linkPatientErrors.age) setLinkPatientErrors((prev) => ({ ...prev, age: '' }));
                          }}
                          placeholder="e.g. 45"
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Gender <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={newPatientGender}
                          onChange={(e) => setNewPatientGender(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Blood Group
                        </label>
                        <select
                          value={newPatientBloodGroup}
                          onChange={(e) => setNewPatientBloodGroup(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                        >
                          <option value="A+">A+</option>
                          <option value="A-">A-</option>
                          <option value="B+">B+</option>
                          <option value="B-">B-</option>
                          <option value="AB+">AB+</option>
                          <option value="AB-">AB-</option>
                          <option value="O+">O+</option>
                          <option value="O-">O-</option>
                          <option value="Unknown">Unknown</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Emergency Contact Phone <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={newPatientPhone}
                        onChange={(e) => setNewPatientPhone(e.target.value)}
                        placeholder="e.g. +91 98765 43210"
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Known Medical Notes / Allergies / Conditions
                      </label>
                      <textarea
                        rows={2}
                        value={newPatientNotes}
                        onChange={(e) => setNewPatientNotes(e.target.value)}
                        placeholder="e.g. Hypertension, asthma, penicillin allergy"
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00707E] font-medium text-slate-900"
                      />
                    </div>

                    {/* Patient Consent Verification */}
                    <div className="p-3.5 rounded-xl bg-teal-50/80 border border-teal-200 space-y-2">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          id="newPatientConsent"
                          required
                          checked={newPatientConsent}
                          onChange={(e) => {
                            setNewPatientConsent(e.target.checked);
                            if (linkPatientErrors.consent) setLinkPatientErrors((prev) => ({ ...prev, consent: '' }));
                          }}
                          className="mt-0.5 h-4 w-4 rounded border-teal-400 text-[#00707E] focus:ring-[#00707E]"
                        />
                        <label htmlFor="newPatientConsent" className="text-xs text-slate-700 leading-snug cursor-pointer">
                          <span className="font-bold text-slate-900 block flex items-center gap-1">
                            <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
                            <span>Patient Consent Verification <span className="text-red-500">*</span></span>
                          </span>
                          I verify that explicit consent has been granted by the patient (or their legal guardian) authorizing me to access their medical dossier and coordinate emergency healthcare resources on CareBridge.
                        </label>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsLinkPatientModalOpen(false)}
                        className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isLinkingSubmitting}
                        className="px-5 py-2 rounded-xl bg-[#00707E] hover:bg-[#005B66] disabled:opacity-60 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                      >
                        {isLinkingSubmitting ? (
                          <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <>
                            <Check className="h-4 w-4" />
                            <span>Save & Link Patient</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

          </div>
        );
      })()
      )}

    </div>
  );
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[CareBridge] Unhandled UI Error caught by boundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center font-sans">
          <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border border-slate-200">
            <div className="h-12 w-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4 font-bold text-xl">
              !
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-2">Display Recovery</h2>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">
              {this.state.error?.message || 'An unexpected rendering error occurred. You can reload or reset your browser state.'}
            </p>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-[#00707E] text-white text-xs font-bold rounded-xl shadow-xs hover:bg-[#005B66] transition-colors"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.clear();
                  } catch (e) {}
                  window.location.reload();
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl border border-slate-300 transition-colors"
              >
                Clear Cache & Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CareBridgeApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
