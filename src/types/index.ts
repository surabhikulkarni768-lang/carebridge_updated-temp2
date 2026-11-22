/**
 * CareBridge Domain Types
 * Matches the Firestore Data Model defined in carebridge_master_plan.md
 */

export type UserRole =
  | 'patient'
  | 'patientAttendant'
  | 'patient_attendant'
  | 'attendant'
  | 'hospital'
  | 'bloodBank'
  | 'oxygenProvider'
  | 'ambulanceProvider'
  | 'doctor'
  | 'admin';

export interface PatientLink {
  id: string; // e.g. `${attendantUid}_${patientUid}` or generated UUID
  attendantUid: string;
  attendantName: string;
  attendantEmail?: string;
  patientUid: string;
  patientName: string;
  relationship: string; // e.g., 'Parent', 'Spouse', 'Child', 'Sibling', 'Relative', 'Ward', 'Other'
  patientAge: number;
  patientGender: string;
  patientBloodGroup?: string;
  patientPhone?: string;
  emergencyContactPhone?: string;
  medicalNotes?: string;
  // Patient Consent Governance
  consentGranted: boolean;
  consentStatus: 'granted' | 'pending' | 'revoked';
  consentDate?: string;
  consentType?: 'explicit_patient_consent' | 'legal_guardian_consent' | 'emergency_proxy';
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  phone?: string;
  city: string;
  state: string;
  address?: string;
  isVerified: boolean;
  isActive: boolean;
  profileComplete: boolean;
  createdAt: string;
  updatedAt: string;
  hospitalAffiliation?: string; // For doctor role
}

export type UrgencyLevel = 'immediate' | 'emergency' | 'urgent' | 'semi-urgent';
export type EmergencyPriority = 'Critical' | 'High' | 'Medium' | 'Low';
export type EmergencyCategory =
  | 'Accident'
  | 'Cardiac emergency'
  | 'Respiratory emergency'
  | 'Medical emergency'
  | 'Trauma'
  | 'Other'
  | 'Trauma / Accident'
  | 'Cardiac Emergency'
  | 'Respiratory Distress'
  | 'Stroke / Neurological'
  | 'Severe Bleeding / Hemorrhage'
  | 'Maternal / Obstetric'
  | 'Pediatric Emergency'
  | 'General Acute Medical';

export type CaseStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Accepted'
  | 'Rejected'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled'
  | 'active'
  | 'resolved'
  | 'cancelled'
  | 'REQUESTED'
  | 'UNDER_REVIEW'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'RESOURCE_CONFIRMED'
  | 'DISPATCHED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export type EmergencyLifecycleStatus =
  | 'REQUESTED'
  | 'UNDER_REVIEW'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'RESOURCE_CONFIRMED'
  | 'DISPATCHED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export interface EmergencyLifecycleEvent {
  eventId: string;
  eventType: 'case_status' | 'request_status' | 'assignment';
  previousStatus: string;
  newStatus: string;
  updatedByUid: string;
  userRole: string;
  timestamp: string;
  reason?: string;
  requestId?: string;
  resourceType?: ResourceType;
  previousProviderUid?: string;
  newProviderUid?: string;
  previousProviderName?: string;
  newProviderName?: string;
}

export interface EmergencyAuditItem {
  id: string;
  status: CaseStatus;
  updatedByUid: string;
  updatedByName: string;
  role: string;
  timestamp: string;
  note?: string;
  reason?: string;
}

export interface ResourceQuotas {
  bedRequired?: boolean;
  hospitalBedsRequired?: number;
  icuRequired?: boolean;
  bloodRequired?: boolean;
  bloodGroup?: string;
  bloodUnits?: number;
  bloodUnitsRequested?: number;
  oxygenRequired?: boolean;
  oxygenType?: 'cylinder' | 'concentrator' | 'both';
  oxygenQuantity?: number;
  oxygenCylindersRequested?: number;
  ambulanceRequired?: boolean;
  ambulanceType?: 'BLS' | 'ALS' | 'Patient Transport';
  doctorRequired?: boolean;
  doctorType?: string;
  notes?: string;
}

export interface EmergencyServiceStatus {
  serviceName?: string;
  status: 'Submitted' | 'Under Review' | 'Accepted' | 'Rejected' | 'In Progress' | 'Completed' | 'Cancelled' | 'Not Requested' | 'pending' | 'dispatched' | string;
  detail?: string;
  providerName?: string;
  updatedAt?: string;
}

