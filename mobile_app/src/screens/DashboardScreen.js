// =============================================================
//  Dashboard Screen  —  Main control panel of the mobile app
//  Shows live Firebase state + controls for timer & reminders
// =============================================================

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Animated, Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  onEventsChange,
  onStateChange,
  updateFields,
} from '../services/firebase';
import {
  handleMotionEvent,
  handleNFCEvent,
  startTimer,
  stopTimer,
  isTimerRunning,
  triggerReminder,
  dismissReminder,
  startTimeSync,
  stopTimeSync,
  getCurrentTimeString,
} from '../services/logic';

// ─── COLOUR TOKENS ────────────────────────────────────────────
const C = {
  bg:       '#0d0d1a',
  surface:  '#161627',
  card:     '#1e1e35',
  border:   '#2a2a46',
  accent:   '#7c6ef8',
  accentSoft:'#4f46c8',
  cyan:     '#34d8ea',
  yellow:   '#f5c842',
  green:    '#3fdd8e',
  red:      '#f06292',
  text:     '#e8e8f0',
  muted:    '#7070a0',
};

// ─── SCREEN BADGE COLOURS ─────────────────────────────────────
const SCREEN_COLOR = {
  HOME:           C.accent,
  GOOD_MORNING:   C.yellow,
  GOOD_AFTERNOON: C.cyan,
  GOOD_NIGHT:     '#9575cd',
  FOCUS:          C.cyan,
  TIMER:          C.green,
  REMINDER:       C.red,
};

// ─── PRESET REMINDERS ────────────────────────────────────────
const REMINDERS = [
  'Drink water 💧',
  'Stand up & stretch 🧘',
  'Check your posture 🪑',
  'Eye rest — look away 👁️',
  'Deep breaths 🌬️',
];

