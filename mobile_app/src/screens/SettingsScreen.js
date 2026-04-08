// =============================================================
//  Settings Screen — Configure Firebase credentials
//  and view the full current database state in JSON
// =============================================================

import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { readState, readEvents, writeField } from '../services/firebase';

const C = {
  bg:      '#0d0d1a',
  card:    '#1e1e35',
  border:  '#2a2a46',
  accent:  '#7c6ef8',
  cyan:    '#34d8ea',
  text:    '#e8e8f0',
  muted:   '#7070a0',
  red:     '#f06292',
  surface: '#161627',
};

export default function SettingsScreen() {
  const [stateSnapshot, setSnapState] = useState(null);
  const [eventSnapshot, setSnapEvents] = useState(null);

  const fetchAll = async () => {
    const s = await readState();
    const e = await readEvents();
    setSnapState(s);
    setSnapEvents(e);
  };

  const resetDB = async () => {
    await writeField('state', {
      screen:     'HOME',
      time_small: '',
      focus:      { active: false, start_time: 0 },
      timer:      { value: '25:00', running: false },
      reminder:   { active: false, message: '' },
    });
    await writeField('events', { motion: false, nfc: false });
    await fetchAll();
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <StatusBar style="light" />
      <Text style={styles.title}>⚙️ Settings</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Firebase Setup</Text>
        <Text style={styles.body}>
          1. Open <Text style={styles.mono}>src/services/firebase.js</Text>{'\n'}
          2. Replace all <Text style={styles.mono}>YOUR_*</Text> placeholders with your project credentials{'\n'}
          3. Go to Firebase Console → Realtime Database → Rules and set:
        </Text>
        <View style={styles.codeBlock}>
          <Text style={styles.code}>{`{\n  "rules": {\n    ".read": true,\n    ".write": true\n  }\n}`}</Text>
        </View>
        <TouchableOpacity
          style={styles.link}
          onPress={() => Linking.openURL('https://console.firebase.google.com')}
        >
          <Text style={styles.linkText}>Open Firebase Console →</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Database Snapshot</Text>
        <TouchableOpacity style={styles.btn} onPress={fetchAll}>
          <Text style={styles.btnText}>📥  Fetch Current State</Text>
        </TouchableOpacity>
        {stateSnapshot && (
          <>
            <Text style={styles.subHeading}>State:</Text>
            <View style={styles.codeBlock}>
              <Text style={styles.code}>{JSON.stringify(stateSnapshot, null, 2)}</Text>
            </View>
            <Text style={styles.subHeading}>Events:</Text>
            <View style={styles.codeBlock}>
              <Text style={styles.code}>{JSON.stringify(eventSnapshot, null, 2)}</Text>
            </View>
          </>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Reset Database</Text>
        <Text style={styles.body}>Resets all state and events back to default values.</Text>
        <TouchableOpacity style={[styles.btn, { borderColor: C.red }]} onPress={resetDB}>
          <Text style={[styles.btnText, { color: C.red }]}>🔄  Reset to Defaults</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>ESP32 Credentials</Text>
        <Text style={styles.body}>
          Open <Text style={styles.mono}>esp32_ui/esp32_ui.ino</Text> and fill in:{'\n\n'}
          • <Text style={styles.mono}>FIREBASE_HOST</Text> — your database URL{'\n'}
          • <Text style={styles.mono}>FIREBASE_AUTH</Text> — your secret key{'\n'}
          • <Text style={styles.mono}>ssid / password</Text> — WiFi credentials
        </Text>
      </View>

      <Text style={styles.footer}>DT Desk · Firebase Architecture · No Server</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll:       { flex: 1, backgroundColor: C.bg },
  container:    { padding: 20, paddingBottom: 40 },
  title:        { fontSize: 26, fontWeight: '800', color: C.text, marginBottom: 20 },
  card:         { backgroundColor: C.card, borderRadius: 16, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: C.border },
  sectionTitle: { color: C.text, fontSize: 15, fontWeight: '700', marginBottom: 12 },
  subHeading:   { color: C.muted, fontSize: 12, marginTop: 12, marginBottom: 4 },
  body:         { color: C.muted, fontSize: 13, lineHeight: 22 },
  mono:         { fontFamily: 'Courier', color: C.cyan },
  codeBlock:    { backgroundColor: C.surface, borderRadius: 8, padding: 12, marginTop: 10 },
  code:         { fontFamily: 'Courier', color: C.text, fontSize: 11, lineHeight: 18 },
  btn:          { borderWidth: 1.5, borderColor: C.accent, borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 12 },
  btnText:      { color: C.accent, fontSize: 14, fontWeight: '700' },
  link:         { marginTop: 12 },
  linkText:     { color: C.cyan, fontSize: 13, fontWeight: '600' },
  footer:       { color: C.muted, fontSize: 11, textAlign: 'center', marginTop: 8 },
});
