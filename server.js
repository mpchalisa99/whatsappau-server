const express = require('express');
const cors = require('cors');
const { ExpressPeerServer } = require('peer');
const admin = require('firebase-admin');

const app = express();
app.use(cors());
app.use(express.json());

let fcmReady = false;
if (process.env.FIREBASE_SERVICE_ACCOUNT) {
  try {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    fcmReady = true;
    console.log('Firebase Admin FCM aktif!');
  } catch (err) {
    console.error('Gagal parse FIREBASE_SERVICE_ACCOUNT:', err.message);
  }
}

const fcmTokens = new Map();
const PORT = process.env.PORT || 9000;

app.get('/', (req, res) => {
  res.status(200).send(`Server Mandiri WhatsappAU Aktif! (FCM: ${fcmReady ? 'ON' : 'OFF'})`);
});

app.get('/ping', (req, res) => {
  res.status(200).json({ status: 'ok', fcm: fcmReady, time: Date.now() });
});

app.post('/register-token', (req, res) => {
  const { nrp, token } = req.body || {};
  if (!nrp || !token) return res.status(400).json({ error: 'nrp dan token wajib diisi' });
  fcmTokens.set(String(nrp).trim(), String(token).trim());
  res.status(200).json({ saved: true, nrp });
});

app.post('/ring', async (req, res) => {
  const { targetNrp, callerName, callerNrp, callType } = req.body || {};
  const token = fcmTokens.get(String(targetNrp || '').trim());

  if (!fcmReady || !token) {
    return res.status(200).json({ sent: false, reason: !fcmReady ? 'FCM belum dikonfigurasi' : 'Token penerima tidak ditemukan' });
  }

  try {
    await admin.messaging().send({
      token,
      data: {
        type: 'INCOMING_CALL',
        callerName: String(callerName || 'Panggilan Masuk'),
        callerNrp: String(callerNrp || ''),
        callType: String(callType || 'audio')
      },
      android: {
        priority: 'high',
        ttl: 30000
      }
    });
    res.status(200).json({ sent: true });
  } catch (err) {
    res.status(500).json({ sent: false, error: err.message });
  }
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`WhatsappAU Server berjalan di port ${PORT}`);
});

const peerServer = ExpressPeerServer(server, {
  debug: false,
  path: '/myapp',
  allow_discovery: true
});

app.use('/peerjs', peerServer);
