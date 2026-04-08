// =============================================================
//  DT Desk Device — ESP32 Firebase Client
//  Architecture: ESP32 ↔ Firebase Realtime Database ↔ Mobile App
//  NO backend server. NO ML. NO posture detection.
// =============================================================

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <TFT_eSPI.h>

// ─── Custom Font (uncomment once font headers are added) ──────
// #include "Tiny5_16pt.h"
// #include "Tiny5_24pt.h"

// ─── TFT Display ─────────────────────────────────────────────
TFT_eSPI tft = TFT_eSPI();

// ─── WiFi Credentials ────────────────────────────────────────
const char* ssid     = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";

// ─── Firebase Configuration ───────────────────────────────────
// Replace with your Firebase project details.
// Database URL format: https://<project-id>-default-rtdb.firebaseio.com
const char* FIREBASE_HOST = "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com";
const char* FIREBASE_AUTH = "YOUR_DATABASE_SECRET_OR_ID_TOKEN"; // leave "" if rules are public

// ─── Pin Definitions ─────────────────────────────────────────
const int MOTION_SENSOR_PIN = 27;   // PIR / radar OUT pin → GPIO 27
// NFC module communicates over I2C/SPI; set your CS/IRQ pins accordingly.
// For PN532 over I2C, no extra pin is needed here beyond SDA/SCL.
// Stub flag used for testing without real NFC hardware:
bool nfcTapped = false;             // set true by your NFC ISR / polling code

// ─── Poll interval ───────────────────────────────────────────
const unsigned long POLL_INTERVAL_MS = 1000;
unsigned long lastPollTime = 0;

// ─── Cached state ────────────────────────────────────────────
String currentScreen   = "";
String currentTimeSmall = "";
String currentTimerVal = "";
bool   timerRunning    = false;
bool   reminderActive  = false;
String reminderMessage = "";
bool   focusActive     = false;

// ─── Motion debounce ─────────────────────────────────────────
bool  lastMotionState  = false;
unsigned long motionSentAt = 0;
const unsigned long MOTION_RESET_MS = 3000; // auto-reset event after 3 s

// =============================================================
//  HELPERS — Firebase REST
// =============================================================

// Build the full REST URL for a database path
String firebaseUrl(const char* path) {
  String url = String(FIREBASE_HOST) + path;
  if (strlen(FIREBASE_AUTH) > 0) {
    url += "?auth=" + String(FIREBASE_AUTH);
  }
  return url;
}

// GET a JSON value from Firebase; returns raw JSON string or ""
String firebaseGet(const char* path) {
  if (WiFi.status() != WL_CONNECTED) return "";
  HTTPClient http;
  http.begin(firebaseUrl(path));
  http.setTimeout(2000);
  int code = http.GET();
  String result = "";
  if (code == 200) {
    result = http.getString();
  }
  http.end();
  return result;
}

// PUT a JSON value to Firebase (overwrites the node)
bool firebasePut(const char* path, const String& jsonValue) {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  http.begin(firebaseUrl(path));
  http.addHeader("Content-Type", "application/json");
  int code = http.PUT(jsonValue);
  http.end();
  return (code == 200);
}

// =============================================================
//  SETUP
// =============================================================
void setup() {
  Serial.begin(115200);

  // Sensor pins
  pinMode(MOTION_SENSOR_PIN, INPUT);

  // Display
  tft.init();
  tft.setRotation(1); // landscape ~160×128
  tft.fillScreen(TFT_BLACK);

  drawMessage("WIFI", "Connecting...");

  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi connected");

  drawMessage("WIFI", "Connected!");
  delay(800);
  tft.fillScreen(TFT_BLACK);
}

// =============================================================
//  MAIN LOOP
// =============================================================
void loop() {
  // 1 — Handle physical inputs (write events to Firebase)
  handleMotionSensor();
  handleNFC();

  // 2 — Poll Firebase state every POLL_INTERVAL_MS
  if (millis() - lastPollTime >= POLL_INTERVAL_MS) {
    lastPollTime = millis();
    fetchAndRender();
  }
}

// =============================================================
//  INPUT HANDLERS
// =============================================================

