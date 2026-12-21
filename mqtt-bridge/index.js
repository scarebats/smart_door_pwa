require('dotenv').config();

const mqtt = require('mqtt');
const { applicationDefault, cert, initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Environment ${name} wajib diisi.`);
  }
  return value;
}

const mqttUrl = requiredEnv('MQTT_URL');
const mqttUsername = requiredEnv('MQTT_USERNAME');
const mqttPassword = requiredEnv('MQTT_PASSWORD');
const commandTopic = process.env.MQTT_COMMAND_TOPIC || 'smartdoor/device01/command';
const stateTopic = process.env.MQTT_STATE_TOPIC || 'smartdoor/device01/state';
const databaseId = requiredEnv('FIRESTORE_DATABASE_ID');

if (new URL(mqttUrl).protocol !== 'mqtts:') {
  throw new Error('MQTT_URL harus menggunakan mqtts:// agar koneksi broker terenkripsi.');
}

let credential = applicationDefault();
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
  credential = cert(serviceAccount);
}

const firebaseApp = initializeApp({
  credential,
  projectId: process.env.FIREBASE_PROJECT_ID || undefined,
});
const db = getFirestore(firebaseApp, databaseId);
const commandCollection = db.collection('door_commands');
const doorStateRef = db.collection('door_state').doc('smart-door-1');
const inFlightCommands = new Set();

const client = mqtt.connect(mqttUrl, {
  username: mqttUsername,
  password: mqttPassword,
  clientId: `smart-door-bridge-${process.pid}`,
  reconnectPeriod: 5000,
});

async function publishPendingCommands() {
  if (!client.connected) return;

  const pending = await commandCollection.where('status', '==', 'pending').get();
  for (const commandDoc of pending.docs) {
    publishCommand(commandDoc);
  }
}

function publishCommand(commandDoc) {
  if (!client.connected || inFlightCommands.has(commandDoc.id)) return;

  const command = commandDoc.data();
  if (!['LOCK', 'UNLOCK'].includes(command.action)) {
    console.error(`Perintah ${commandDoc.id} diabaikan: aksi tidak valid.`);
    return;
  }

  inFlightCommands.add(commandDoc.id);
  const payload = JSON.stringify({
    commandId: commandDoc.id,
    action: command.action,
    by: command.actorName,
    timestamp: command.createdAt,
  });

  client.publish(commandTopic, payload, { qos: 1 }, async (error) => {
    inFlightCommands.delete(commandDoc.id);
    if (error) {
      console.error(`Gagal mengirim perintah ${commandDoc.id}:`, error.message);
      return;
    }

    try {
      await commandDoc.ref.update({
        status: 'sent',
        sentAt: new Date().toISOString(),
      });
      await doorStateRef.set(
        {
          lastAction: command.action,
          lastActionBy: command.actorName,
          lastActionRole: command.actorRole,
          mqttTopic: commandTopic,
        },
        { merge: true }
      );
      console.info(`Perintah ${commandDoc.id} diterbitkan ke broker.`);
    } catch (writeError) {
      console.error(`Gagal memperbarui Firestore untuk ${commandDoc.id}:`, writeError);
    }
  });
}

client.on('connect', () => {
  console.info('Terhubung ke broker MQTT.');
  client.subscribe(stateTopic, { qos: 1 }, (error) => {
    if (error) {
      console.error('Gagal berlangganan topik state:', error.message);
      return;
    }
    console.info(`Mendengarkan topik ${stateTopic}.`);
    publishPendingCommands().catch((error) => {
      console.error('Gagal memuat perintah tertunda dari Firestore:', error);
    });
  });
});

client.on('message', async (topic, message) => {
  if (topic !== stateTopic) return;

  const payload = message.toString().trim();

  // Menangani pesan LWT ketika ESP32 offline.
  if (payload.toLowerCase() === 'offline') {
    console.warn('ESP32 terdeteksi offline.');

    try {
      await doorStateRef.set(
        {
          connectionStatus: 'offline',
          connectionUpdatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (error) {
      console.error('Gagal memperbarui status koneksi:', error);
    }

    return;
  }

  let state;
  try {
    state = JSON.parse(payload);
  } catch (error) {
    console.error('Payload state MQTT bukan JSON yang valid:', payload);
    return;
  }

  if (
    !['LOCKED', 'UNLOCKED'].includes(state.status) ||
    !['OPEN', 'CLOSED'].includes(state.doorSensor)
  ) {
    console.error('Payload state MQTT berisi status perangkat yang tidak valid.');
    return;
  }

  try {
    await doorStateRef.set(
      {
        id: 'smart-door-1',
        status: state.status,
        doorSensor: state.doorSensor,
        updatedAt: new Date().toISOString(),
        mqttTopic: commandTopic,
      },
      { merge: true }
    );

    if (typeof state.commandId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(state.commandId)) {
      await commandCollection.doc(state.commandId).update({
        status: 'acknowledged',
        acknowledgedAt: new Date().toISOString(),
      });
    }
    console.info(`State perangkat tersimpan: ${state.status}, sensor ${state.doorSensor}.`);
  } catch (error) {
    console.error('Gagal menyimpan state perangkat ke Firestore:', error);
  }
});

client.on('error', (error) => {
  console.error('Kesalahan koneksi MQTT:', error.message);
});

commandCollection.where('status', '==', 'pending').onSnapshot(
  (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added' || change.type === 'modified') {
        publishCommand(change.doc);
      }
    });
  },
  (error) => {
    console.error('Gagal memantau antrean perintah Firestore:', error);
  }
);

process.on('SIGINT', () => {
  client.end(false, {}, () => process.exit(0));
});

process.on('SIGTERM', () => {
  client.end(false, {}, () => process.exit(0));
});
