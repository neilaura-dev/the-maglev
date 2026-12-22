/* mode_karier.js — Progresi Masinis -> Operator Rute -> Perusahaan Kereta Cepat + rute AI pasif */
(function (g) {
  'use strict';

  var TAHAP = [
    {
      id: 0,
      nama: 'Masinis Maglev',
      ikon: '🧑‍✈️',
      syaratTrip: 0,
      syaratSaldoRp: 0,
      syaratOtp: 0,
      ket: 'Mengemudikan rangkaian sewaan. Fokus pada ketepatan waktu (OTP), kenyamanan 3 kelas, & hemat kWh.'
    },
    {
      id: 1,
      nama: 'Operator Rute',
      ikon: '🚄',
      syaratTrip: 3,
      syaratSaldoRp: 350000000, // Rp 350jt modal sendiri / kredit
      syaratOtp: 70,
      ket: 'Boleh atur harga tiket Ekonomi/Bisnis/Eksekutif, beli & cicil rangkaian Maglev lewat bank, serta buka koridor baru.'
    },
    {
      id: 2,
      nama: 'Perusahaan Kereta Cepat',
      ikon: '🏢',
      syaratTrip: 8,
      syaratSaldoRp: 2500000000, // Rp 2.5M
      syaratOtp: 78,
      ket: 'Operasikan banyak rute sekaligus dengan masinis AI, akses HyperMaglev 620 km/jam & ekspansi lintas negara.'
    }
  ];

  function infoTahap(id) {
    return TAHAP[Math.max(0, Math.min(TAHAP.length - 1, id || 0))];
  }

  function cekPromosi(S) {
    var cur = S.karier.tahap || 0;
    if (cur >= TAHAP.length - 1) return null;
    var next = TAHAP[cur + 1];
    if (S.statistik.tripTotal >= next.syaratTrip && S.uang.bankRp >= next.syaratSaldoRp && S.statistik.otpRata >= next.syaratOtp) {
      S.karier.tahap = next.id;
      return next;
    }
    return null;
  }

  /* Proses pendapatan pasif dari rute AI yang dikontrak (dipanggil tiap kali trip selesai) */
  function prosesRuteAI(S) {
    if (!S.karier.ruteAI || !S.karier.ruteAI.length) return 0;
    var total = 0;
    S.karier.ruteAI.forEach(function (r) {
      total += r.labaPerSiklusRp || 0;
    });
    if (total > 0) {
      S.uang.bankRp = Math.round(S.uang.bankRp + total);
      g.MAG_UANG.catatRiwayat(S, 'Laba ' + S.karier.ruteAI.length + ' Rute AI', total);
    }
    return total;
  }

  function bukaRuteAI(S, rute) {
    if (S.karier.tahap < 2) return { ok: false, pesan: 'Harus mencapai tahap Perusahaan Kereta Cepat.' };
    var biayaIzin = Math.round(rute.km * 1800000 + (rute.lintasNegara ? 450000000 : 120000000));
    if (S.uang.bankRp < biayaIzin) return { ok: false, pesan: 'Saldo kurang. Butuh ' + g.MAG_UANG.formatRp(biayaIzin) };
    S.uang.bankRp -= biayaIzin;
    var laba = Math.round(biayaIzin * 0.14);
    S.karier.ruteAI.push({
      id: rute.id,
      nama: rute.dari.kota + ' ↔ ' + rute.ke.kota,
      benderaA: rute.dari.bendera,
      benderaB: rute.ke.bendera,
      km: rute.km,
      labaPerSiklusRp: laba
    });
    g.MAG_UANG.catatRiwayat(S, 'Izin Rute AI: ' + rute.dari.kota + '–' + rute.ke.kota, -biayaIzin);
    return { ok: true, laba: laba, biaya: biayaIzin };
  }

  g.MAG_KARIER = {
    TAHAP: TAHAP,
    infoTahap: infoTahap,
    cekPromosi: cekPromosi,
    prosesRuteAI: prosesRuteAI,
    bukaRuteAI: bukaRuteAI
  };
})(typeof window !== 'undefined' ? window : globalThis);
