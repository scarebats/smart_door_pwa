'use client';

import React, { useState } from 'react';
import { X, Cpu, Radio, Copy, Check, Terminal, Layers, ShieldCheck, Zap, Smartphone, Flame, Lock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const MqttArchitectureModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'flow' | 'esp32code' | 'topics' | 'bridge'>('flow');
  const [copied, setCopied] = useState(false);

  const esp32Code = `/*
 * ========================================================
 * SMART DOOR IOT - ESP32 MQTT FIRMWARE
 * Kompatibel dengan Arduino IDE / PlatformIO
 * Library yang dibutuhkan:
 *  - PubSubClient by Nick O'Leary
 *  - ArduinoJson by Benoit Blanchon
 * ========================================================
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

// 1. Konfigurasi Jaringan WiFi & Broker MQTT
const char* ssid = "NAMA_WIFI_ANDA";
const char* password = "PASSWORD_WIFI_ANDA";
const char* mqtt_server = "HOST_CLUSTER_HIVEMQ_ANDA";
const int mqtt_port = 8883;
const char* mqtt_username = "smartdoor_esp32";
const char* mqtt_password = "GANTI_DENGAN_PASSWORD_MQTT";

// Ganti dengan sertifikat CA dari cluster HiveMQ Anda; jangan memakai koneksi TLS tanpa verifikasi.
const char* root_ca = R"EOF(
-----BEGIN CERTIFICATE-----
TEMPELKAN_SERTIFIKAT_CA_CLUSTER_HIVEMQ_DI_SINI
-----END CERTIFICATE-----
)EOF";

// 2. Definisi Topik MQTT
const char* TOPIC_COMMAND = "smartdoor/device01/command";
const char* TOPIC_STATE   = "smartdoor/device01/state";

// 3. Konfigurasi Pin Perangkat Keras ESP32
const int PIN_RELAY_LOCK  = 26; // Output ke Modul Relay Solenoid 12V
const int PIN_DOOR_SENSOR = 27; // Input Reed Switch magnetik (INPUT_PULLUP)
const int PIN_STATUS_LED  = 2;  // Built-in LED ESP32

WiFiClientSecure espClient;
PubSubClient client(espClient);

bool isUnlocked = false;
String lastCommandId;
unsigned long unlockTimestamp = 0;
const unsigned long AUTO_LOCK_DURATION = 5000;
int lastSensorState = -1;

void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELAY_LOCK, OUTPUT);
  pinMode(PIN_STATUS_LED, OUTPUT);
  pinMode(PIN_DOOR_SENSOR, INPUT_PULLUP);

  digitalWrite(PIN_RELAY_LOCK, LOW);
  digitalWrite(PIN_STATUS_LED, LOW);

  setup_wifi();
  espClient.setCACert(root_ca);
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(mqttCallback);
}

void setup_wifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    digitalWrite(PIN_STATUS_LED, !digitalRead(PIN_STATUS_LED));
  }
  digitalWrite(PIN_STATUS_LED, HIGH);
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  String message;
  for (unsigned int i = 0; i < length; i++) {
    message += (char)payload[i];
  }

  StaticJsonDocument<256> doc;
  if (deserializeJson(doc, message)) return;

  const char* action = doc["action"];
  if (!action) return;
  lastCommandId = doc["commandId"] | "";
  if (String(action) == "UNLOCK") {
    unlockDoor();
  } else if (String(action) == "LOCK") {
    lockDoor();
  }
}

void unlockDoor() {
  digitalWrite(PIN_RELAY_LOCK, HIGH);
  isUnlocked = true;
  unlockTimestamp = millis();
  publishState("UNLOCKED");
}

void lockDoor() {
  digitalWrite(PIN_RELAY_LOCK, LOW);
  isUnlocked = false;
  publishState("LOCKED");
}

void publishState(const char* lockState) {
  StaticJsonDocument<192> doc;
  doc["status"] = lockState;
  doc["doorSensor"] = digitalRead(PIN_DOOR_SENSOR) == LOW ? "CLOSED" : "OPEN";
  doc["commandId"] = lastCommandId;

  char buffer[192];
  serializeJson(doc, buffer);
  client.publish(TOPIC_STATE, buffer, true);
}

void reconnect() {
  while (!client.connected()) {
    String clientId = "ESP32SmartDoor-" + String(random(0xffff), HEX);
    if (client.connect(clientId.c_str(), mqtt_username, mqtt_password)) {
      client.subscribe(TOPIC_COMMAND);
      publishState(isUnlocked ? "UNLOCKED" : "LOCKED");
    } else {
      delay(5000);
    }
  }
}

void loop() {
  if (!client.connected()) reconnect();
  client.loop();

  if (isUnlocked && (millis() - unlockTimestamp >= AUTO_LOCK_DURATION)) {
    lockDoor();
  }

  int currentSensor = digitalRead(PIN_DOOR_SENSOR);
  if (currentSensor != lastSensorState) {
    lastSensorState = currentSensor;
    publishState(isUnlocked ? "UNLOCKED" : "LOCKED");
  }
}`;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(esp32Code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-2xl bg-white border border-neutral-200 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-neutral-900"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-neutral-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-800">
                  <Cpu className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-neutral-900">Arsitektur ESP32 & MQTT</h2>
                  <p className="hidden sm:block text-xs text-neutral-500">
                    Skema integrasi antara Next.js PWA, Firebase Firestore, dan mikrokontroler ESP32
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 transition min-w-[36px] min-h-[36px] flex items-center justify-center"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-neutral-100 px-6 bg-neutral-50/70 overflow-x-auto gap-1 text-xs font-medium">
              <button
                onClick={() => setActiveTab('flow')}
                className={`py-3 px-3.5 border-b-2 flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                  activeTab === 'flow'
                    ? 'border-neutral-900 text-neutral-900 font-semibold'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Alur Sistem</span>
              </button>
              <button
                onClick={() => setActiveTab('esp32code')}
                className={`py-3 px-3.5 border-b-2 flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                  activeTab === 'esp32code'
                    ? 'border-neutral-900 text-neutral-900 font-semibold'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Firmware C++ ESP32</span>
              </button>
              <button
                onClick={() => setActiveTab('topics')}
                className={`py-3 px-3.5 border-b-2 flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                  activeTab === 'topics'
                    ? 'border-neutral-900 text-neutral-900 font-semibold'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Skema Topik MQTT</span>
              </button>
              <button
                onClick={() => setActiveTab('bridge')}
                className={`py-3 px-3.5 border-b-2 flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                  activeTab === 'bridge'
                    ? 'border-neutral-900 text-neutral-900 font-semibold'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Bridge Firestore & MQTT</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 text-sm text-neutral-600">
              {activeTab === 'flow' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80 flex flex-col items-start gap-2">
                      <div className="w-9 h-9 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-neutral-800">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <h3 className="font-semibold text-neutral-900 text-sm">PWA Next.js</h3>
                      <p className="text-xs text-neutral-500 leading-relaxed">
                        Pengguna menekan tombol Buka atau Kunci di dashboard.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80 flex flex-col items-start gap-2">
                      <div className="w-9 h-9 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-neutral-800">
                        <Flame className="w-4 h-4" />
                      </div>
                      <h3 className="font-semibold text-neutral-900 text-sm">Firebase Firestore</h3>
                      <p className="text-xs text-neutral-500 leading-relaxed">
                        Menyimpan antrean perintah, state perangkat, dan log retensi 1 bulan.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80 flex flex-col items-start gap-2">
                      <div className="w-9 h-9 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-neutral-800">
                        <Radio className="w-4 h-4" />
                      </div>
                      <h3 className="font-semibold text-neutral-900 text-sm">MQTT Broker</h3>
                      <p className="text-xs text-neutral-500 leading-relaxed">
                        Protokol Pub/Sub ringan untuk distribusi perintah IoT.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80 flex flex-col items-start gap-2">
                      <div className="w-9 h-9 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-neutral-800">
                        <Lock className="w-4 h-4" />
                      </div>
                      <h3 className="font-semibold text-neutral-900 text-sm">ESP32 + Solenoid</h3>
                      <p className="text-xs text-neutral-500 leading-relaxed">
                        Relay mengaktifkan solenoid kunci pintu 12V DC.
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-neutral-100 pt-5 space-y-3">
                    <h4 className="font-semibold text-neutral-900 text-sm flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      Alur Operasional Real-Time
                    </h4>
                    <ol className="list-decimal list-inside space-y-2 text-xs text-neutral-600 leading-relaxed">
                      <li>
                        <strong>Aksi Pengguna:</strong> Admin atau User menekan kontrol kunci di dashboard PWA.
                      </li>
                      <li>
                        <strong>Antrean Firestore:</strong> Perintah disimpan pada{' '}
                        <code className="font-mono text-neutral-800 bg-neutral-100 px-1.5 py-0.5 rounded">
                          /door_commands
                        </code>{' '}
                        bersama log aktivitas. Status fisik tidak diubah sebelum ESP32 melaporkan state.
                      </li>
                      <li>
                        <strong>Sinkronisasi Firestore:</strong> State dari ESP32 disimpan pada dokumen{' '}
                        <code className="font-mono text-neutral-800 bg-neutral-100 px-1.5 py-0.5 rounded">
                          /door_state/smart-door-1
                        </code>{' '}
                        dengan status kunci dan sensor terbaru.
                      </li>
                      <li>
                        <strong>Distribusi MQTT:</strong> Bridge server-side meneruskan payload JSON ke topik{' '}
                        <code className="font-mono text-neutral-800 bg-neutral-100 px-1.5 py-0.5 rounded">
                          smartdoor/device01/command
                        </code>.
                      </li>
                      <li>
                        <strong>Eksekusi ESP32:</strong> ESP32 memicu GPIO 26 untuk mengaktifkan relay solenoid dan melaporkan status sensor pintu ke{' '}
                        <code className="font-mono text-neutral-800 bg-neutral-100 px-1.5 py-0.5 rounded">
                          smartdoor/device01/state
                        </code>.
                      </li>
                    </ol>
                  </div>
                </div>
              )}

              {activeTab === 'esp32code' && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-xs text-neutral-500">
                      Salin kode firmware untuk <strong>Arduino IDE</strong> atau <strong>PlatformIO</strong>:
                    </p>
                    <button
                      onClick={copyToClipboard}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs text-neutral-800 font-medium transition self-start sm:self-auto"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Tersalin' : 'Salin Kode C++'}</span>
                    </button>
                  </div>

                  <div className="rounded-xl bg-neutral-950 p-4 font-mono text-xs text-neutral-200 max-h-96 overflow-y-auto leading-relaxed">
                    <pre>{esp32Code}</pre>
                  </div>
                </div>
              )}

              {activeTab === 'topics' && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <h4 className="font-semibold text-neutral-900 text-sm">1. Perintah Kontrol (Inbound ke ESP32)</h4>
                    <div className="text-xs font-mono text-neutral-800 bg-neutral-100 px-3 py-2 rounded-lg">
                      Topik: smartdoor/device01/command
                    </div>
                    <pre className="bg-neutral-950 text-neutral-200 p-4 rounded-xl text-xs font-mono overflow-x-auto">
{`{
  "action": "UNLOCK",
  "durationMs": 5000,
  "by": "admin",
  "commandId": "id-perintah-firestore",
  "timestamp": "2026-11-15T18:40:00.000Z"
}`}
                    </pre>
                  </div>

                  <div className="space-y-2.5 border-t border-neutral-100 pt-5">
                    <h4 className="font-semibold text-neutral-900 text-sm">2. Status Pintu (Outbound dari ESP32)</h4>
                    <div className="text-xs font-mono text-neutral-800 bg-neutral-100 px-3 py-2 rounded-lg">
                      Topik: smartdoor/device01/state
                    </div>
                    <pre className="bg-neutral-950 text-neutral-200 p-4 rounded-xl text-xs font-mono overflow-x-auto">
{`{
  "status": "UNLOCKED",
  "doorSensor": "OPEN",
  "commandId": "id-perintah-firestore"
}`}
                    </pre>
                  </div>
                </div>
              )}

              {activeTab === 'bridge' && (
                <div className="space-y-4 text-xs leading-relaxed">
                  <p className="text-neutral-600">
                    Jalankan bridge server dari folder <code className="font-mono">mqtt-bridge</code>. Kredensial HiveMQ dan Firebase Admin hanya disimpan di environment server, tidak di browser:
                  </p>
                  <pre className="bg-neutral-950 text-neutral-200 p-4 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed">
{`# Salin mqtt-bridge/.env.example menjadi mqtt-bridge/.env
# Isi MQTT_URL mqtts://<host-cluster>:8883, username/password,
# FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID dan kredensial Admin.
npm --prefix mqtt-bridge install
npm --prefix mqtt-bridge start`}
                  </pre>
                  <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    ESP32 dan bridge harus memakai host HiveMQ Cloud yang sama. Firmware juga perlu username/password serta sertifikat CA cluster untuk TLS. Jangan masukkan kredensial ke repository.
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-t border-neutral-100 bg-neutral-50/70">
              <span className="text-xs text-neutral-500">Siap diintegrasikan ke ESP32 & MQTT Broker.</span>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs transition"
              >
                Tutup
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
