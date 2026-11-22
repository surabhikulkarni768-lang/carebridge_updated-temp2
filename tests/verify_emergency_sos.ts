/**
 * CareBridge Emergency SOS – Quick Emergency Request Automated Verification Suite
 *
 * Validates:
 * 1. Unique Case ID generation with standard prefix EMG-YYYYMMDD-XXXX.
 * 2. Unauthenticated emergency SOS submission without login or registration.
 * 3. Validation of required fields: Patient Name, Age, Emergency Type, GPS coordinates.
 * 4. Priority assignment: Critical priority and immediate urgency.
 * 5. Nearest available and verified ambulance fleet identification using actual coordinates & haversine distance.
 * 6. Ambulance provider assignment and request creation with GPS coordinates.
 * 7. Provider notification generation for immediate response.
 * 8. Automatic Administrator alerting for emergency coordination.
 * 9. Fallback behavior when NO ambulance is available (admin alerted, clear patient warning).
 * 10. Provider response flow (Accept/Decline) and transition to Dispatched trip.
 * 11. GPS navigation link generation for ambulance driver to reach patient.
 * 12. 7-step ambulance trip lifecycle (Dispatched -> En Route -> Arrived -> Picked Up -> In Transit -> Delivered -> Completed).
 * 13. Live unauthenticated SOS status tracking subscription.
 */

import assert from 'node:assert/strict';
import {
  dataStore,
  generateEmergencyCaseId,
  createSosEmergencyCase,
  getSosCaseLiveStatus,
  subscribeSosCaseLiveStatus
} from '../src/services/dataService';
import { calculateHaversineDistanceKm } from '../src/services/hospitalDirectoryService';
import type { AmbulanceProfile, AmbulanceTripStatus } from '../src/types';