export default function DashboardScreen() {
  const [state,   setState]   = useState({});
  const [events,  setEvents]  = useState({});
  const [timerVal, setTimerVal] = useState('25:00');
  const [busy, setBusy]       = useState(false);

  // Pulse animation for active indicator dot
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.4, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1.0, duration: 800, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  // ── Firebase subscriptions ──
  useEffect(() => {
    const unsubState  = onStateChange(snap  => setState(snap));
    const unsubEvents = onEventsChange(snap => {
      setEvents(snap);
      handleIncomingEvents(snap);
    });

    startTimeSync();

    return () => {
      unsubState();
      unsubEvents();
      stopTimeSync();
    };
  }, []);

  // ── Process events from Firebase ──
  const handleIncomingEvents = useCallback(async (evts) => {
    if (evts?.motion === true) {
      console.log('[APP] Processing motion event');
      await handleMotionEvent();
    }
    if (evts?.nfc === true) {
      console.log('[APP] Processing NFC event');
      await handleNFCEvent();
    }
  }, []);

  // ── Timer actions ──
  const onStartTimer = async () => {
    setBusy(true);
    await startTimer(
      timerVal,
      (tick) => {}, // onTick — Firebase already updates; local tick just for log
      ()    => Alert.alert('⏰ Timer Done', 'Time is up! Take a break.'),
    );
    setBusy(false);
  };

  const onStopTimer = async () => {
    setBusy(true);
    await stopTimer();
    setBusy(false);
  };

  // ── Manual simulation buttons (for testing without real ESP32) ──
  const simMotion = async () => {
    await updateFields({ 'events/motion': true });
  };

  const simNFC = async () => {
    await updateFields({ 'events/nfc': true });
  };

  // ── Reminder actions ──
  const sendReminder = async (msg) => {
    await triggerReminder(msg);
  };

  const clearReminder = async () => {
    await dismissReminder();
  };

  const screenLabel = state.screen || '—';
  const screenColor = SCREEN_COLOR[screenLabel] || C.muted;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <StatusBar style="light" />

      {/* ── Header ── */}
      <View style={styles.header}>
        <Text style={styles.logo}>DT Desk</Text>
        <View style={styles.timeRow}>
          <Animated.View style={[styles.dot, { backgroundColor: C.green, transform: [{ scale: pulse }] }]} />
          <Text style={styles.timeText}>{state.time_small || getCurrentTimeString()}</Text>
        </View>
      </View>

      {/* ── Live State Card ── */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>ESP32 Screen State</Text>
        <View style={[styles.badge, { backgroundColor: screenColor + '30', borderColor: screenColor }]}>
          <Text style={[styles.badgeText, { color: screenColor }]}>{screenLabel}</Text>
        </View>

        <Row label="Timer"      value={state.timer?.value   || '—'} />
        <Row label="Reminder"   value={state.reminder?.active ? state.reminder.message || 'Active' : 'None'} />
        <Row label="Focus"      value={state.focus?.active ? 'Active' : 'Off'} />
        <Row label="Motion evt" value={events.motion ? '🟠 Pending' : '✅ Clear'} />
        <Row label="NFC evt"    value={events.nfc    ? '🟠 Pending' : '✅ Clear'} />
      </View>

      {/* ── Timer Controls ── */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>⏱ Timer</Text>

        <View style={styles.timerPresets}>
          {['05:00', '10:00', '15:00', '25:00', '45:00'].map((t) => (
            <TouchableOpacity
              key={t}
              style={[styles.preset, timerVal === t && styles.presetActive]}
              onPress={() => setTimerVal(t)}
            >
              <Text style={[styles.presetText, timerVal === t && { color: C.accent }]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.row}>
          <ActionButton label="▶ Start" color={C.green}  onPress={onStartTimer} disabled={busy || isTimerRunning()} />
          <ActionButton label="■ Stop"  color={C.red}    onPress={onStopTimer}  disabled={busy || !isTimerRunning()} />
        </View>
      </View>

      {/* ── Reminders ── */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🔔 Reminders</Text>
        {REMINDERS.map((msg) => (
          <TouchableOpacity key={msg} style={styles.reminderRow} onPress={() => sendReminder(msg)}>
            <Text style={styles.reminderText}>{msg}</Text>
            <Text style={styles.sendLabel}>Send →</Text>
          </TouchableOpacity>
        ))}
        {state.reminder?.active && (
          <ActionButton label="✖ Dismiss Active Reminder" color={C.red} onPress={clearReminder} />
        )}
      </View>

      {/* ── Simulator (for testing without ESP32) ── */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🧪 Simulate Events</Text>
        <Text style={styles.hint}>Simulate ESP32 sensor triggers for testing</Text>
        <View style={styles.row}>
          <ActionButton label="🚶 Motion"  color={C.yellow} onPress={simMotion} />
          <ActionButton label="📲 NFC Tap" color={C.cyan}   onPress={simNFC}   />
        </View>
      </View>

      {/* ── Set HOME ── */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🏠 Navigation</Text>
        <ActionButton
          label="Go to HOME"
          color={C.accent}
          onPress={() => updateFields({ 'state/screen': 'HOME' })}
        />
      </View>

      <Text style={styles.footer}>Firebase ↔ ESP32 Real-time Bridge · No server</Text>
    </ScrollView>
  );
}

// ─── SUB-COMPONENTS ──────────────────────────────────────────

function Row({ label, value }) {
  return (
    <View style={styles.dataRow}>
      <Text style={styles.dataLabel}>{label}</Text>
      <Text style={styles.dataValue}>{value}</Text>
    </View>
  );
}

function ActionButton({ label, color, onPress, disabled }) {
  return (
    <TouchableOpacity
      style={[styles.actionBtn, { borderColor: color, opacity: disabled ? 0.4 : 1 }]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={[styles.actionBtnText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── STYLES ──────────────────────────────────────────────────
const styles = StyleSheet.create({
  scroll:        { flex: 1, backgroundColor: C.bg },
  container:     { padding: 20, paddingBottom: 40 },
  header:        { marginBottom: 24, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logo:          { fontSize: 28, fontWeight: '800', color: C.text, letterSpacing: 1 },
  timeRow:       { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot:           { width: 8, height: 8, borderRadius: 4 },
  timeText:      { color: C.muted, fontSize: 14 },

  card:          { backgroundColor: C.card, borderRadius: 16, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: C.border },
  cardTitle:     { color: C.text, fontSize: 16, fontWeight: '700', marginBottom: 14 },

  badge:         { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4, marginBottom: 14 },
  badgeText:     { fontSize: 15, fontWeight: '700', letterSpacing: 0.5 },

  dataRow:       { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border },
  dataLabel:     { color: C.muted, fontSize: 13 },
  dataValue:     { color: C.text, fontSize: 13, fontWeight: '600' },

  timerPresets:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  preset:        { backgroundColor: C.surface, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: C.border },
  presetActive:  { borderColor: C.accent, backgroundColor: C.accent + '20' },
  presetText:    { color: C.muted, fontSize: 13, fontWeight: '600' },

  row:           { flexDirection: 'row', gap: 10 },
  actionBtn:     { flex: 1, borderWidth: 1.5, borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  actionBtnText: { fontSize: 14, fontWeight: '700' },

  reminderRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border },
  reminderText:  { color: C.text, fontSize: 14 },
  sendLabel:     { color: C.accent, fontSize: 13, fontWeight: '600' },

  hint:          { color: C.muted, fontSize: 12, marginBottom: 10 },
  footer:        { color: C.muted, fontSize: 11, textAlign: 'center', marginTop: 8 },
});
