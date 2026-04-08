// =============================================================
//  Core Logic Engine  — Mobile App Side
//  Processes events from Firebase and writes back updated state
//  NO backend server required.
// =============================================================

import { updateFields, writeField } from './firebase';

// ─────────────────────────────────────────────────────────────
//  TIME HELPERS
// ─────────────────────────────────────────────────────────────

/** Returns "HH:MM" string for the current local time */
export const getCurrentTimeString = () => {
  const now   = new Date();
  const hh    = String(now.getHours()).padStart(2, '0');
  const mm    = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

/** Returns greeting screen name based on current hour */
export const getGreetingScreen = () => {
  const hour = new Date().getHours();
  if (hour >= 5  && hour < 12) return 'GOOD_MORNING';
  if (hour >= 12 && hour < 18) return 'GOOD_AFTERNOON';
  return 'GOOD_NIGHT';
};

/** Decrement "MM:SS" string by 1 second; returns null when at 00:00 */
export const decrementTimer = (timeStr) => {
  if (!timeStr || !timeStr.includes(':')) return null;
  const [m, s] = timeStr.split(':').map(Number);
  let totalSecs = m * 60 + s - 1;
  if (totalSecs < 0) return null; // timer ended
  const mm = String(Math.floor(totalSecs / 60)).padStart(2, '0');
  const ss = String(totalSecs % 60).padStart(2, '0');
  return `${mm}:${ss}`;
};

// ─────────────────────────────────────────────────────────────
//  EVENT HANDLERS
// ─────────────────────────────────────────────────────────────

/**
 * handleMotionEvent
 * Motion detected → show time-appropriate greeting screen
 */
export const handleMotionEvent = async () => {
  const screen = getGreetingScreen();
  const updates = {
    'state/screen':           screen,
    'state/time_small':       getCurrentTimeString(),
    'events/motion':          false,   // reset after processing
  };
  await updateFields(updates);
  console.log(`[MOTION] Handled → screen set to ${screen}`);
};

/**
 * handleNFCEvent
 * NFC tap → activate Focus mode
 */
export const handleNFCEvent = async () => {
  const now = Date.now();
  const updates = {
    'state/screen':             'FOCUS',
    'state/focus/active':       true,
    'state/focus/start_time':   now,
    'state/time_small':         getCurrentTimeString(),
    'events/nfc':               false,  // reset after processing
  };
  await updateFields(updates);
  console.log('[NFC] Handled → Focus mode activated');
};

// ─────────────────────────────────────────────────────────────
//  TIMER LOGIC
// ─────────────────────────────────────────────────────────────

/** Store the countdown interval ID so it can be cleared */
let timerIntervalId = null;

/**
 * startTimer
 * @param {string} initialValue  "MM:SS" e.g. "25:00"
 * @param {Function} onTick      called every second with new "MM:SS"
 * @param {Function} onEnd       called when timer reaches 00:00
 */
export const startTimer = async (initialValue = '25:00', onTick, onEnd) => {
  // Stop any existing timer first
  stopTimer();

  // Write initial state to Firebase
  await updateFields({
    'state/timer/value':   initialValue,
    'state/timer/running': true,
    'state/screen':        'TIMER',
  });
  console.log(`[TIMER] Started — ${initialValue}`);

  let current = initialValue;

  timerIntervalId = setInterval(async () => {
    const next = decrementTimer(current);

    if (next === null) {
      // Timer ended
      clearInterval(timerIntervalId);
      timerIntervalId = null;

      await updateFields({
        'state/timer/value':       '00:00',
        'state/timer/running':     false,
        'state/screen':            'REMINDER',
        'state/reminder/active':   true,
        'state/reminder/message':  'Time up! Take a break.',
      });

      if (onEnd) onEnd();
      console.log('[TIMER] Ended — Reminder triggered');
    } else {
      current = next;

      // Write tick to Firebase
      await writeField('state/timer/value', next);
      if (onTick) onTick(next);
    }
  }, 1000);
};

/** Stop the in-app countdown and mark Firebase as not running */
export const stopTimer = async () => {
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
  await updateFields({
    'state/timer/running': false,
  });
  console.log('[TIMER] Stopped');
};

export const isTimerRunning = () => timerIntervalId !== null;

// ─────────────────────────────────────────────────────────────
//  REMINDER LOGIC
// ─────────────────────────────────────────────────────────────

/**
 * triggerReminder
 * @param {string} message  e.g. "Drink water"
 */
export const triggerReminder = async (message = 'Time to move!') => {
  await updateFields({
    'state/screen':           'REMINDER',
    'state/reminder/active':  true,
    'state/reminder/message': message,
  });
  console.log(`[REMINDER] Triggered — "${message}"`);
};

/**
 * dismissReminder
 * Clears reminder and returns to HOME
 */
export const dismissReminder = async () => {
  await updateFields({
    'state/screen':           'HOME',
    'state/reminder/active':  false,
    'state/reminder/message': '',
  });
  console.log('[REMINDER] Dismissed → HOME');
};

// ─────────────────────────────────────────────────────────────
//  TIME DISPLAY SYNC
// ─────────────────────────────────────────────────────────────

let timeIntervalId = null;

/** Start syncing HH:MM to Firebase every 60 seconds */
export const startTimeSync = () => {
  stopTimeSync();

  // Write immediately
  writeField('state/time_small', getCurrentTimeString());

  timeIntervalId = setInterval(() => {
    const t = getCurrentTimeString();
    writeField('state/time_small', t);
    console.log(`[TIME SYNC] ${t}`);
  }, 60_000);
};

export const stopTimeSync = () => {
  if (timeIntervalId) {
    clearInterval(timeIntervalId);
    timeIntervalId = null;
  }
};
