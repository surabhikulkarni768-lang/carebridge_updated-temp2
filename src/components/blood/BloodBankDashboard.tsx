import React, { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../../config/firebase';
import {
  Droplet,
  ShieldCheck,
  MapPin,
  Phone,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  Minus,
  AlertTriangle,
  Building2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { dataStore, respondToRequestInFirestore, subscribeRequestsForProviderFromFirestore } from '../../services/dataService';
import { ProviderRequestsPanel } from '../common/ProviderRequestsPanel';
import type { BloodBankProfile, ResourceRequest, BloodGroup } from '../../types';

export const BloodBankDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const [profile, setProfile] = useState<BloodBankProfile | null>(null);
  const [requests, setRequests] = useState<ResourceRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [inventory, setInventory] = useState<Record<BloodGroup, number>>({
    'A+': 18, 'A-': 5, 'B+': 24, 'B-': 3, 'AB+': 9, 'AB-': 2, 'O+': 31, 'O-': 6
  });
  const [isUpdating, setIsUpdating] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [rejectingReqId, setRejectingReqId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [respondingReqId, setRespondingReqId] = useState<string | null>(null);

  const isAccepted = (status?: string) =>
    ['accepted', 'completed', 'resolved', 'confirmed', 'allocated', 'dispatched'].includes(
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

  const loadData = () => {
    if (!currentUser) return;
    const prof = dataStore.getBloodBankProfile(currentUser.uid) || {
      uid: currentUser.uid,
      bankName: currentUser.displayName || 'Red Cross Regional Blood Centre',
      registrationNumber: 'REG-BB-001',
      licenseNumber: 'LIC-BB-KA-2024-0012',
      contactNumber: currentUser.phone || '+91 836 237 1234',
      inventory: { 'A+': 18, 'A-': 5, 'B+': 24, 'B-': 3, 'AB+': 9, 'AB-': 2, 'O+': 31, 'O-': 6 },
      city: currentUser.city || 'Hubballi',
      state: currentUser.state || 'Karnataka',
      address: currentUser.address || 'Club Road, Deshpande Nagar',
      isVerified: true,
      lastUpdated: new Date().toISOString()
    };
    if (prof) {
      setProfile(prof);
      setInventory(prof.inventory);
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    loadData();
    const unsubscribeStore = dataStore.subscribe(loadData);
    let unsubscribeDoc = () => {};
    if (isFirebaseConfigured && db) {
      try {
        unsubscribeDoc = onSnapshot(doc(db, 'bloodBankProfiles', currentUser.uid), (snap) => {
          if (snap.exists()) {
            const data = snap.data() as BloodBankProfile;
            setProfile(data);
            if (data.inventory) {
              setInventory(data.inventory);
            }
            dataStore.state.bloodBankProfiles[currentUser.uid] = data;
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
    return () => {
      unsubscribeStore();
      unsubscribeDoc();
      unsubscribeRequests();
    };
  }, [currentUser]);

  const handleUnitChange = (group: BloodGroup, delta: number) => {
    setInventory((prev) => ({
      ...prev,
      [group]: Math.max(0, (prev[group] || 0) + delta)
    }));
  };

  const handleSaveInventory = async () => {
    if (!currentUser) return;
    setIsUpdating(true);
    try {
      await dataStore.updateBloodBankProfile(currentUser.uid, { inventory });
      setSuccessMessage('Blood inventory update request submitted to Central Coordinator for approval (Pending Review).');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (e) {
      window.alert(e instanceof Error ? `Failed to sync blood inventory update to Firestore: ${e.message}` : 'Failed to submit blood inventory update.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAccept = async (reqId: string) => {
    const req = requests.find((r) => r.requestId === reqId);
    if (!req) return;
    const bg = req.details.bloodGroup as BloodGroup;
    const units = req.details.units || 1;

    if (bg && (inventory[bg] || 0) < units) {
      alert(`Critical shortage: Requested ${units} units of ${bg}, but only ${inventory[bg] || 0} are currently available. Update inventory before accepting.`);
      return;
    }

    setRespondingReqId(reqId);
    try {
      const coordinatorNotified = await respondToRequestInFirestore(reqId, 'accepted');
      setSuccessMessage(coordinatorNotified
        ? 'Blood request accepted. The coordinator was notified.'
        : 'Blood request accepted. The status is visible in the coordinator live request list.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not respond to the request.');
    } finally {
      setRespondingReqId(null);
    }
  };

  const handleReject = async (reqId: string) => {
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
        ? 'Blood request declined. The coordinator was notified.'
        : 'Blood request declined. The status is visible in the coordinator live request list.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not respond to the request.');
    } finally {
      setRespondingReqId(null);
    }
  };

  if (!profile) {
    return (
      <div className="max-w-7xl mx-auto p-8 space-y-4 text-center text-slate-500">
        Loading Blood Bank Dashboard...
        {requestsError && <p role="alert" className="text-sm text-red-700">{requestsError}</p>}
        {currentUser && <ProviderRequestsPanel providerUid={currentUser.uid} title="Assigned Blood Requests" />}
      </div>
    );
  }

  const bloodGroups: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  const pendingRequests = requests.filter((r) => isIncomingAssigned(r) && isActionRequired(r.status));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Banner */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0 text-rose-600">
            <Droplet className="w-8 h-8 fill-rose-600/20" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{profile.bankName}</h1>
              {profile.isVerified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5" /> Licensed Center
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-y-1 gap-x-4 mt-1.5 text-xs text-slate-500">
              <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {profile.address}, {profile.city}</span>
              <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {profile.contactNumber}</span>
              <span className="text-slate-400">Lic: {profile.licenseNumber}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right text-xs">
            <div className="text-slate-500">Stock last updated:</div>
            <div className="font-semibold text-slate-700">
              {new Date(profile.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
          <button
            onClick={loadData}
            className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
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

      {/* Grid: 8 Blood Group Inventory Management */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Droplet className="w-5 h-5 text-rose-600" /> All 8 Blood Groups Inventory
            </h2>
            <p className="text-xs text-slate-500">
              Units in refrigerated blood bank cold storage ready for cross-matching.
            </p>
          </div>
          <button
            onClick={handleSaveInventory}
            disabled={isUpdating}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
            {isUpdating ? 'Submitting to Coordinator...' : 'Submit Stock Update for Admin Approval'}
          </button>
        </div>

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
                Requested blood stock update ({pendingUpdate.summary}) is awaiting Coordinator review and acceptance in the Admin Dashboard before going live.
              </p>
            </div>
          );
        })()}

        {/* 8 Group Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
          {bloodGroups.map((group) => {
            const count = inventory[group] || 0;
            const isLow = count < 5;
            const isModerate = count >= 5 && count < 10;
            return (
              <div
                key={group}
                className={`p-4 rounded-xl border transition-all text-center space-y-3 ${
                  isLow
                    ? 'border-red-200 bg-red-50/50'
                    : isModerate
                    ? 'border-amber-200 bg-amber-50/40'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-black text-rose-600 font-mono">{group}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      isLow
                        ? 'bg-red-200 text-red-800'
                        : isModerate
                        ? 'bg-amber-200 text-amber-800'
                        : 'bg-emerald-200 text-emerald-800'
                    }`}
                  >
                    {isLow ? 'Critical Low' : isModerate ? 'Moderate' : 'Sufficient'}
                  </span>
                </div>

                <div className="text-3xl font-extrabold text-slate-900 font-sans">
                  {count} <span className="text-xs font-normal text-slate-500">units</span>
                </div>

                {/* Counter controls */}
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    onClick={() => handleUnitChange(group, -1)}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center justify-center font-bold text-sm shadow-2xs"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleUnitChange(group, 1)}
                    className="w-8 h-8 rounded-lg bg-rose-600 text-white hover:bg-rose-700 flex items-center justify-center font-bold text-sm shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Incoming Blood Requests Queue */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            Incoming Emergency Blood Requests
            {pendingRequests.length > 0 && (
              <span className="bg-rose-500 text-white text-xs font-bold px-2 py-0.5 rounded-full animate-pulse">
                {pendingRequests.length} Pending
              </span>
            )}
          </h2>
        </div>

        {requestsError ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{requestsError}</div>
        ) : requestsLoading ? (
          <div className="py-8 text-center text-slate-500 text-xs">Loading assigned blood requests...</div>
        ) : requests.filter(isIncomingAssigned).length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs">
            No assigned emergency blood requests received yet.
          </div>
        ) : (
          <div className="space-y-3">
            {requests.filter(isIncomingAssigned).map((req) => (
              <div
                key={req.requestId}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 flex flex-col gap-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{req.patientName || 'Emergency Patient'}</span>
                      <span className="text-xs font-mono bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">
                        {req.caseId}
                      </span>
                      <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                        Priority: {req.details.urgency || 'Not specified'}
                      </span>
                      <span className="text-xs font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded">
                        Group {req.details.bloodGroup} — {req.details.units || 1} Units
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {req.details.notes ? `Note: "${req.details.notes}"` : 'Emergency transfusion requested.'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Assigned: {new Date(req.assignedAt || req.createdAt).toLocaleString()}
                    </p>
                    {req.respondedAt && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Response {new Date(req.respondedAt).toLocaleString()} by {req.respondedByUid || 'provider'}
                        {req.responseDetails && isAccepted(req.status) ? ` - ${req.responseDetails}` : ''}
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
                          onClick={() => handleAccept(req.requestId)}
                          className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {respondingReqId === req.requestId ? 'Reserving...' : 'Accept Request'}
                        </button>
                      </>
                    ) : isAccepted(req.status) ? (
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Accepted & Reserved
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
                    <label htmlFor={`blood-rejection-${req.requestId}`} className="block text-xs font-semibold text-red-900">
                      Rejection reason (required):
                    </label>
                    <textarea
                      id={`blood-rejection-${req.requestId}`}
                      required
                      minLength={3}
                      rows={2}
                      value={rejectionReason}
                      onChange={(event) => setRejectionReason(event.target.value)}
                      placeholder="e.g. Critical stock depletion for requested blood group, redirect to regional bank"
                      className="w-full rounded-lg border border-red-300 bg-white p-2 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-red-500"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={respondingReqId !== null}
                        onClick={() => setRejectingReqId(null)}
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={respondingReqId !== null || rejectionReason.trim().length < 3}
                        onClick={() => handleReject(req.requestId)}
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
  );
};
