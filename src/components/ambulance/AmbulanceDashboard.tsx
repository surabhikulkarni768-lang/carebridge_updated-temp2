import React, { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../../config/firebase';
import {
  Truck,
  ShieldCheck,
  MapPin,
  Phone,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Plus,
  Play,
  Navigation,
  Clock,
  User,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { dataStore, respondToRequestInFirestore, subscribeRequestsForProviderFromFirestore, subscribeTripsForProviderFromFirestore } from '../../services/dataService';
import { ProviderRequestsPanel } from '../common/ProviderRequestsPanel';
import type { AmbulanceProfile, ResourceRequest, AmbulanceTrip, AmbulanceTripStatus, AmbulanceVehicle } from '../../types';

export const AmbulanceDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const [profile, setProfile] = useState<AmbulanceProfile | null>(null);
  const [requests, setRequests] = useState<ResourceRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [trips, setTrips] = useState<AmbulanceTrip[]>([]);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [rejectingReqId, setRejectingReqId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [respondingReqId, setRespondingReqId] = useState<string | null>(null);

  const isAccepted = (status?: string) =>
    ['accepted', 'completed', 'resolved', 'dispatched', 'confirmed', 'en_route'].includes(
      String(status || '').trim().toLowerCase()
    );

  const isRejected = (status?: string) =>
    ['rejected', 'declined', 'cancelled'].includes(
      String(status || '').trim().toLowerCase()
    );

  const isActionRequired = (status?: string) =>
    !isAccepted(status) && !isRejected(status);

  const isIncomingAssigned = (r: ResourceRequest) =>
    Boolean(r.assignedAt || r.assignmentCoordinatorUid || String(r.status).toUpperCase() !== 'REQUESTED');

  // New vehicle form state
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [newVehicleId, setNewVehicleId] = useState('KA-25-EM-1084');
  const [newVehicleType, setNewVehicleType] = useState<'BLS' | 'ALS' | 'Patient Transport'>('ALS');
  const [newDriverName, setNewDriverName] = useState('Anand Hiremath');
  const [newDriverPhone, setNewDriverPhone] = useState('+91 98452 11084');

  const loadData = () => {
    if (!currentUser) return;
    const prof = dataStore.getAmbulanceProfile(currentUser.uid) || {
      uid: currentUser.uid,
      providerName: currentUser.displayName || 'SwiftCare Emergency Ambulance Fleet',
      registrationNumber: 'REG-AMB-001',
      licenseNumber: 'LIC-AMB-KA-1081',
      contactNumber: currentUser.phone || '+91 836 225 1080',
      totalVehicles: 4,
      availableVehicles: 3,
      vehicles: [
        { vehicleId: 'KA-25-EM-1081', vehicleType: 'ALS', isAvailable: true, driverName: 'Ramesh Patil', driverPhone: '+91 98452 11081', currentStatus: 'idle' },
        { vehicleId: 'KA-25-EM-1082', vehicleType: 'BLS', isAvailable: true, driverName: 'Suresh Gowda', driverPhone: '+91 98452 11082', currentStatus: 'idle' },
        { vehicleId: 'KA-25-EM-1083', vehicleType: 'Patient Transport', isAvailable: true, driverName: 'Mahesh K', driverPhone: '+91 98452 11083', currentStatus: 'idle' }
      ],
      city: currentUser.city || 'Hubballi',
      state: currentUser.state || 'Karnataka',
      address: currentUser.address || 'Station Road Ambulance Depot',
      isVerified: true,
      lastUpdated: new Date().toISOString()
    };
    if (prof) setProfile(prof);
    setTrips(dataStore.getTrips().filter((t) => t.providerUid === currentUser.uid));
  };

  useEffect(() => {
    if (!currentUser) return;
    loadData();
    const unsubscribeStore = dataStore.subscribe(loadData);
    let unsubscribeDoc = () => {};
    if (isFirebaseConfigured && db) {
      try {
        unsubscribeDoc = onSnapshot(doc(db, 'ambulanceProfiles', currentUser.uid), (snap) => {
          if (snap.exists()) {
            const data = snap.data() as AmbulanceProfile;
            setProfile(data);
            dataStore.state.ambulanceProfiles[currentUser.uid] = data;
            dataStore.saveState();
          }
        });
      } catch (err) {}
    }
    const unsubscribeRequests = subscribeRequestsForProviderFromFirestore(
      currentUser.uid,
      (nextRequests) => {
        setRequests(nextRequests);
        setRequestsLoading(false);
        setRequestsError(null);
      },
      (message) => {
        const local = dataStore.getRequestsForProvider(currentUser.uid);
        setRequests(local);
        setRequestsLoading(false);
      }
    );
    const unsubscribeTrips = subscribeTripsForProviderFromFirestore(currentUser.uid, (nextTrips) => {
      setTrips(nextTrips);
    });
    return () => {
      unsubscribeStore();
      unsubscribeDoc();
      unsubscribeRequests();
      unsubscribeTrips();
    };
  }, [currentUser]);

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !profile) return;
    const vehicle: AmbulanceVehicle = {
      vehicleId: newVehicleId,
      vehicleType: newVehicleType,
      driverName: newDriverName,
      driverPhone: newDriverPhone,
      isAvailable: true,
      currentStatus: 'idle'
    };
    const updatedVehicles = [...profile.vehicles, vehicle];
    try {
      await dataStore.updateAmbulanceProfile(currentUser.uid, { vehicles: updatedVehicles });
      setShowAddVehicle(false);
      setSuccessMessage(`Vehicle ${newVehicleId} addition request submitted to Central Coordinator for approval (Pending Review).`);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      window.alert(err instanceof Error ? `Failed to sync vehicle addition to Firestore: ${err.message}` : 'Failed to submit vehicle addition.');
    }
  };

  const handleToggleVehicleAvailability = async (vehicleId: string) => {
    if (!currentUser || !profile) return;
    const updatedVehicles = profile.vehicles.map((v) =>
      v.vehicleId === vehicleId
        ? {
            ...v,
            isAvailable: !v.isAvailable,
            currentStatus: (!v.isAvailable ? 'idle' : 'on_trip') as 'idle' | 'on_trip'
          }
        : v
    );
    try {
      await dataStore.updateAmbulanceProfile(currentUser.uid, { vehicles: updatedVehicles });
      setSuccessMessage(`Fleet availability update submitted to Central Coordinator for approval (Pending Review).`);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      window.alert(err instanceof Error ? `Failed to sync fleet update to Firestore: ${err.message}` : 'Failed to submit fleet update.');
    }
  };

  const handleAcceptRequest = async (reqId: string) => {
    setRespondingReqId(reqId);
    try {
      const coordinatorNotified = await respondToRequestInFirestore(reqId, 'accepted');
      setSuccessMessage(coordinatorNotified
        ? 'Ambulance request accepted. The coordinator was notified.'
        : 'Ambulance request accepted. The status is visible in the coordinator live request list.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not respond to the request.');
    } finally {
      setRespondingReqId(null);
    }
  };

  const handleRejectRequest = async (reqId: string) => {
    if (rejectionReason.trim().length < 5) {
      window.alert('Enter a rejection reason of at least five characters.');
      return;
    }
    setRespondingReqId(reqId);
    try {
      const coordinatorNotified = await respondToRequestInFirestore(reqId, 'rejected', rejectionReason.trim());
      setRejectingReqId(null);
      setRejectionReason('');
      setSuccessMessage(coordinatorNotified
        ? 'Ambulance request declined. The coordinator was notified.'
        : 'Ambulance request declined. The status is visible in the coordinator live request list.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not respond to the request.');
    } finally {
      setRespondingReqId(null);
    }
  };

  const tripStatuses: AmbulanceTripStatus[] = [
    'dispatched',
    'en_route',
    'arrived',
    'picked_up',
    'in_transit',
    'delivered',
    'completed'
  ];

  const handleAdvanceTrip = (trip: AmbulanceTrip) => {
    const currentIndex = tripStatuses.indexOf(trip.status);
    if (currentIndex < tripStatuses.length - 1) {
      const nextStatus = tripStatuses[currentIndex + 1];
      dataStore.updateTripStatus(trip.tripId, nextStatus);
      setSuccessMessage(`Trip status advanced to ${nextStatus.toUpperCase().replace('_', ' ')}.`);
      setTimeout(() => setSuccessMessage(null), 3000);
    }
  };

  if (!profile) {
    return (
      <div className="max-w-7xl mx-auto p-8 space-y-4 text-center text-slate-500">
        Loading Ambulance Provider Dashboard...
        {requestsError && <p role="alert" className="text-sm text-red-700">{requestsError}</p>}
        {currentUser && <ProviderRequestsPanel providerUid={currentUser.uid} title="Assigned Ambulance Requests" />}
      </div>
    );
  }

  const pendingRequests = requests.filter((r) => isIncomingAssigned(r) && isActionRequired(r.status));
  const activeTrips = trips.filter((t) => t.status !== 'completed');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Banner */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0 text-amber-600">
            <Truck className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{profile.providerName}</h1>
              {profile.isVerified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5" /> Certified Fleet
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-y-1 gap-x-4 mt-1.5 text-xs text-slate-500">
              <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {profile.address}, {profile.city}</span>
              <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {profile.contactNumber}</span>
              <span className="text-slate-400">License: {profile.licenseNumber}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowAddVehicle(true)}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Vehicle
          </button>
          <button
            onClick={loadData}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {successMessage}
        </div>
      )}

      {/* ACTIVE AMBULANCE TRIPS LIFECYCLE (Task 14) */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Navigation className="w-5 h-5 text-amber-600" /> Active Emergency Trips (Live Stepper)
            </h2>
            <p className="text-xs text-slate-500">
              Manage the 7-step lifecycle: Dispatched → En Route → Arrived → Picked Up → In Transit → Delivered → Completed.
            </p>
          </div>
          <span className="text-xs font-bold bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full">
            {activeTrips.length} In Progress
          </span>
        </div>

        {activeTrips.length === 0 ? (
          <div className="py-6 text-center text-slate-400 text-xs">
            No trips currently in transit. Dispatched emergency requests appear here.
          </div>
        ) : (
          <div className="space-y-4">
            {activeTrips.map((trip) => {
              const currentStepIndex = tripStatuses.indexOf(trip.status);
              const isFinal = trip.status === 'completed';
              return (
                <div key={trip.tripId} className="p-5 rounded-xl border-2 border-amber-200 bg-amber-50/20 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-base text-slate-900 font-mono">{trip.tripId}</span>
                        <span className="text-xs bg-slate-200 font-mono px-2 py-0.5 rounded text-slate-800">
                          Case: {trip.caseId}
                        </span>
                        <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-900">
                          {trip.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-slate-600">
                        <span>Vehicle: <strong>{trip.vehicleId}</strong> ({trip.vehicleType})</span>
                        <span>Driver: <strong>{trip.driverName}</strong> ({trip.driverPhone})</span>
                      </div>
                    </div>

                    {!isFinal && (
                      <button
                        onClick={() => handleAdvanceTrip(trip)}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        Advance Status: {tripStatuses[currentStepIndex + 1]?.toUpperCase().replace('_', ' ')}
                      </button>
                    )}
                  </div>

                  {/* Locations */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-white rounded-xl border border-amber-100 text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400">Pickup Location</span>
                      <p className="font-medium text-slate-800 mt-0.5">{trip.pickupLocation.address}</p>
                      {trip.pickupLocation.coordinates && (
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${trip.pickupLocation.coordinates.lat},${trip.pickupLocation.coordinates.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-bold text-amber-700 hover:text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200"
                        >
                          <Navigation className="w-3 h-3" /> Navigate to Patient Pickup
                        </a>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400">Destination</span>
                      <p className="font-medium text-slate-800 mt-0.5">{trip.destinationLocation.address}</p>
                    </div>
                  </div>

                  {/* 7-Step Visual Stepper */}
                  <div className="pt-2">
                    <div className="grid grid-cols-2 sm:grid-cols-7 gap-1">
                      {tripStatuses.map((st, i) => {
                        const isDone = i <= currentStepIndex;
                        const isCurrent = i === currentStepIndex;
                        return (
                          <div
                            key={st}
                            className={`p-2 rounded-lg text-center transition-all ${
                              isCurrent
                                ? 'bg-amber-500 text-white font-bold shadow-xs'
                                : isDone
                                ? 'bg-amber-100 text-amber-900 font-semibold'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            <div className="text-[10px] tracking-tight truncate">
                              {i + 1}. {st.replace('_', ' ')}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Grid: Vehicle Fleet + Incoming Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Registered Vehicles */}
        <div className="lg:col-span-1 space-y-4">
          {/* Pending Coordinator Review Banner */}
          {(() => {
            const pendingUpdate = (dataStore.getProviderUpdateRequests() || []).find(
              (u) => u.providerUid === currentUser?.uid && (!u.status || u.status === 'PENDING')
            );
            if (!pendingUpdate) return null;
            return (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs space-y-1">
                <div className="font-bold text-amber-900 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Pending Coordinator Review</span>
                </div>
                <p className="text-amber-800 text-[11px]">
                  Requested fleet update ({pendingUpdate.summary}) is awaiting Coordinator review and acceptance in the Admin Dashboard before going live.
                </p>
              </div>
            );
          })()}

          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Truck className="w-5 h-5 text-amber-600" /> Fleet Vehicles ({profile.vehicles.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowAddVehicle(true)}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg flex items-center gap-1 shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Vehicle
              </button>
            </div>

            <div className="space-y-3">
              {profile.vehicles.map((v) => (
                <div key={v.vehicleId} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 font-mono">{v.vehicleId}</span>
                    <button
                      type="button"
                      title="Click to toggle availability"
                      onClick={() => handleToggleVehicleAvailability(v.vehicleId)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full transition-colors cursor-pointer ${
                        v.isAvailable
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                      }`}
                    >
                      {v.isAvailable ? 'Available' : 'On Active Trip'}
                    </button>
                  </div>
                  <div className="text-slate-600">Type: <span className="font-semibold text-slate-800">{v.vehicleType}</span></div>
                  <div className="text-slate-600">Driver: <span className="font-semibold text-slate-800">{v.driverName}</span> ({v.driverPhone})</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Incoming Requests Queue */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                Incoming Trip Requests
                {pendingRequests.length > 0 && (
                  <span className="bg-amber-500 text-white text-xs font-bold px-2 py-0.5 rounded-full animate-pulse">
                    {pendingRequests.length} Pending
                  </span>
                )}
              </h2>
            </div>

            {requestsError ? (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{requestsError}</div>
            ) : requestsLoading ? (
              <div className="py-8 text-center text-slate-500 text-xs">Loading assigned ambulance requests...</div>
            ) : requests.filter((r) => String(r.status).toUpperCase() !== 'REQUESTED').length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No assigned ambulance trip requests received yet.
              </div>
            ) : (
              <div className="space-y-3">
                {requests.filter((r) => String(r.status).toUpperCase() !== 'REQUESTED').map((req) => (
                  <div
                    key={req.requestId}
                    className={`p-4 rounded-xl border flex flex-col gap-3 transition-all ${
                      req.isSos
                        ? 'border-red-400 bg-red-50/30 shadow-md ring-1 ring-red-300'
                        : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {req.isSos && (
                            <span className="text-[11px] font-black uppercase tracking-wider bg-red-600 text-white px-2 py-0.5 rounded shadow-xs animate-pulse flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 text-amber-200" />
                              🚨 SOS EMERGENCY
                            </span>
                          )}
                          <span className="font-bold text-sm text-slate-900">{req.patientName || 'Emergency Patient'}</span>
                          <span className="text-xs font-mono bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">
                            {req.caseId}
                          </span>
                          {req.details.emergencyType && (
                            <span className="text-xs font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded">
                              {req.details.emergencyType}
                            </span>
                          )}
                          <span className="text-xs font-bold text-red-800 bg-red-100 px-2 py-0.5 rounded">
                            Priority: {req.details.urgency || 'Critical'}
                          </span>
                          <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                            {req.details.vehicleType || 'ALS Ambulance'}
                          </span>
                        </div>
                        {req.details.contactPhone && (
                          <p className="text-xs text-slate-700 font-semibold mt-1">
                            Contact Phone: 📞 {req.details.contactPhone}
                          </p>
                        )}
                        <p className="text-xs text-slate-600 mt-1">
                          Pickup: <strong>{req.details.pickupAddress || 'Patient Incident Location'}</strong>
                        </p>
                        {req.details.pickupCoordinates && (
                          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                            <span className="text-[11px] font-mono text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
                              GPS: {req.details.pickupCoordinates.lat.toFixed(5)}, {req.details.pickupCoordinates.lng.toFixed(5)}
                            </span>
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${req.details.pickupCoordinates.lat},${req.details.pickupCoordinates.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              <span>Navigate to Patient</span>
                            </a>
                          </div>
                        )}
                        <p className="text-xs text-slate-600 mt-1">
                          Destination: <strong>{req.details.destinationAddress || 'Assigned Hospital'}</strong>
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Assigned: {new Date(req.assignedAt || req.createdAt).toLocaleString()}
                        </p>
                        {req.respondedAt && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            Response {new Date(req.respondedAt).toLocaleString()} by {req.respondedByUid || 'provider'}
                            {req.responseDetails && String(req.status).toLowerCase() === 'accepted' ? ` - ${req.responseDetails}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto">
                        {isActionRequired(req.status) ? (
                          <>
                            <button
                              type="button"
                              disabled={respondingReqId !== null}
                              onClick={() => {
                                setRejectionReason('');
                                setRejectingReqId(req.requestId);
                              }}
                              className="px-3.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 rounded-lg border border-red-200 transition-colors disabled:opacity-50"
                            >
                              Decline
                            </button>
                            <button
                              type="button"
                              disabled={respondingReqId !== null}
                              onClick={() => handleAcceptRequest(req.requestId)}
                              className="px-4 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {respondingReqId === req.requestId ? 'Dispatching...' : 'Accept Request'}
                            </button>
                          </>
                        ) : isAccepted(req.status) ? (
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Accepted & Dispatched
                          </span>
                        ) : isRejected(req.status) ? (
                          <div className="text-right">
                            <span className="text-xs font-bold text-red-700 bg-red-100 px-2.5 py-1 rounded-full inline-flex items-center gap-1">
                              <XCircle className="w-3.5 h-3.5" /> Declined
                            </span>
                            {(req.rejectionReason || req.responseDetails) && (
                              <p className="mt-1 text-[11px] text-red-700 font-medium">Reason: {req.rejectionReason || req.responseDetails}</p>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {rejectingReqId === req.requestId && (
                      <div className="w-full space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 mt-1">
                        <label htmlFor={`ambulance-rejection-${req.requestId}`} className="block text-xs font-semibold text-red-900">
                          Rejection reason (required):
                        </label>
                        <textarea
                          id={`ambulance-rejection-${req.requestId}`}
                          required
                          minLength={3}
                          rows={2}
                          value={rejectionReason}
                          onChange={(event) => setRejectionReason(event.target.value)}
                          placeholder="e.g. All ALS ambulances actively deployed on emergency trips, estimated wait > 45 mins"
                          className="w-full rounded-lg border border-red-300 bg-white p-2 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-red-500"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={respondingReqId !== null}
                            onClick={() => setRejectingReqId(null)}
                            className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={respondingReqId !== null || rejectionReason.trim().length < 3}
                            onClick={() => handleRejectRequest(req.requestId)}
                            className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {respondingReqId === req.requestId ? 'Saving...' : 'Confirm Rejection'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Vehicle Modal */}
      {showAddVehicle && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleAddVehicle} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-slate-900 text-base">Register New Fleet Ambulance</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Registration / Plate Number</label>
                <input
                  type="text"
                  required
                  value={newVehicleId}
                  onChange={(e) => setNewVehicleId(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Vehicle Classification</label>
                <select
                  value={newVehicleType}
                  onChange={(e) => setNewVehicleType(e.target.value as any)}
                  className="w-full p-2 border border-slate-300 rounded-lg"
                >
                  <option value="ALS">Advanced Life Support (ALS) with Defibrillator</option>
                  <option value="BLS">Basic Life Support (BLS)</option>
                  <option value="Patient Transport">Patient Transport / Non-Critical</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Driver Name</label>
                <input
                  type="text"
                  required
                  value={newDriverName}
                  onChange={(e) => setNewDriverName(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Driver Emergency Phone</label>
                <input
                  type="text"
                  required
                  value={newDriverPhone}
                  onChange={(e) => setNewDriverPhone(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddVehicle(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs"
              >
                Add to Dispatch Fleet
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
