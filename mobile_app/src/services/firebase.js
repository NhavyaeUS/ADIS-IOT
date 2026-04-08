// =============================================================
//  Firebase Service
//  All Firebase Realtime Database operations for the mobile app
// =============================================================

import { initializeApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  set,
  get,
  onValue,
  update,
} from 'firebase/database';

// ─── YOUR FIREBASE CONFIG ─────────────────────────────────────
// Replace these values with your Firebase project credentials.
// Go to: Firebase Console → Project Settings → General → Your apps → SDK setup
const firebaseConfig = {
  apiKey:            "YOUR_API_KEY",
  authDomain:        "YOUR_PROJECT_ID.firebaseapp.com",
  databaseURL:       "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com",
  projectId:         "YOUR_PROJECT_ID",
  storageBucket:     "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId:             "YOUR_APP_ID",
};

// ─── INIT ─────────────────────────────────────────────────────
const app = initializeApp(firebaseConfig);
const db  = getDatabase(app);

// ─── STATE WRITERS ────────────────────────────────────────────

/** Write the entire /state node at once */
export const writeState = (stateObj) =>
  update(ref(db, 'state'), stateObj);

/** Write a single field anywhere in the DB */
export const writeField = (path, value) =>
  set(ref(db, path), value);

/** Update multiple fields in one atomic call */
export const updateFields = (updates) =>
  update(ref(db), updates);

// ─── STATE READERS ────────────────────────────────────────────

/** One-shot read of /state */
export const readState = async () => {
  const snap = await get(ref(db, 'state'));
  return snap.exists() ? snap.val() : null;
};

/** One-shot read of /events */
export const readEvents = async () => {
  const snap = await get(ref(db, 'events'));
  return snap.exists() ? snap.val() : null;
};

// ─── REAL-TIME LISTENERS ──────────────────────────────────────

/**
 * Subscribe to /events changes.
 * Returns the unsubscribe function — call it on cleanup.
 */
export const onEventsChange = (callback) => {
  const eventsRef = ref(db, 'events');
  const unsub = onValue(eventsRef, (snap) => {
    callback(snap.exists() ? snap.val() : {});
  });
  return unsub;
};

/**
 * Subscribe to /state changes.
 * Returns the unsubscribe function.
 */
export const onStateChange = (callback) => {
  const stateRef = ref(db, 'state');
  const unsub = onValue(stateRef, (snap) => {
    callback(snap.exists() ? snap.val() : {});
  });
  return unsub;
};

// ─── CONVENIENCE HELPERS ──────────────────────────────────────

/** Reset both events to false */
export const resetEvent = (eventName) =>
  writeField(`events/${eventName}`, false);

export { db };
