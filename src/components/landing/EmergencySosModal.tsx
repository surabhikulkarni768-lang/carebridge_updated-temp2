import React, { useState, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  MapPin,
  Phone,
  User,
  Heart,
  Navigation,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  X,
  Radio,
  RotateCw,
  Truck,
  ShieldAlert,
  ChevronRight,
  Info
} from 'lucide-react';
import {
  createSosEmergencyCase,
  subscribeSosCaseLiveStatus,
  type SosEmergencyResult
} from '../../services/dataService';
import type { EmergencyCase, ResourceRequest, AmbulanceTrip, AmbulanceTripStatus } from '../../types';

interface EmergencySosModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeCaseId?: string | null;
  onCaseCreated?: (caseId: string) => void;
}

const TRIP_STEP_SEQUENCE: AmbulanceTripStatus[] = [
  'dispatched',
  'en_route',
  'arrived',
  'picked_up',
  'in_transit',
  'delivered',
  'completed'
];

export const EmergencySosModal: React.FC<EmergencySosModalProps> = ({
  isOpen,
  onClose,
  activeCaseId,
  onCaseCreated
}) => {
  // Form fields
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [bloodGroup, setBloodGroup] = useState('Unknown');
  const [emergencyType, setEmergencyType] = useState<'Accident' | 'Medical Emergency' | 'Other'>('Accident');
  const [contactPhone, setContactPhone] = useState('');
  
  // Location & GPS state
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [locationAddress, setLocationAddress] = useState('');
  const [gpsStatus, setGpsStatus] = useState<'requesting' | 'acquired' | 'failed' | 'manual'>('requesting');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [showManualLocation, setShowManualLocation] = useState(false);

  // Submission & Tracking state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [trackedCaseId, setTrackedCaseId] = useState<string | null>(activeCaseId || null);
  const [sosResult, setSosResult] = useState<SosEmergencyResult | null>(null);
  const [liveCase, setLiveCase] = useState<EmergencyCase | null>(null);
  const [liveRequest, setLiveRequest] = useState<ResourceRequest | null>(null);
  const [liveTrip, setLiveTrip] = useState<AmbulanceTrip | null>(null);
  const [copiedCaseId, setCopiedCaseId] = useState(false);

  // Sync activeCaseId prop
  useEffect(() => {
    if (activeCaseId) {
      setTrackedCaseId(activeCaseId);
    }
  }, [activeCaseId]);

  // Request GPS position automatically when modal opens into form mode
  const requestCurrentGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('failed');
      setGpsError('Geolocation is not supported by your browser. Please enter location manually.');
      setShowManualLocation(true);
      return;
    }

    setGpsStatus('requesting');
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latitude = Number(pos.coords.latitude.toFixed(6));
        const longitude = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy);

        setLat(latitude);
        setLng(longitude);
        setAccuracyMeters(accuracy);
        setGpsStatus('acquired');

        // Provide a default human-readable coordinate address
        if (!locationAddress) {
          setLocationAddress(`Current GPS Fix: ${latitude}, ${longitude}`);
        }
      },
      (err) => {
        setGpsStatus('failed');
        let errorMsg = 'Could not acquire GPS position.';
        if (err.code === err.PERMISSION_DENIED) {
          errorMsg = 'GPS location permission was denied. Please enter your address or coordinates manually.';
        } else if (err.code === err.TIMEOUT) {
          errorMsg = 'GPS location request timed out. Please enter your location manually.';
        }
        setGpsError(errorMsg);
        setShowManualLocation(true);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  };

  useEffect(() => {
    if (isOpen && !trackedCaseId) {
      requestCurrentGps();
    }
  }, [isOpen, trackedCaseId]);

  // Subscribe to live status when tracking a submitted SOS case
  useEffect(() => {
    if (!isOpen || !trackedCaseId) return;

    const unsubscribe = subscribeSosCaseLiveStatus(trackedCaseId, (data) => {
      setLiveCase(data.caseRecord);
      setLiveRequest(data.request);
      setLiveTrip(data.trip);
    });

    return () => {
      unsubscribe();
    };
  }, [isOpen, trackedCaseId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!patientName.trim()) {
      setSubmitError('Please enter the patient full name.');
      return;
    }

    if (!age || Number(age) <= 0) {
      setSubmitError('Please enter a valid age.');
      return;
    }

    // Determine coordinates
    let finalLat = lat;
    let finalLng = lng;

    if (finalLat === null || finalLng === null) {
      // If user typed coordinates or fallback
      setSubmitError('Please allow GPS location or provide valid coordinates for emergency dispatch.');
      setShowManualLocation(true);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createSosEmergencyCase({
        patientName: patientName.trim(),
        age: Number(age),
        bloodGroup,
        emergencyType,
        contactPhone: contactPhone.trim() || undefined,
        coordinates: {
          lat: finalLat,
          lng: finalLng
        },
        locationAddress: locationAddress.trim() || `Incident Coordinates: ${finalLat}, ${finalLng}`,
        accuracyMeters
      });

      if (!result.success) {
        setSubmitError(result.error || 'Failed to submit emergency request.');
        setIsSubmitting(false);
        return;
      }

      setSosResult(result);
      setTrackedCaseId(result.caseId);
      if (result.caseRecord) {
        setLiveCase(result.caseRecord);
      }
      if (onCaseCreated) {
        onCaseCreated(result.caseId);
      }
      try {
        sessionStorage.setItem('carebridge_active_sos_case_id', result.caseId);
      } catch (e) {}
    } catch (err: any) {
      setSubmitError(err.message || 'An unexpected error occurred while transmitting the SOS request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyCaseId = () => {
    if (!trackedCaseId) return;
    try {
      navigator.clipboard.writeText(trackedCaseId);
      setCopiedCaseId(true);
      setTimeout(() => setCopiedCaseId(false), 2500);
    } catch (e) {}
  };

  // Status computation for tracking view
  const currentStatus = liveCase?.status || sosResult?.requestStatus || 'REQUESTED';
  const assignedAmbulanceName =
    liveCase?.assignedAmbulanceName ||
    liveRequest?.providerName ||
    sosResult?.assignedAmbulance?.providerName;
  const isAcceptedOrDispatched =
    currentStatus === 'ACCEPTED' ||
    currentStatus === 'DISPATCHED' ||
    currentStatus === 'IN_PROGRESS' ||
    currentStatus === 'RESOURCE_CONFIRMED' ||
    Boolean(liveCase?.sosDispatched) ||
    Boolean(liveTrip);
  const isDeclined = currentStatus === 'UNDER_REVIEW' && Boolean(liveCase?.rejectionReason);
  const isNoAmbulanceAvailable =
    !assignedAmbulanceName &&
    (Boolean(sosResult?.warning) || liveCase?.serviceStatuses?.ambulance === 'Unavailable - Admin Alerted');

  const currentTripStatus = liveTrip?.status || (isAcceptedOrDispatched ? 'dispatched' : null);
  const tripStepIndex = currentTripStatus ? TRIP_STEP_SEQUENCE.indexOf(currentTripStatus) : -1;

  const effectiveLat = liveCase?.incidentCoordinates?.lat ?? lat;
  const effectiveLng = liveCase?.incidentCoordinates?.lng ?? lng;
  const googleMapsUrl =
    effectiveLat !== null && effectiveLng !== null
      ? `https://www.google.com/maps?q=${effectiveLat},${effectiveLng}`
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border-2 border-red-500 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white px-5 sm:px-7 py-4.5 flex items-center justify-between shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0 shadow-inner">
              <AlertTriangle className="w-6 h-6 text-amber-200 animate-pulse fill-amber-300/30" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="sos-modal-title" className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  EMERGENCY SOS
                </h2>
                <span className="text-[10px] font-extrabold uppercase tracking-widest bg-white/20 text-white px-2 py-0.5 rounded-full border border-white/30">
                  Priority 1
                </span>
              </div>
              <p className="text-xs text-rose-100 font-medium">
                Instant emergency aid • No login or registration required
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-rose-100 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            aria-label="Close Emergency SOS Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-7 max-h-[80vh] overflow-y-auto space-y-5">
          {/* VIEW A: TRACKING VIEW (When case has been submitted) */}
          {trackedCaseId ? (
            <div className="space-y-5">
              {/* Case ID Banner */}
              <div className="p-4 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Active Emergency Case ID
                  </span>
                  <div className="font-mono text-xl sm:text-2xl font-black text-amber-300 tracking-tight">
                    {trackedCaseId}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={copyCaseId}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-900 bg-amber-300 hover:bg-amber-400 rounded-xl transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedCaseId ? 'Copied!' : 'Copy ID'}</span>
                  </button>
                  {googleMapsUrl && (
                    <a
                      href={googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-white bg-slate-800 hover:bg-slate-700 rounded-xl border border-slate-700 transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5 text-red-400" />
                      <span>Map</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Live Status Card */}
              <div
                className={`p-5 rounded-2xl border-2 transition-all ${
                  isAcceptedOrDispatched
                    ? 'border-emerald-300 bg-emerald-50/50'
                    : isNoAmbulanceAvailable
                    ? 'border-amber-300 bg-amber-50/50'
                    : isDeclined
                    ? 'border-orange-300 bg-orange-50/50'
                    : 'border-red-300 bg-red-50/40'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5">
                    {isAcceptedOrDispatched ? (
                      <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <Truck className="w-5 h-5 animate-bounce" />
                      </div>
                    ) : isNoAmbulanceAvailable ? (
                      <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center">
                        <Clock className="w-5 h-5 animate-spin" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                        Live Emergency Status
                      </span>
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          isAcceptedOrDispatched
                            ? 'bg-emerald-200 text-emerald-900'
                            : isNoAmbulanceAvailable
                            ? 'bg-amber-200 text-amber-900'
                            : 'bg-red-200 text-red-900'
                        }`}
                      >
                        {liveTrip
                          ? `Ambulance: ${liveTrip.status.toUpperCase().replace('_', ' ')}`
                          : currentStatus.toUpperCase().replace('_', ' ')}
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {liveTrip
                        ? `Ambulance Dispatched: ${liveTrip.vehicleId}`
                        : isAcceptedOrDispatched
                        ? `Ambulance Confirmed: ${assignedAmbulanceName}`
                        : assignedAmbulanceName
                        ? `Assigned: ${assignedAmbulanceName}`
                        : isNoAmbulanceAvailable
                        ? 'No Fleet Ambulance Immediately Available'
                        : 'Awaiting Provider Assignment'}
                    </h3>

                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {liveTrip ? (
                        <>
                          Driver <strong>{liveTrip.driverName}</strong> ({liveTrip.driverPhone}) is en route with vehicle{' '}
                          <strong>{liveTrip.vehicleId}</strong> ({liveTrip.vehicleType}).
                        </>
                      ) : isAcceptedOrDispatched ? (
                        <>
                          <strong>{assignedAmbulanceName}</strong> has accepted your request. Vehicle is currently being
                          prepared for immediate departure.
                        </>
                      ) : assignedAmbulanceName ? (
                        <>
                          Assigned to <strong>{assignedAmbulanceName}</strong>. Awaiting emergency crew confirmation and
                          dispatch. Central Administrator has been alerted.
                        </>
                      ) : isNoAmbulanceAvailable ? (
                        <>
                          ⚠️ No verified ambulance currently has an idle vehicle in the immediate area. Emergency
                          coordinators and nearby hospital response teams have been notified to expedite manual
                          intervention.
                        </>
                      ) : (
                        <>
                          Your emergency request has been received by CareBridge dispatch. Locating the nearest verified
                          response team...
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* 7-Step Ambulance Progression Visualizer (When Trip is Active) */}
                {isAcceptedOrDispatched && (
                  <div className="mt-4 pt-4 border-t border-slate-200/60">
                    <div className="text-[11px] font-bold text-slate-600 mb-2 flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-teal-600" />
                      <span>Ambulance Dispatch Progression:</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-7 gap-1">
                      {TRIP_STEP_SEQUENCE.map((st, i) => {
                        const isDone = tripStepIndex >= 0 && i <= tripStepIndex;
                        const isCurrent = tripStepIndex >= 0 && i === tripStepIndex;
                        return (
                          <div
                            key={st}
                            className={`p-2 rounded-lg text-center transition-all ${
                              isCurrent
                                ? 'bg-emerald-600 text-white font-bold shadow-xs ring-2 ring-emerald-300'
                                : isDone
                                ? 'bg-emerald-100 text-emerald-900 font-semibold'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            <div className="text-[10px] tracking-tight truncate capitalize">
                              {st.replace('_', ' ')}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Patient & Incident Details Card */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="font-bold text-slate-900 uppercase tracking-wider text-[11px] border-b border-slate-200 pb-2">
                  Emergency Details Recorded
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-700">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Patient Name</span>
                    <span className="font-bold text-slate-900">{liveCase?.patientName || patientName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Age & Blood Group</span>
                    <span>
                      {liveCase?.patientAge || age} years •{' '}
                      <strong>{liveCase?.patientBloodGroup || bloodGroup}</strong>
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Emergency Category</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-red-700 bg-red-100 px-2 py-0.5 rounded">
                      {liveCase?.sosEmergencyType || liveCase?.category || emergencyType}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Contact Number</span>
                    <span>{liveCase?.patientPhone || contactPhone || 'Not provided'}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Pickup GPS Coordinates</span>
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-0.5">
                    <span className="font-mono text-slate-800 font-medium">
                      {effectiveLat !== null && effectiveLng !== null
                        ? `${effectiveLat.toFixed(5)}, ${effectiveLng.toFixed(5)}`
                        : 'GPS Coordinates not available'}
                    </span>
                    {googleMapsUrl && (
                      <a
                        href={googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-teal-700 hover:text-teal-800 font-bold inline-flex items-center gap-1 text-[11px]"
                      >
                        <ExternalLink className="w-3 h-3" /> Open in Google Maps
                      </a>
                    )}
                  </div>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    {liveCase?.location?.address || locationAddress}
                  </p>
                </div>
              </div>

              {/* Instructions Callout */}
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-start gap-2.5">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Keep this window open or save your Case ID ({trackedCaseId}).
                  </p>
                  <p className="text-[11px] text-blue-800">
                    This page automatically updates in real time as the ambulance crew responds. If you close this
                    window, you can view your case status anytime using the Emergency SOS button.
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setTrackedCaseId(null);
                    setSosResult(null);
                    setLiveCase(null);
                    setLiveRequest(null);
                    setLiveTrip(null);
                    setPatientName('');
                    setAge('');
                    setContactPhone('');
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  New Emergency Request
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-6 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-sm transition-colors cursor-pointer"
                >
                  Close & Keep Monitoring
                </button>
              </div>
            </div>
          ) : (
            /* VIEW B: MINIMAL SOS INTAKE FORM */
            <form onSubmit={handleSubmit} className="space-y-4.5">
              {/* Emergency Type Selector */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                  Emergency Type <span className="text-red-600">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Accident', 'Medical Emergency', 'Other'] as const).map((type) => {
                    const isSelected = emergencyType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setEmergencyType(type)}
                        className={`p-3 rounded-2xl border-2 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                          isSelected
                            ? 'border-red-600 bg-red-50 text-red-900 font-extrabold shadow-xs ring-2 ring-red-200'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700 font-semibold'
                        }`}
                      >
                        <ShieldAlert
                          className={`w-5 h-5 ${isSelected ? 'text-red-600' : 'text-slate-400'}`}
                        />
                        <span className="text-xs leading-tight">{type}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Patient Basic Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="sos-patient-name" className="block text-xs font-bold text-slate-700 mb-1">
                    Patient Full Name <span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="sos-patient-name"
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="e.g. Rahul Deshpande"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="sos-patient-age" className="block text-xs font-bold text-slate-700 mb-1">
                      Age <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="sos-patient-age"
                      type="number"
                      required
                      min={1}
                      max={120}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="e.g. 42"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="sos-blood-group" className="block text-xs font-bold text-slate-700 mb-1">
                      Blood Group
                    </label>
                    <select
                      id="sos-blood-group"
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                    >
                      <option value="Unknown">Unknown</option>
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Contact Phone (Optional) */}
              <div>
                <label htmlFor="sos-contact-phone" className="block text-xs font-bold text-slate-700 mb-1">
                  Contact Phone Number <span className="text-slate-400 font-normal">(Optional, for driver callback)</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="sos-contact-phone"
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="e.g. +91 98451 98765"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  />
                </div>
              </div>

              {/* Current GPS Location & Accuracy */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-red-600" />
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Current GPS Location <span className="text-red-600">*</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={requestCurrentGps}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 hover:text-red-800 cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3" /> Retry GPS
                  </button>
                </div>

                {gpsStatus === 'requesting' && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 flex items-center gap-2.5 text-xs text-slate-600">
                    <RotateCw className="w-4 h-4 animate-spin text-red-600" />
                    <span>Detecting your exact GPS coordinates from your device...</span>
                  </div>
                )}

                {gpsStatus === 'acquired' && lat !== null && lng !== null && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>GPS Location Detected</span>
                      </div>
                      {accuracyMeters !== null && (
                        <span className="text-[11px] font-semibold bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded-md">
                          Accuracy: ±{accuracyMeters} m
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-slate-800 font-semibold">
                      Lat: {lat.toFixed(5)}, Lng: {lng.toFixed(5)}
                    </div>
                    {locationAddress && <p className="text-[11px] text-slate-600">{locationAddress}</p>}
                  </div>
                )}

                {gpsStatus === 'failed' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>GPS Acquisition Issue</span>
                    </div>
                    <p className="text-[11px] text-amber-800">{gpsError}</p>
                  </div>
                )}

                {/* Manual Coordinate / Address Entry Toggle */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowManualLocation(!showManualLocation)}
                    className="text-[11px] font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform ${showManualLocation ? 'rotate-90' : ''}`}
                    />
                    <span>{showManualLocation ? 'Hide Manual Location Entry' : 'Manual Location / Adjust Coordinates'}</span>
                  </button>

                  {showManualLocation && (
                    <div className="mt-2.5 p-3 rounded-xl bg-white border border-slate-200 space-y-2.5 text-xs">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Incident Address / Landmark
                        </label>
                        <input
                          type="text"
                          value={locationAddress}
                          onChange={(e) => setLocationAddress(e.target.value)}
                          placeholder="e.g. Near Toll Gate, Vidyanagar Main Road, Hubballi"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Latitude</label>
                          <input
                            type="number"
                            step="any"
                            value={lat ?? ''}
                            onChange={(e) => setLat(parseFloat(e.target.value) || null)}
                            placeholder="15.36470"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Longitude</label>
                          <input
                            type="number"
                            step="any"
                            value={lng ?? ''}
                            onChange={(e) => setLng(parseFloat(e.target.value) || null)}
                            placeholder="75.12400"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Error Alert */}
              {submitError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white font-black text-sm tracking-wide uppercase shadow-lg shadow-red-600/30 transition-all cursor-pointer flex items-center justify-center gap-2.5 disabled:opacity-60"
                >
                  <AlertTriangle className="w-5 h-5 text-amber-200" />
                  <span>{isSubmitting ? 'Transmitting Emergency SOS...' : '🚨 Send Emergency Request'}</span>
                </button>
                <p className="text-[11px] text-center text-slate-400 mt-2">
                  By clicking, emergency dispatchers and nearest ambulances will be alerted immediately with your location.
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