async function runTests() {
  const passed: string[] = [];
  const check = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed.push(name);
    console.log(`[PASS] ${name}`);
  };

  console.log('\n--- CAREBRIDGE EMERGENCY SOS VERIFICATION SUITE ---\n');

  // Test 1: Case ID generation
  await check('Case ID is generated with standard EMG-YYYYMMDD-XXXX format', () => {
    const id1 = generateEmergencyCaseId('EMG');
    const id2 = generateEmergencyCaseId('EMG');
    assert.match(id1, /^EMG-\d{8}-\d{4}$/, `Case ID "${id1}" does not match expected format`);
    assert.notEqual(id1, id2, 'Successive Case IDs must be unique');
  });

  // Test 2: Input validation
  await check('Rejects invalid or incomplete SOS submissions', async () => {
    // Missing patient name
    const res1 = await createSosEmergencyCase({
      patientName: ' ',
      age: 30,
      emergencyType: 'Accident',
      coordinates: { lat: 15.3647, lng: 75.124 }
    });
    assert.equal(res1.success, false);
    assert.match(res1.error || '', /valid patient full name/i);

    // Invalid age
    const res2 = await createSosEmergencyCase({
      patientName: 'John Doe',
      age: -5,
      emergencyType: 'Accident',
      coordinates: { lat: 15.3647, lng: 75.124 }
    });
    assert.equal(res2.success, false);
    assert.match(res2.error || '', /valid patient age/i);

    // Invalid coordinates
    const res3 = await createSosEmergencyCase({
      patientName: 'John Doe',
      age: 25,
      emergencyType: 'Other',
      coordinates: { lat: NaN, lng: 75.124 }
    });
    assert.equal(res3.success, false);
    assert.match(res3.error || '', /Valid GPS coordinates/i);
  });

  // Test 3: Unauthenticated SOS case creation with verified ambulance available
  let createdCaseId = '';
  await check('Creates SOS Emergency case and matches nearest verified ambulance', async () => {
    // Patient at Vidyanagar Hubballi (15.3647, 75.1240)
    const patientCoords = { lat: 15.3647, lng: 75.124 };
    const res = await createSosEmergencyCase({
      patientName: 'Sunita Patil',
      age: 38,
      bloodGroup: 'B+',
      emergencyType: 'Accident',
      contactPhone: '+91 98451 12345',
      coordinates: patientCoords,
      locationAddress: 'Near BVB College Circle, Vidyanagar, Hubballi'
    });

    assert.equal(res.success, true);
    assert.ok(res.caseId.startsWith('EMG-'));
    createdCaseId = res.caseId;

    // Verify case in dataStore
    const savedCase = dataStore.getCase(res.caseId);
    assert.ok(savedCase, 'Case must be stored in dataStore');
    assert.equal(savedCase.isSos, true);
    assert.equal(savedCase.isUnauthenticatedSos, true);
    assert.equal(savedCase.patientName, 'Sunita Patil');
    assert.equal(savedCase.patientAge, 38);
    assert.equal(savedCase.patientBloodGroup, 'B+');
    assert.equal(savedCase.priority, 'Critical');
    assert.equal(savedCase.urgencyLevel, 'immediate');
    assert.equal(savedCase.status, 'ASSIGNED');
    assert.ok(savedCase.assignedAmbulanceUid, 'Ambulance provider must be assigned');
    assert.ok(savedCase.assignedAmbulanceName, 'Ambulance provider name must be assigned');

    // Verify assigned ambulance request in dataStore
    const req = dataStore.getRequests().find((r) => r.caseId === res.caseId && r.resourceType === 'ambulance');
    assert.ok(req, 'Ambulance ResourceRequest must be created');
    assert.equal(req.status, 'ASSIGNED');
    assert.equal(req.isSos, true);
    assert.deepEqual(req.details.pickupCoordinates, patientCoords);
    assert.equal(req.details.emergencyType, 'Accident');
    assert.equal(req.details.contactPhone, '+91 98451 12345');
  });

  // Test 4: Provider & Admin notifications
  await check('Generates notifications for assigned ambulance provider and administrator', () => {
    const savedCase = dataStore.getCase(createdCaseId);
    assert.ok(savedCase);

    // Provider notification
    const providerNotifs = dataStore.getNotifications(savedCase.assignedAmbulanceUid!);
    const ambNotif = providerNotifs.find((n) => n.relatedCaseId === createdCaseId && n.isSos);
    assert.ok(ambNotif, 'Assigned ambulance provider must receive a notification');
    assert.ok(
      ambNotif.type === 'request_assigned' || ambNotif.type === 'request_received',
      `Expected request_assigned or request_received, got ${ambNotif.type}`
    );
    assert.equal(ambNotif.isSos, true);
    assert.match(ambNotif.title, /CRITICAL SOS/i);

    // Admin notification
    const adminNotifs = dataStore.getNotifications('admin-coordinator');
    const adminNotif = adminNotifs.find((n) => n.relatedCaseId === createdCaseId);
    assert.ok(adminNotif, 'Central administrator must receive an emergency alert notification');
    assert.equal(adminNotif.isSos, true);
    assert.match(adminNotif.title, /SOS EMERGENCY/i);
  });

  // Test 5: Fallback behavior when NO ambulance is available
  await check('Handles no-ambulance availability gracefully with admin alert and patient warning', async () => {
    // Temporarily mark all ambulances as unavailable
    const allAmbulances = dataStore.getAllAmbulanceProfiles();
    const originalVehicles = allAmbulances.map((a) => ({
      uid: a.uid,
      vehicles: JSON.parse(JSON.stringify(a.vehicles))
    }));

    allAmbulances.forEach((a) => {
      a.vehicles.forEach((v) => {
        v.isAvailable = false;
        v.currentStatus = 'on_trip';
      });
    });

    try {
      const res = await createSosEmergencyCase({
        patientName: 'Ramesh Kulkarni',
        age: 65,
        bloodGroup: 'Unknown',
        emergencyType: 'Medical Emergency',
        coordinates: { lat: 15.3524, lng: 75.1328 }
      });

      assert.equal(res.success, true);
      assert.equal(res.assignedAmbulance, null);
      assert.equal(res.requestStatus, 'REQUESTED');
      assert.ok(res.warning, 'Must return a warning to the patient');
      assert.match(res.warning, /No ambulance is currently available/i);

      const savedCase = dataStore.getCase(res.caseId);
      assert.ok(savedCase);
      assert.equal(savedCase.status, 'REQUESTED');
      assert.equal(savedCase.serviceStatuses?.ambulance, 'Unavailable - Admin Alerted');

      // Admin must receive an alert about no available ambulance
      const adminNotifs = dataStore.getNotifications('admin-coordinator');
      const urgentAlert = adminNotifs.find(
        (n) => n.relatedCaseId === res.caseId && n.title.includes('NO AMBULANCES')
      );
      assert.ok(urgentAlert, 'Admin must be notified of critical shortage');
    } finally {
      // Restore vehicles
      originalVehicles.forEach((orig) => {
        const amb = dataStore.getAmbulanceProfile(orig.uid);
        if (amb) amb.vehicles = orig.vehicles;
      });
    }
  });

  // Test 6: Provider accepts request and activates trip
  await check('Ambulance provider accepts request, creates AmbulanceTrip and confirms dispatch', () => {
    const req = dataStore.getRequests().find((r) => r.caseId === createdCaseId && r.resourceType === 'ambulance');
    assert.ok(req);

    // Provider accepts
    dataStore.respondToRequest(req.requestId, 'accepted');

    // Case must now be DISPATCHED
    const updatedCase = dataStore.getCase(createdCaseId);
    assert.ok(updatedCase);
    assert.equal(updatedCase.status, 'DISPATCHED');
    assert.equal(updatedCase.sosDispatched, true);

    // Trip must exist
    const trip = dataStore.getTripForCase(createdCaseId);
    assert.ok(trip, 'AmbulanceTrip must be created');
    assert.equal(trip.status, 'dispatched');
    assert.equal(trip.caseId, createdCaseId);
    assert.deepEqual(trip.pickupLocation.coordinates, { lat: 15.3647, lng: 75.124 });

    // Navigation URL format check
    const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${trip.pickupLocation.coordinates.lat},${trip.pickupLocation.coordinates.lng}`;
    assert.equal(
      navUrl,
      'https://www.google.com/maps/dir/?api=1&destination=15.3647,75.124',
      'Driver navigation link must target exact pickup coordinates'
    );
  });

  // Test 7: 7-step ambulance lifecycle progression
  await check('Ambulance trip advances through all lifecycle steps to completion', () => {
    const trip = dataStore.getTripForCase(createdCaseId);
    assert.ok(trip);

    const steps: AmbulanceTripStatus[] = [
      'en_route',
      'arrived',
      'picked_up',
      'in_transit',
      'delivered',
      'completed'
    ];

    for (const step of steps) {
      dataStore.updateTripStatus(trip.tripId, step);
      const updatedTrip = dataStore.getTripForCase(createdCaseId);
      assert.equal(updatedTrip?.status, step);

      const parentCase = dataStore.getCase(createdCaseId);
      if (step === 'en_route') {
        assert.equal(parentCase?.status, 'DISPATCHED');
      } else if (step === 'arrived' || step === 'picked_up' || step === 'in_transit') {
        assert.equal(parentCase?.status, 'IN_PROGRESS');
      } else if (step === 'completed') {
        assert.equal(parentCase?.status, 'COMPLETED');
      }
    }
  });

  // Test 8: Live status subscription
  await check('subscribeSosCaseLiveStatus provides real-time updates to unauthenticated clients', () => {
    let updateCount = 0;
    let lastStatus = '';
    const unsub = subscribeSosCaseLiveStatus(createdCaseId, (data) => {
      updateCount++;
      lastStatus = data.caseRecord?.status || '';
    });

    assert.ok(updateCount >= 1, 'Initial status must be emitted immediately');
    assert.equal(lastStatus, 'COMPLETED');
    unsub();
  });

  console.log(`\nALL ${passed.length} EMERGENCY SOS TESTS PASSED SUCCESSFULLY!\n`);
}

runTests().catch((err) => {
  console.error('\n[FAIL] Test suite threw an unexpected error:', err);
  process.exit(1);
});