void handleMotionSensor() {
  bool motion = digitalRead(MOTION_SENSOR_PIN);

  // Rising edge → write motion = true
  if (motion && !lastMotionState) {
    Serial.println("[MOTION] Detected — writing event");
    firebasePut("/events/motion", "true");
    motionSentAt = millis();
  }

  // Auto-reset the event after MOTION_RESET_MS so the app can process it
  if (motionSentAt > 0 && millis() - motionSentAt >= MOTION_RESET_MS) {
    firebasePut("/events/motion", "false");
    motionSentAt = 0;
    Serial.println("[MOTION] Event reset");
  }

  lastMotionState = motion;
}

void handleNFC() {
  // ── Replace this stub with your actual NFC library polling ──
  // Example for PN532:
  //   uint8_t uid[7]; uint8_t uidLen;
  //   if (nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &uidLen, 50)) {
  //       nfcTapped = true;
  //   }
  // ────────────────────────────────────────────────────────────

  if (nfcTapped) {
    nfcTapped = false;
    Serial.println("[NFC] Tag detected — writing event to Firebase");

    // ✅ Architecture rule: ESP32 ONLY writes the event flag.
    // The Mobile App listens to /events/nfc and handles all focus state logic.
    // DO NOT write /state directly from the ESP32.
    firebasePut("/events/nfc", "true");
  }
}

// =============================================================
//  FIREBASE STATE FETCH + PARSE
// =============================================================
void fetchAndRender() {
  String json = firebaseGet("/state");
  if (json.length() == 0) {
    handleDisconnect();
    return;
  }

  StaticJsonDocument<512> doc;
  DeserializationError err = deserializeJson(doc, json);
  if (err) {
    Serial.print("[JSON] Parse error: ");
    Serial.println(err.c_str());
    return;
  }

  // ── Extract fields from the new DB structure ──
  String newScreen      = doc["screen"]                 | "HOME";
  String newTimeSmall   = doc["time_small"]             | "";
  String newTimerVal    = doc["timer"]["value"]         | "25:00";
  bool   newTimerRun    = doc["timer"]["running"]       | false;
  bool   newReminder    = doc["reminder"]["active"]     | false;
  String newRemMsg      = doc["reminder"]["message"]    | "";
  bool   newFocusActive = doc["focus"]["active"]        | false;

  // ── Reminder has highest priority — override screen ──
  if (newReminder) newScreen = "REMINDER";

  bool screenChanged  = (newScreen != currentScreen);
  bool timerUpdated   = (newTimerVal != currentTimerVal);
  bool reminderChanged = (newReminder != reminderActive || newRemMsg != reminderMessage);

  // Update cached state
  currentScreen    = newScreen;
  currentTimeSmall = newTimeSmall;
  currentTimerVal  = newTimerVal;
  timerRunning     = newTimerRun;
  reminderActive   = newReminder;
  reminderMessage  = newRemMsg;
  focusActive      = newFocusActive;

  // ── Re-render ──
  if (screenChanged || reminderChanged) {
    tft.fillScreen(TFT_BLACK);
    renderUI();
  } else if (currentScreen == "TIMER" && timerUpdated) {
    updateTimerDisplay();
  } else if (currentScreen == "HOME" || currentScreen == "FOCUS") {
    updateClockDisplay();
  }
}

void handleDisconnect() {
  if (currentScreen != "DISCONNECTED") {
    currentScreen = "DISCONNECTED";
    tft.fillScreen(TFT_BLACK);
    drawMessage("NO SIGNAL", "Reconnecting...");
  }
}

// =============================================================
//  RENDER  — top-level dispatcher
// =============================================================
void renderUI() {
  if (currentScreen == "HOME") {
    drawHome();
  } else if (currentScreen == "GOOD_MORNING") {
    drawGreeting("Good Morning !", 1);
  } else if (currentScreen == "GOOD_AFTERNOON") {
    drawGreeting("Good Afternoon !", 2);
  } else if (currentScreen == "GOOD_NIGHT") {
    drawGreeting("Good Night !", 3);
  } else if (currentScreen == "FOCUS") {
    drawFocus();
  } else if (currentScreen == "TIMER") {
    drawTimer(currentTimerVal);
  } else if (currentScreen == "REMINDER") {
    drawReminder(reminderMessage);
  } else {
    drawMessage("HOME", "Ready");
  }
}