export interface EmergencyCase {
  isSos?: boolean;
  sosEmergencyType?: 'Accident' | 'Medical Emergency' | 'Other';
  isUnauthenticatedSos?: boolean;
  sosDispatched?: boolean;
  caseId: string; // e.g. EMG-20261111-0042 or CB-20261027-0042
  patientUid: string;
  patientId?: string; // Explicit patient ID alias for audit and indexing
  requesterUid?: string; // UID of user who created the request (patient or attendant)
  requesterRole?: UserRole; // Role of user who created the request
  createdBy?: 'patient' | 'attendant'; // Origin classification
  attendantUid?: string; // Associated attendant UID if created by or linked to an attendant
  patientName: string;
  patientAge: number | string;
  patientGender: string;
  patientBloodGroup?: string;
  patientPhone?: string;
  category?: EmergencyCategory;
  emergencyCategory?: EmergencyCategory;
  conditionSummary?: string;
  patientCondition?: string;
  emergencyDescription?: string;
  urgencyLevel?: UrgencyLevel;
  priority?: EmergencyPriority;
  emergencyPriority?: EmergencyPriority;
  triagePriority?: string;
  requiredServices?: string[]; // ['Hospital admission', 'Blood requirement', 'Oxygen supply', 'Ambulance', 'Doctor assistance']
  resourcesNeeded?: string[]; // ['bed', 'icu', 'blood', 'oxygen', 'ambulance', 'doctor']
  quotas?: ResourceQuotas;
  location?: {
    city?: string;
    address: string;
    state?: string;
    landmark?: string;
    coordinates?: {
      lat: number;
      lng: number;
    };
  };
  incidentAddress?: string;
  incidentCoordinates?: {
    lat: number;
    lng: number;
  };
  contactPerson?: string;
  contactPhone?: string;
  notes?: string;
  attendant?: {
    uid?: string;
    name: string;
    relation: string;
    phone: string;
  };
  attendantConsent?: {
    granted: boolean;
    givenByUid: string;
    grantedAt: string;
  };
  submissionFingerprint?: string;
  matchedHospitalName?: string;
  attendantName?: string;
  attendantRelation?: string;
  attendantPhone?: string;
  providerName?: string;
  resourcesList?: string[];
  individualStatuses?: Array<{ resource: string; detail: string; status: string; code?: string; updatedAt?: string }>;
  dateStr?: string;
  createdTimestamp?: number;
  updatedTimestamp?: number;
  status: CaseStatus;
  requestCount?: number;
  serviceStatuses?: Record<string, EmergencyServiceStatus | string>;
  assignedHospitalUid?: string;
  assignedHospitalName?: string;
  assignedBloodBankUid?: string;
  assignedBloodBankName?: string;
  assignedOxygenUid?: string;
  assignedOxygenName?: string;
  assignedAmbulanceUid?: string;
  assignedAmbulanceName?: string;
  estimatedResponseMinutes?: number;
  auditHistory?: EmergencyAuditItem[];
  lifecycleHistory?: Record<string, EmergencyLifecycleEvent>;
  resourceRequests?: ResourceRequest[];
  rejectionReason?: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ResourceType =
  | 'bed'
  | 'icu'
  | 'blood'
  | 'oxygen'
  | 'ambulance'
  | 'doctor'
  | 'hospital_admission'
  | 'doctor_assistance';
export type RequestStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Accepted'
  | 'Rejected'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled'
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'completed'
  | 'REQUESTED'
  | 'UNDER_REVIEW'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'RESOURCE_CONFIRMED'
  | 'DISPATCHED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export interface ResourceRequest {
  requestId: string; // REQ-YYYYMMDD-XXXX
  caseId: string;
  isSos?: boolean;
  patientUid: string;
  requesterUid?: string;
  patientName?: string;
  providerUid: string;
  providerName: string;
  resourceType: ResourceType;
  details: {
    bedType?: string;
    bloodGroup?: string;
    units?: number;
    cylinders?: number;
    concentrators?: number;
    oxygenType?: string;
    doctorType?: string;
    specialty?: string;
    urgency?: string;
    vehicleType?: string;
    notes?: string;
    pickupAddress?: string;
    pickupCoordinates?: {
      lat: number;
      lng: number;
    };
    destinationAddress?: string;
    destinationCoordinates?: {
      lat: number;
      lng: number;
    };
    emergencyType?: string;
    contactPhone?: string;
    estimatedResponseTimeMinutes?: number;
  };
  status: RequestStatus;
  statusHistory?: Record<string, EmergencyLifecycleEvent>;
  lastStatusEventId?: string;
  assignedAt?: string;
  assignmentCoordinatorUid?: string;
  lastAssignmentAuditId?: string;
  respondedByUid?: string;
  responseDetails?: string;
  rejectionReason?: string;
  respondedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceAssignmentAudit {
  auditId: string;
  requestId: string;
  caseId: string;
  resourceType: ResourceType;
  previousProviderUid: string;
  previousProviderName: string;
  newProviderUid: string;
  newProviderName: string;
  coordinatorUid: string;
  coordinatorName: string;
  timestamp: string;
  reason: string;
}

export type AmbulanceTripStatus =
  | 'dispatched'
  | 'en_route'
  | 'arrived'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'completed';

export interface TripStatusHistoryItem {
  status: AmbulanceTripStatus;
  timestamp: string;
  note?: string;
}

export interface AmbulanceTrip {
  tripId: string;
  requestId: string;
  caseId: string;
  patientUid: string;
  providerUid: string;
  vehicleId: string;
  vehicleType: string;
  driverName: string;
  driverPhone: string;
  pickupLocation: {
    address: string;
    city: string;
    coordinates?: {
      lat: number;
      lng: number;
    };
  };
  destinationLocation: {
    address: string;
    city: string;
    coordinates?: {
      lat: number;
      lng: number;
    };
  };
  status: AmbulanceTripStatus;
  statusHistory: TripStatusHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface HospitalProfile {
  uid: string;
  hospitalName: string;
  registrationNumber: string;
  departments: string[];
  totalBeds: number;
  availableBeds: number;
  totalICU: number;
  availableICU: number;
  totalVentilators: number;
  availableVentilators: number;
  contactNumber: string;
  operatingHours: string;
  city: string;
  state: string;
  address: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  isVerified: boolean;
  lastUpdated: string;
}

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export interface BloodBankProfile {
  uid: string;
  bankName: string;
  licenseNumber: string;
  inventory: Record<BloodGroup, number>;
  contactNumber: string;
  city: string;
  state: string;
  address: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  isVerified: boolean;
  lastUpdated: string;
}

export interface OxygenProfile {
  uid: string;
  providerName: string;
  licenseNumber: string;
  cylindersAvailable: number;
  concentratorsAvailable: number;
  deliveryAvailable: boolean;
  contactNumber: string;
  city: string;
  state: string;
  address: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  isVerified: boolean;
  lastUpdated: string;
}

export interface AmbulanceVehicle {
  vehicleId: string;
  vehicleType: 'BLS' | 'ALS' | 'Patient Transport';
  driverName: string;
  driverPhone: string;
  isAvailable: boolean;
  currentStatus: 'idle' | 'on_trip';
}

export interface AmbulanceProfile {
  uid: string;
  providerName: string;
  licenseNumber: string;
  contactNumber: string;
  city: string;
  state: string;
  address: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  isVerified: boolean;
  vehicles: AmbulanceVehicle[];
  lastUpdated: string;
}

export interface NotificationItem {
  id: string;
  isSos?: boolean;
  recipientUid: string;
  type:
    | 'case_created'
    | 'case_assigned'
    | 'case_updated'
    | 'sos_emergency'
    | 'emergency_dispatch'
    | 'request_received'
    | 'request_assigned'
    | 'request_accepted'
    | 'request_rejected'
    | 'request_cancelled'
    | 'emergency_status_updated'
    | 'ambulance_dispatched'
    | 'ambulance_updated'
    | 'provider_verified'
    | 'provider_data_updated'
    | 'provider_update_approved'
    | 'provider_update_rejected'
    | 'feedback_available'
    | 'system_alert';
  title: string;
  message: string;
  eventId?: string;
  eventType?: string;
  emergencyId?: string;
  previousStatus?: string;
  newStatus?: string;
  relatedCaseId?: string;
  relatedRequestId?: string;
  resourceType?: ResourceRequest['resourceType'];
  resourceDetails?: ResourceRequest['details'];
  actorUid?: string;
  details?: string;
  isRead: boolean;
  createdAt: string;
}

export interface ClinicalNote {
  id: string;
  caseId: string;
  doctorUid: string;
  doctorName: string;
  hospitalName: string;
  noteText: string;
  vitals?: {
    bp?: string;
    pulse?: string;
    spO2?: string;
    temp?: string;
  };
  createdAt: string;
}

export interface ProviderUpdateRequest {
  id: string;
  providerUid: string;
  providerName: string;
  providerRole: UserRole;
  updateType: 'capacity_update' | 'inventory_update' | 'fleet_update';
  details: Record<string, any>;
  summary: string;
  timestamp: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminNote?: string;
  reviewedByUid?: string;
  reviewedAt?: string;
}

export interface CaseFeedbackProviderRef {
  uid?: string;
  name: string;
  role: string;
}

export interface CaseFeedback {
  id: string; // Equal to caseId (guarantees at most one submission per completed case)
  caseId: string;
  patientUid: string;
  patientName: string;
  submittedByUid: string;
  submittedByName: string;
  submittedByRole: UserRole;
  overallRating: number; // 1-5 stars
  hospitalProviderRating: number; // 1-5 stars
  ambulanceApplicable: boolean;
  ambulanceRating: number | null; // 1-5 stars when applicable, null otherwise
  responseTimeSatisfaction: number; // 1-5 stars
  comments: string;
  hospitalUid?: string;
  hospitalName?: string;
  ambulanceUid?: string;
  ambulanceName?: string;
  providerUids: string[];
  providerNames: string[];
  providers: CaseFeedbackProviderRef[];
  caseCompletedAt?: string;
  createdAt: string;
}
