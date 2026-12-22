# The Maglev

Simulasi kereta cepat & kereta listrik magnet (Maglev) berbasis **HTML5 Canvas 2D + Vanilla JS PWA (Landscape)**.

## Fitur Utama (Versi Awal)
- **Peta Dunia Lengkap**: Menggunakan data wilayah global (**223 negara**, ribuan hub stasiun, koordinat lat/lon, populasi, tempat ibadah, & **360 pos lintas batas**).
- **Fisika Kereta Cepat / Maglev (300–620 km/jam)**:
  - Tuas traksi `P1–P5`, Netral `N`, Rem Regeneratif `B1–B4`, Rem Darurat `EB`, dan mode **ATO Autopilot**.
  - Hambatan aerodinamis kuadratik (`v²`), batas kecepatan aman dinamis (cuaca, rel, magnet, suhu koil kriogenik).
  - Konsumsi listrik (**kWh**) & pemulihan energi dari **rem regeneratif** dengan tarif listrik lokal per negara.
  - Perawatan **rel/guideway**, **koil magnet**, dan **pendingin kriogenik**.
  - Skor **OTP (On-Time Performance)** & kenyamanan penumpang.
- **Penumpang 3 Kelas**: Ekonomi, Bisnis, dan Eksekutif/First Class dengan elastisitas harga & sensitivitas kenyamanan berbeda.
- **Ekonomi & Bank Dunia**: Modal awal nyata, kurs multi-valas, **5 bank asli per negara** (222 negara + 10 bank Indonesia), pengajuan kredit/cicilan, dan riwayat mutasi.
- **Cuaca & Pencahayaan Matahari Dinamis**: Elevasi matahari, terbit/terbenam, bintang, musim tropis vs 4 musim sesuai lintang, hujan, badai, kabut, dan salju.
- **Notifikasi Perbatasan Negara**: Peringatan otomatis saat mendekati & melintasi perbatasan (mata uang, zona waktu, & tarif listrik lokal).
- **Mode Karier 3 Tahap**: Masinis Maglev → Operator Rute → Perusahaan Kereta Cepat (dengan kontrak rute AI pasif).
- **PWA & Save/Load 5 Slot**: Bisa langsung dicoba di browser HP (landscape) dan dipasang ke layar utama.

## Kontrol Keyboard
- `W` / `↑` : Tambah daya traksi
- `S` / `↓` : Rem regeneratif
- `Space` : Rem darurat (EB)
- `A` : Toggle ATO Autopilot
- `H` : Klakson
- `1` / `2` / `4` : Kecepatan waktu simulasi
