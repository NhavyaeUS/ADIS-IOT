# DT Desk Mobile App

React Native (Expo) mobile app that acts as the **logic engine** for the DT Desk IoT system.

---

## Architecture

```
ESP32 → writes events → Firebase Realtime DB
                              ↓
                     Mobile App listens
                     processes logic
                     writes updated state
                              ↓
                  ESP32 reads state → renders UI
```

**No backend server. No ML. Firebase is the only bridge.**

---

## Project Structure

```
mobile_app/
├── App.js                          # Root navigation
├── src/
│   ├── services/
│   │   ├── firebase.js             # Firebase DB service (readers, writers, listeners)
│   │   └── logic.js                # 🧠 Core logic engine (events, timer, reminders)
│   └── screens/
│       ├── DashboardScreen.js      # Live state view + controls
│       └── SettingsScreen.js       # Firebase config guide + DB viewer
└── package.json
```

---

## Setup Steps

### 1. Firebase Config

Open `src/services/firebase.js` and replace all `YOUR_*` placeholders:

```js
const firebaseConfig = {
  apiKey:            "YOUR_API_KEY",
  authDomain:        "YOUR_PROJECT_ID.firebaseapp.com",
  databaseURL:       "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com",
  projectId:         "YOUR_PROJECT_ID",
  ...
};
```

### 2. Firebase DB Rules (Development)

In the Firebase Console → Realtime Database → Rules:

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

### 3. ESP32 Config

In `esp32_ui/esp32_ui.ino`:

```cpp
const char* FIREBASE_HOST = "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com";
const char* FIREBASE_AUTH = "YOUR_SECRET"; // or "" if rules are public
const char* ssid          = "YOUR_WIFI_SSID";
const char* password      = "YOUR_WIFI_PASSWORD";
```

---

## Running the App

```bash
cd mobile_app
npm install        # already done
npx expo start     # scan QR with Expo Go app
```

---

## What the App Does

| Event            | App Action                                      |
|------------------|-------------------------------------------------|
| `events/motion`  | Determines time of day → sets greeting screen   |
| `events/nfc`     | Activates Focus mode → sets `FOCUS` screen      |
| Timer started    | Countdown loop → writes `timer/value` each sec  |
| Timer ends       | Auto-triggers reminder screen on ESP32          |
| Reminder sent    | Sets `REMINDER` screen (overrides everything)   |
| Reminder dismiss | Returns to `HOME`                               |
| Every 60 sec     | Syncs current time to `state/time_small`        |

---

## DB Structure (Firebase)

```json
{
  "state": {
    "screen": "HOME",
    "time_small": "10:30",
    "focus":   { "active": false, "start_time": 0 },
    "timer":   { "value": "25:00", "running": false },
    "reminder":{ "active": false, "message": "" }
  },
  "events": {
    "motion": false,
    "nfc": false
  }
}
```
