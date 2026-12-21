# MQTT Bridge Smart Door

Bridge ini menjadi perantara antara Firestore dan HiveMQ. Kredensial MQTT dan Firebase Admin hanya dipasang di environment server, tidak di aplikasi browser.

## Menjalankan

1. Salin `.env.example` sebagai `.env`, lalu isi URL cluster HiveMQ Cloud, username/password MQTT, ID project, dan ID database Firestore.
2. Sediakan kredensial Firebase Admin melalui `GOOGLE_APPLICATION_CREDENTIALS` atau secret `FIREBASE_SERVICE_ACCOUNT_JSON`. Akun layanan harus memiliki akses baca/tulis ke database Firestore aplikasi.
3. Dari root repository, jalankan `npm --prefix mqtt-bridge install`, lalu `npm --prefix mqtt-bridge start`.
4. Jalankan bridge sebagai layanan server yang selalu hidup. Jangan deploy berkas `.env` atau service-account ke repository.

Bridge memantau `/door_commands` dan menerbitkan perintah `LOCK`/`UNLOCK` ke topik MQTT. Status yang diterima dari topik state disimpan ke `/door_state/smart-door-1`; perintah ditandai `acknowledged` ketika firmware mengirim kembali `commandId`.

## Firmware ESP32

ESP32 perlu terhubung ke host dan port TLS cluster HiveMQ yang sama, berlangganan topik command, serta menerbitkan JSON ke topik state. Isi username/password pada firmware dari konfigurasi perangkat, pasang sertifikat CA cluster untuk koneksi TLS, dan teruskan `commandId` dari payload command ke payload state sebagai acknowledgment.
