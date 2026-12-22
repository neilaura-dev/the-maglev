/* mode_karier.js — Progresi realistis: Masinis -> Operator Rute -> Perusahaan Kereta Cepat + rute AI berdasar P&L nyata */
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
      ket: 'Karyawan operator kereta cepat. Gaji per trip + bonus OTP/hemat listrik. Biaya listrik, rel & kru ditanggung perusahaan.'
    },
    {
      id: 1,
      nama: 'Operator Rute',
      ikon: '🚄',
      syaratTrip: 4,
      syaratSaldoRp: 40000000, // Rp 40jt (bisa dari gaji + kredit KTA/usaha)
      syaratOtp: 75,
      ket: 'Kelola tarif 3 kelas (Ekonomi/Bisnis/Eksekutif), tanggung listrik lokal & biaya jalur, sewa/cicil rangkaian lewat bank.'
    },
    {
      id: 2,
      nama: 'Perusahaan Kereta Cepat',
      ikon: '🏢',
      syaratTrip: 12,
      syaratSaldoRp: 3500000000, // Rp 3,5M
      syaratOtp: 80,
      ket: 'Miliki banyak rangkaian, buka koridor AI lintas negara berbasis P&L nyata, & akses HyperMaglev 620 km/jam.'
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

  /* Estimasi laba bersih rute AI berdasarkan tiket 3 kelas - (listrik + rel + kru + track fee) */
  function estimasiLabaAI(S, rute) {
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var pnp = g.MAG_UANG.generatePenumpang(S, rute, armada, S.tarifMult);
    var tarifListrik = g.KK_LN ? g.KK_LN.tarifListrikKwhRp(rute.ke.neg) : 1445;
    var kwhEst = rute.km * armada.kwhPerKmBase * (1 - armada.regenEff * 0.35);
    var biaya = Math.round(kwhEst * tarifListrik + rute.km * (armada.rawatPerKmRp + 35500) + 1800000);
    return Math.max(5000000, Math.round((pnp.pendapatanTiketRp - biaya) * 0.65));
  }

  function prosesRuteAI(S) {
    if (!S.karier.ruteAI || !S.karier.ruteAI.length) return 0;
    var total = 0;
    S.karier.ruteAI.forEach(function (r) { total += r.labaPerSiklusRp || 0; });
    if (total > 0) {
      S.uang.bankRp = Math.round(S.uang.bankRp + total);
      g.MAG_UANG.catatRiwayat(S, 'Laba Bersih ' + S.karier.ruteAI.length + ' Rute AI', total);
    }
    return total;
  }

  function bukaRuteAI(S, rute) {
    if (S.karier.tahap < 2) return { ok: false, pesan: 'Harus mencapai tahap Perusahaan Kereta Cepat.' };
    var biayaIzin = Math.round(rute.km * 2500000 + (rute.lintasNegara ? 600000000 : 180000000));
    if (S.uang.bankRp < biayaIzin) return { ok: false, pesan: 'Saldo kurang. Butuh ' + g.MAG_UANG.formatRp(biayaIzin) };
    S.uang.bankRp -= biayaIzin;
    var laba = estimasiLabaAI(S, rute);
    S.karier.ruteAI.push({
      id: rute.id,
      nama: rute.dari.kota + ' ↔ ' + rute.ke.kota,
      benderaA: rute.dari.bendera,
      benderaB: rute.ke.bendera,
      km: rute.km,
      labaPerSiklusRp: laba
    });
    g.MAG_UANG.catatRiwayat(S, 'Izin Koridor AI: ' + rute.dari.kota + '–' + rute.ke.kota, -biayaIzin);
    return { ok: true, laba: laba, biaya: biayaIzin };
  }

  g.MAG_KARIER = {
    TAHAP: TAHAP,
    infoTahap: infoTahap,
    cekPromosi: cekPromosi,
    estimasiLabaAI: estimasiLabaAI,
    prosesRuteAI: prosesRuteAI,
    bukaRuteAI: bukaRuteAI
  };
})(typeof window !== 'undefined' ? window : globalThis);