// =============================================================
//  SCREEN DRAW FUNCTIONS
// =============================================================

// ── HOME — shows current time ─────────────────────────────────
void drawHome() {
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextDatum(MC_DATUM);
  // tft.setFreeFont(&Tiny5_24pt);
  tft.drawString(currentTimeSmall, tft.width() / 2, tft.height() / 2 - 10);
  // tft.setFreeFont(&Tiny5_16pt);
  tft.drawString("HOME", tft.width() / 2, tft.height() / 2 + 20);
}

void updateClockDisplay() {
  // Partial redraw — only refresh the time value area
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextDatum(MC_DATUM);
  // Erase old value by overwriting with background colour first
  tft.setTextColor(TFT_BLACK, TFT_BLACK);
  tft.drawString("00:00", tft.width() / 2, tft.height() / 2 - 10);
  // Draw new value
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.drawString(currentTimeSmall, tft.width() / 2, tft.height() / 2 - 10);
}

// ── GREETINGS ─────────────────────────────────────────────────
void drawGreeting(String text, int type) {
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextDatum(MC_DATUM);
  tft.drawString(text, tft.width() / 2, tft.height() / 2 - 20);
  // Icon placeholder — uncomment when bitmaps are defined:
  // if (type == 1) tft.drawBitmap(tft.width()/2-16, tft.height()/2+10, bmp_sun_cloud, 32,32, TFT_WHITE);
}

// ── FOCUS ─────────────────────────────────────────────────────
void drawFocus() {
  tft.setTextColor(TFT_CYAN, TFT_BLACK);
  tft.setTextDatum(TC_DATUM);
  // tft.setFreeFont(&Tiny5_24pt);
  tft.drawString("FOCUS", tft.width() / 2, 15);

  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextDatum(MC_DATUM);
  // tft.setFreeFont(&Tiny5_16pt);
  tft.drawString(currentTimeSmall, tft.width() / 2, tft.height() / 2 + 10);
}

// ── TIMER — app writes value, ESP only displays ───────────────
void drawTimer(String timeStr) {
  // Layout: "MM min / SS sec" on left; "Timer" label on right
  tft.setTextColor(TFT_WHITE, TFT_BLACK);

  int colonPos = timeStr.indexOf(':');
  String mins = "25";
  String secs = "00";
  if (colonPos > -1) {
    mins = timeStr.substring(0, colonPos);
    secs = timeStr.substring(colonPos + 1);
  }

  tft.setTextDatum(TL_DATUM);
  // tft.setFreeFont(&Tiny5_24pt);
  tft.drawString(mins + " min", 10, 30);
  // tft.setFreeFont(&Tiny5_16pt);
  tft.drawString(secs + " sec", 10, 75);

  // Right label
  tft.setTextDatum(BR_DATUM);
  tft.drawString("Timer", 150, 110);

  // Icon placeholder:
  // tft.drawBitmap(160-45, 15, bmp_stopwatch, 32, 32, TFT_WHITE);
}

void updateTimerDisplay() {
  tft.fillScreen(TFT_BLACK);
  drawTimer(currentTimerVal);
}

// ── REMINDER ─────────────────────────────────────────────────
void drawReminder(String message) {
  tft.setTextColor(TFT_YELLOW, TFT_BLACK);
  tft.setTextDatum(TC_DATUM);
  // tft.setFreeFont(&Tiny5_24pt);
  tft.drawString("Stand Up !", tft.width() / 2, 10);

  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextDatum(MC_DATUM);
  // tft.setFreeFont(&Tiny5_16pt);
  if (message.length() > 0) {
    tft.drawString(message, tft.width() / 2, 55);
  } else {
    tft.drawString("Time to move!", tft.width() / 2, 50);
    tft.drawString("Live longer :)", tft.width() / 2, 70);
  }
  // tft.drawBitmap(tft.width()/2-16, 95, bmp_frog, 32,32, TFT_WHITE);
}

// ── GENERIC MESSAGE ───────────────────────────────────────────
void drawMessage(String title, String subtitle) {
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextDatum(MC_DATUM);
  tft.drawString(title,    tft.width() / 2, tft.height() / 2 - 10);
  tft.drawString(subtitle, tft.width() / 2, tft.height() / 2 + 15);
}
