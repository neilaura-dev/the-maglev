/* fisika.js — Simulasi fisika kereta cepat / Maglev, energi kWh + regenerasi, perawatan rel/magnet & OTP */
(function (g) {
  'use strict';

  /* Notch: -5 = EB (Rem Darurat), -4..-1 = B4..B1 (Rem Regeneratif), 0 = Coast/Netral, 1..5 = P1..P5 (Traksi) */
  function hitungBatasAman(armada, cuaca, rawat, rute) {
    var v = armada.vMax;
    if (cuaca && cuaca.batasVMult) v *= cuaca.batasVMult;
    // Degradasi jika kondisi rel atau magnet rendah
    var relFactor = (rawat.rel < 40) ? 0.65 : (rawat.rel < 70) ? 0.85 : 1.0;
    var magFactor = (rawat.magnet < 35) ? 0.58 : (rawat.magnet < 65) ? 0.82 : 1.0;
    var coolFactor = (rawat.suhuKoil > 92) ? 0.72 : (rawat.suhuKoil > 80) ? 0.88 : 1.0;
    v *= Math.min(relFactor, magFactor, coolFactor);
    // Mendekati stasiun tujuan: perlambat otomatis untuk panduan visual
    if (rute && rute.sisaKm != null && rute.sisaKm < 22) {
      v = Math.min(v, Math.max(35, Math.sqrt(rute.sisaKm) * 95));
    }
    return Math.max(60, Math.round(v / 5) * 5);
  }

  /* Update 1 langkah simulasi (dtDetik = detik waktu nyata * percepatan) */
  function langkah(S, dtSimDetik, cuaca) {
    var trip = S.trip;
    if (!trip || !trip.aktif) return { selesai: false };
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var rawat = S.rawat;

    // 1. Batas aman saat ini
    var sisaKm = Math.max(0, trip.rute.km - trip.jarakKm);
    var batasAman = hitungBatasAman(armada, cuaca, rawat, { sisaKm: sisaKm });
    trip.batasAman = batasAman;

    // 2. Autopilot ATO (menjaga kecepatan ideal & mengerem halus saat masuk stasiun)
    if (trip.ato) {
      var target = Math.min(armada.vMax * 0.96, batasAman - 4);
      if (sisaKm < 22) target = Math.min(target, Math.max(0, Math.sqrt(sisaKm) * 92));
      if (sisaKm < 0.25) target = 0;
      var diff = target - trip.vKmh;
      if (sisaKm < 0.08 && trip.vKmh < 12) trip.notch = -3;
      else if (diff > 28) trip.notch = 5;
      else if (diff > 14) trip.notch = 4;
      else if (diff > 5) trip.notch = 2;
      else if (diff > -5) trip.notch = 0;
      else if (diff > -18) trip.notch = -1;
      else if (diff > -38) trip.notch = -2;
      else if (diff > -68) trip.notch = -3;
      else trip.notch = -4;
    }

    // 3. Percepatan / perlambatan (m/s²)
    var vMs = trip.vKmh / 3.6;
    var aMs2 = 0;
    var n = trip.notch;
    var regenAktif = false;

    if (n > 0) {
      // Gaya traksi berkurang halus mendekati vMax (kurva daya konstan)
      var rasioV = Math.min(1, trip.vKmh / (armada.vMax * 1.04));
      var kurva = Math.max(0.45, 1.0 - rasioV * 0.42);
      aMs2 = armada.accel * (n / 5) * kurva;
    } else if (n < 0 && n >= -4) {
      aMs2 = -armada.brakeRegen * (Math.abs(n) / 4);
      regenAktif = vMs > 4;
    } else if (n === -5) {
      aMs2 = -armada.brakeRegen * 1.55;
      trip.nyaman = Math.max(20, trip.nyaman - 4.5 * dtSimDetik);
    }

    // Hambatan aerodinamis realistis Maglev/HSR (∝ v²) + angin (agar tetap tembus 300-620 km/j)
    var aeroDrag = 0.00000095 * trip.vKmh * trip.vKmh * ((cuaca && cuaca.dragMult) || 1.0);
    var gradeRes = trip.rute.medan === 'gunung' ? 0.03 * Math.sin(trip.jarakKm * 0.08) : 0;
    aMs2 -= (aeroDrag + gradeRes);

    var vBaruMs = Math.max(0, Math.min(armada.vMax * 1.04 / 3.6, vMs + aMs2 * dtSimDetik));
    var dv = Math.abs(vBaruMs - vMs);
    trip.vKmh = vBaruMs * 3.6;
    trip.accelMs2 = aMs2;
    trip.regenAktif = regenAktif;

    // 4. Jarak tempuh (km)
    var dKm = (vBaruMs * dtSimDetik) / 1000;
    if (dKm > sisaKm) dKm = sisaKm;
    trip.jarakKm += dKm;

    // 5. Energi listrik (kWh) & regenerasi
    var dJam = dtSimDetik / 3600;
    var dayaMw = 0;
    if (n > 0) {
      var dragFactor = 0.55 + Math.pow(trip.vKmh / 350, 2) * 0.52 * ((cuaca && cuaca.dragMult) || 1.0);
      dayaMw = armada.dayaMw * (n / 5) * dragFactor;
      trip.kwhPakai += dayaMw * 1000 * dJam;
    } else if (regenAktif) {
      dayaMw = -armada.dayaMw * (Math.abs(n) / 4) * armada.regenEff * Math.min(1, trip.vKmh / 220);
      trip.kwhRegen += Math.abs(dayaMw) * 1000 * dJam;
    } else {
      // Beban levitasi/HVAC/kriogenik konstan kecil
      dayaMw = armada.tipe === 'maglev' ? 0.65 : 0.35;
      trip.kwhPakai += dayaMw * 1000 * dJam;
    }
    trip.dayaMw = dayaMw;

    // 6. Suhu koil magnet / pendingin kriogenik
    var targetSuhu = 38 + Math.max(0, n) * 9.5 + (trip.vKmh / 620) * 16 + (rawat.magnet < 60 ? 12 : 0);
    rawat.suhuKoil += (targetSuhu - rawat.suhuKoil) * Math.min(1, dtSimDetik * 0.035);
    rawat.suhuKoil = Math.max(25, Math.min(108, rawat.suhuKoil));

    // 7. Keausan rel/guideway & koil magnet
    var stress = trip.vKmh > batasAman + 8 ? 2.4 : 1.0;
    rawat.rel = Math.max(0, rawat.rel - dKm * 0.0085 * armada.ausRelMult * stress);
    rawat.magnet = Math.max(0, rawat.magnet - dKm * 0.0115 * armada.ausMagnetMult * stress);

    // 8. Kenyamanan penumpang (Ekonomi/Bisnis/Eksekutif)
    if (trip.vKmh > batasAman + 6) {
      trip.nyaman = Math.max(15, trip.nyaman - 1.8 * dtSimDetik);
      trip.overspeedDetik += dtSimDetik;
    } else if (dv > 0.85 * dtSimDetik && n !== -5) {
      trip.nyaman = Math.max(25, trip.nyaman - 0.5 * dtSimDetik);
    } else {
      trip.nyaman = Math.min(100, trip.nyaman + 0.35 * dtSimDetik);
    }

    // 9. Waktu simulasi maju (menit game)
    var dMenit = dtSimDetik / 60;
    trip.waktuTempuhMenit += dMenit;
    S.waktu.menit += dMenit;
    while (S.waktu.menit >= 1440) {
      S.waktu.menit -= 1440;
      S.waktu.hari += 1;
      if (g.MAG_UANG) g.MAG_UANG.bayarCicilanHarian(S);
    }

    // 10. Cek kedatangan di stasiun tujuan
    var sisaBaru = Math.max(0, trip.rute.km - trip.jarakKm);
    var selesai = (sisaBaru <= 0.06 && trip.vKmh <= 18) || (sisaBaru <= 0.005);
    return { selesai: selesai, sisaKm: sisaBaru, dKm: dKm };
  }

  /* Evaluasi selesai perjalanan: pendapatan tiket, listrik lokal, bonus OTP, dan update reputasi */
  function selesaikanPerjalanan(S) {
    var trip = S.trip;
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var selisihMenit = Math.round(trip.waktuTempuhMenit - trip.rute.menitJadwal);
    var tepatWaktu = selisihMenit <= 2;
    var telatMenit = Math.max(0, selisihMenit - 2);

    var kwhBersih = Math.max(1, trip.kwhPakai - trip.kwhRegen);
    var tarifListrik = g.KK_LN ? g.KK_LN.tarifListrikKwhRp(trip.rute.ke.neg) : 1445;
    var biayaListrikRp = Math.round(kwhBersih * tarifListrik);
    var biayaRawatRp = Math.round(trip.rute.km * armada.rawatPerKmRp * 0.45);

    var bonusOtpRp = 0;
    var dendaTelatRp = 0;
    if (tepatWaktu) {
      bonusOtpRp = Math.round(trip.penumpang.pendapatanTiketRp * 0.08);
    } else if (telatMenit > 0) {
      dendaTelatRp = Math.min(Math.round(trip.penumpang.pendapatanTiketRp * 0.3), telatMenit * 650000);
    }

    // Jika masih tahap Masinis (karyawan), dapat gaji + komisi + bonus OTP, biaya listrik ditanggung perusahaan sebagian
    var penghasilanBersih = 0;
    if (S.karier.tahap === 0) {
      var gajiTrip = Math.round(trip.rute.km * 12500 + trip.penumpang.total * 2400);
      var bonusHemat = trip.kwhRegen > trip.kwhPakai * 0.12 ? Math.round(gajiTrip * 0.18) : 0;
      penghasilanBersih = gajiTrip + Math.round(bonusOtpRp * 0.25) + bonusHemat - Math.round(dendaTelatRp * 0.15);
      biayaListrikRp = Math.round(biayaListrikRp * 0.1);
      biayaRawatRp = Math.round(biayaRawatRp * 0.08);
    } else {
      penghasilanBersih = trip.penumpang.pendapatanTiketRp + bonusOtpRp - biayaListrikRp - biayaRawatRp - dendaTelatRp;
    }

    S.uang.bankRp = Math.round((S.uang.bankRp || 0) + penghasilanBersih);
    g.MAG_UANG.catatRiwayat(S, 'Perjalanan ' + trip.rute.dari.kota + ' → ' + trip.rute.ke.kota, penghasilanBersih);

    // Update statistik & OTP
    S.statistik.tripTotal += 1;
    if (tepatWaktu) S.statistik.tripTepat += 1;
    S.statistik.otpRata = Math.round((S.statistik.tripTepat / S.statistik.tripTotal) * 100);
    S.statistik.totalKm += Math.round(trip.rute.km);
    S.statistik.totalPenumpang += trip.penumpang.total;
    S.statistik.totalKwh += Math.round(kwhBersih);
    S.statistik.totalKwhRegen += Math.round(trip.kwhRegen);
    var deltaRep = (tepatWaktu ? 2.5 : -Math.min(6, telatMenit * 0.4)) + (trip.nyaman >= 80 ? 1.5 : -2.0);
    S.statistik.reputasi = Math.max(20, Math.min(100, Math.round((S.statistik.reputasi + deltaRep) * 10) / 10));

    // Pindahkan stasiun aktif ke tujuan
    S.posisi = trip.rute.ke;
    if (S.negaraDikunjungi.indexOf(trip.rute.ke.neg) === -1) S.negaraDikunjungi.push(trip.rute.ke.neg);

    var hasil = {
      dari: trip.rute.dari.kota,
      ke: trip.rute.ke.kota,
      negKe: trip.rute.ke.neg,
      km: trip.rute.km,
      penumpang: trip.penumpang,
      jadwalMenit: trip.rute.menitJadwal,
      aktualMenit: Math.round(trip.waktuTempuhMenit),
      selisihMenit: selisihMenit,
      tepatWaktu: tepatWaktu,
      kwhPakai: Math.round(trip.kwhPakai),
      kwhRegen: Math.round(trip.kwhRegen),
      kwhBersih: Math.round(kwhBersih),
      biayaListrikRp: biayaListrikRp,
      biayaRawatRp: biayaRawatRp,
      bonusOtpRp: bonusOtpRp,
      dendaTelatRp: dendaTelatRp,
      penghasilanBersih: penghasilanBersih,
      nyaman: Math.round(trip.nyaman)
    };
    S.trip = null;
    if (g.MAG_KARIER) g.MAG_KARIER.cekPromosi(S);
    return hasil;
  }

  g.MAG_FISIKA = {
    hitungBatasAman: hitungBatasAman,
    langkah: langkah,
    selesaikanPerjalanan: selesaikanPerjalanan
  };
})(typeof window !== 'undefined' ? window : globalThis);
