/* fisika.js — Fisika kereta cepat / Maglev realistis: energi kWh, rem regeneratif (18–35%), koil kriogenik, rel, & OTP */
(function (g) {
  'use strict';

  /* Notch: -5 = EB (Rem Darurat), -4..-1 = B4..B1 (Rem Regeneratif), 0 = Coast/Netral, 1..5 = P1..P5 (Traksi) */
  function hitungBatasAman(armada, cuaca, rawat, rute) {
    var v = armada.vMax;
    if (cuaca && cuaca.batasVMult) v *= cuaca.batasVMult;
    if (rute && rute.lintasLaut) v = Math.min(v, armada.tipe === 'maglev' ? 380 : 260); // batas aman terowongan bawah laut
    var relFactor = (rawat.rel < 35) ? 0.65 : (rawat.rel < 65) ? 0.86 : 1.0;
    var magFactor = (rawat.magnet < 35) ? 0.60 : (rawat.magnet < 65) ? 0.84 : 1.0;
    var coolFactor = (rawat.suhuKoil > 92) ? 0.72 : (rawat.suhuKoil > 82) ? 0.88 : 1.0;
    v *= Math.min(relFactor, magFactor, coolFactor);
    if (rute && rute.sisaKm != null && rute.sisaKm < 22) {
      v = Math.min(v, Math.max(35, Math.sqrt(rute.sisaKm) * 95));
    }
    return Math.max(60, Math.round(v / 5) * 5);
  }

  /* Hitung 1 langkah simulasi fisika */
  function langkah(S, dtSimDetik, cuaca) {
    var trip = S.trip;
    if (!trip || !trip.aktif) return { selesai: false };
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var rawat = S.rawat;

    var sisaKm = Math.max(0, trip.rute.km - trip.jarakKm);
    var batasJalur = hitungBatasAman(armada, cuaca, rawat, { sisaKm: null, lintasLaut: trip.rute.lintasLaut });
    var batasAman = hitungBatasAman(armada, cuaca, rawat, { sisaKm: sisaKm, lintasLaut: trip.rute.lintasLaut });
    trip.batasAman = batasAman;

    // 1. Autopilot ATO (akselerasi efisien + deselerasi halus menggunakan rem regeneratif)
    if (trip.ato) {
      var target = Math.min(armada.vMax * 0.96, batasAman - 3);
      if (sisaKm < 22) target = Math.min(target, Math.max(0, Math.sqrt(sisaKm) * 92));
      if (sisaKm < 0.25) target = 0;
      var diff = target - trip.vKmh;
      if (sisaKm < 0.08 && trip.vKmh < 14) trip.notch = -3;
      else if (diff > 28) trip.notch = 5;
      else if (diff > 14) trip.notch = 4;
      else if (diff > 5) trip.notch = 2;
      else if (diff > -5) trip.notch = 0;
      else if (diff > -18) trip.notch = -1;
      else if (diff > -38) trip.notch = -2;
      else if (diff > -68) trip.notch = -3;
      else trip.notch = -4;
    }

    // 2. Percepatan / perlambatan (m/s²)
    var vMs = trip.vKmh / 3.6;
    var aMs2 = 0;
    var n = trip.notch;
    var regenAktif = false;

    if (n > 0) {
      var rasioV = Math.min(1, trip.vKmh / (armada.vMax * 1.04));
      var kurva = Math.max(0.46, 1.0 - rasioV * 0.42);
      aMs2 = armada.accel * (n / 5) * kurva;
    } else if (n < 0 && n >= -4) {
      aMs2 = -armada.brakeRegen * (Math.abs(n) / 4);
      regenAktif = vMs > 3.5;
    } else if (n === -5) {
      aMs2 = -armada.brakeRegen * 1.6;
      trip.nyaman = Math.max(15, trip.nyaman - 4.8 * dtSimDetik);
      trip.jumlahEB = (trip.jumlahEB || 0) + 1;
    }

    var aeroDrag = 0.00000095 * trip.vKmh * trip.vKmh * ((cuaca && cuaca.dragMult) || 1.0);
    var gradeRes = trip.rute.medan === 'gunung' ? 0.03 * Math.sin(trip.jarakKm * 0.08) : 0;
    aMs2 -= (aeroDrag + gradeRes);

    var vBaruMs = Math.max(0, Math.min(armada.vMax * 1.04 / 3.6, vMs + aMs2 * dtSimDetik));
    var dv = Math.abs(vBaruMs - vMs);
    trip.vKmh = vBaruMs * 3.6;
    trip.accelMs2 = aMs2;
    trip.regenAktif = regenAktif;

    // 3. Jarak tempuh (km)
    var dKm = (vBaruMs * dtSimDetik) / 1000;
    if (dKm > sisaKm) dKm = sisaKm;
    trip.jarakKm += dKm;

    // 4. Energi listrik (kWh) realistis berbasis kWh/km armada + pemulihan energi kinetik saat pengereman regeneratif
    var dJam = dtSimDetik / 3600;
    var dayaMw = 0;
    var bebanAuxMw = armada.tipe === 'maglev' ? 0.55 : 0.30; // HVAC, pencahayaan, kontrol, levitasi/kriogenik dasar

    if (n > 0) {
      var dragF = 0.52 + Math.pow(trip.vKmh / 330, 2) * 0.48 * ((cuaca && cuaca.dragMult) || 1.0);
      var baseMw = (armada.kwhPerKmBase * (Math.max(80, trip.vKmh) / 1000)) * dragF;
      dayaMw = Math.min(armada.dayaMw, baseMw * (0.45 + 0.55 * (n / 5)) + bebanAuxMw);
      trip.kwhPakai += dayaMw * 1000 * dJam;
    } else if (regenAktif) {
      // Konversi energi kinetik aktual (ΔKE = 0.5 * m * (v0² - v1²)) menjadi listrik kembali ke grid!
      var massaKg = (armada.masaTon || 380) * 1000;
      var dKEJoule = Math.max(0, 0.5 * massaKg * (vMs * vMs - vBaruMs * vBaruMs));
      var regenKwh = (dKEJoule / 3.6e6) * armada.regenEff;
      trip.kwhRegen += regenKwh;
      dayaMw = -(regenKwh / Math.max(1e-6, dJam)) / 1000;
      trip.kwhPakai += bebanAuxMw * 1000 * dJam;
    } else {
      dayaMw = bebanAuxMw;
      trip.kwhPakai += bebanAuxMw * 1000 * dJam;
    }
    trip.dayaMw = dayaMw;

    // 5. Suhu koil magnet / pendingin kriogenik (stabil di jelajah normal, panas hanya saat P5 terus-menerus / aus)
    var targetSuhu = 36 + (Math.max(0, n) / 5) * 26 + (trip.vKmh / 620) * 14 + (rawat.magnet < 60 ? 18 : 0);
    if (cuaca && cuaca.suhu > 34) targetSuhu += 6;
    if (cuaca && cuaca.suhu < 5) targetSuhu -= 6;
    rawat.suhuKoil += (targetSuhu - rawat.suhuKoil) * Math.min(1, dtSimDetik * 0.022);
    rawat.suhuKoil = Math.max(22, Math.min(104, rawat.suhuKoil));

    // 6. Keausan rel/guideway & koil magnet realistis (servis berkala tiap ~3.000–6.000 km)
    var stress = trip.vKmh > batasJalur + 8 ? 2.6 : 1.0;
    rawat.rel = Math.max(0, rawat.rel - dKm * 0.0042 * armada.ausRelMult * stress);
    rawat.magnet = Math.max(0, rawat.magnet - dKm * 0.0056 * armada.ausMagnetMult * stress);

    // 7. Kenyamanan penumpang (cek overspeed terhadap batas jalur/cuaca/terowongan, bukan kurva pengereman normal stasiun)
    if (trip.vKmh > batasJalur + 8) {
      trip.nyaman = Math.max(15, trip.nyaman - 1.4 * dtSimDetik);
      trip.overspeedDetik += dtSimDetik;
    } else if (dv > 1.25 * dtSimDetik && n !== -5) {
      trip.nyaman = Math.max(25, trip.nyaman - 0.3 * dtSimDetik);
    } else {
      trip.nyaman = Math.min(100, trip.nyaman + 0.35 * dtSimDetik);
    }

    // 8. Waktu simulasi maju
    var dMenit = dtSimDetik / 60;
    trip.waktuTempuhMenit += dMenit;
    S.waktu.menit += dMenit;
    while (S.waktu.menit >= 1440) {
      S.waktu.menit -= 1440;
      S.waktu.hari += 1;
      if (g.MAG_UANG) g.MAG_UANG.bayarCicilanHarian(S);
    }

    var sisaBaru = Math.max(0, trip.rute.km - trip.jarakKm);
    var selesai = (sisaBaru <= 0.06 && trip.vKmh <= 18) || (sisaBaru <= 0.005);
    return { selesai: selesai, sisaKm: sisaBaru, dKm: dKm };
  }

  /* Evaluasi selesai perjalanan sesuai tahap karier (Masinis = gaji realistis; Operator/Perusahaan = P&L tiket nyata) */
  function selesaikanPerjalanan(S) {
    var trip = S.trip;
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var selisihMenit = Math.round(trip.waktuTempuhMenit - trip.rute.menitJadwal);
    var tepatWaktu = selisihMenit <= 2;
    var telatMenit = Math.max(0, selisihMenit - 2);

    var kwhBersih = Math.max(1, trip.kwhPakai - trip.kwhRegen);
    var persenRegen = trip.kwhPakai > 0 ? Math.round((trip.kwhRegen / trip.kwhPakai) * 100) : 0;
    var tarifListrik = g.KK_LN ? g.KK_LN.tarifListrikKwhRp(trip.rute.ke.neg) : 1445;

    var biayaListrikRp = Math.round(kwhBersih * tarifListrik);
    var biayaRawatRp = Math.round(trip.rute.km * armada.rawatPerKmRp);
    var biayaTrackRp = Math.round(trip.rute.km * (trip.rute.lintasLaut ? 65000 : 28000) + (trip.rute.lintasNegara ? 8500000 : 0));
    var biayaKruRp = Math.round(1800000 + trip.rute.km * 7500);
    var sewaArmadaRp = (S.karier.tahap === 1 && S.armadaMilik.indexOf(armada.id) < 0)
      ? Math.round(armada.sewaHarianRp * Math.max(0.2, trip.rute.menitJadwal / 360)) : 0;

    var bonusOtpRp = 0;
    var dendaTelatRp = 0;
    var penghasilanBersih = 0;
    var modeKaryawan = S.karier.tahap === 0;

    if (modeKaryawan) {
      // Gaji realistis masinis kereta cepat per trip (±Rp900rb–Rp3,5jt)
      var gajiPokok = Math.round(350000 + trip.rute.km * 4000);
      var bonusHemat = persenRegen >= 12 ? Math.round(gajiPokok * 0.12) : 0;
      bonusOtpRp = (tepatWaktu ? Math.round(gajiPokok * 0.22) : 0) + bonusHemat;
      dendaTelatRp = telatMenit > 0 ? Math.min(Math.round(gajiPokok * 0.25), telatMenit * 25000) : 0;
      penghasilanBersih = gajiPokok + bonusOtpRp - dendaTelatRp;
    } else {
      bonusOtpRp = tepatWaktu ? Math.round(trip.penumpang.pendapatanTiketRp * 0.05) : 0;
      dendaTelatRp = telatMenit > 0 ? Math.min(Math.round(trip.penumpang.pendapatanTiketRp * 0.25), telatMenit * 450000) : 0;
      penghasilanBersih = trip.penumpang.pendapatanTiketRp + bonusOtpRp - biayaListrikRp - biayaRawatRp - biayaTrackRp - biayaKruRp - sewaArmadaRp - dendaTelatRp;
    }

    S.uang.bankRp = Math.round((S.uang.bankRp || 0) + penghasilanBersih);
    g.MAG_UANG.catatRiwayat(S, (modeKaryawan ? 'Gaji Trip ' : 'Operasional ') + trip.rute.dari.kota + ' → ' + trip.rute.ke.kota, penghasilanBersih);

    // Kepuasan masing-masing kelas penumpang (Eksekutif paling sensitif!)
    var nBase = trip.nyaman - (telatMenit * 2.2) - ((trip.jumlahEB || 0) * 6);
    var puasEko = Math.max(20, Math.min(100, Math.round(nBase + 8)));
    var puasBis = Math.max(15, Math.min(100, Math.round(nBase)));
    var puasEks = Math.max(10, Math.min(100, Math.round(nBase - 6)));

    S.statistik.tripTotal += 1;
    if (tepatWaktu) S.statistik.tripTepat += 1;
    S.statistik.otpRata = Math.round((S.statistik.tripTepat / S.statistik.tripTotal) * 100);
    S.statistik.totalKm += Math.round(trip.rute.km);
    S.statistik.totalPenumpang += trip.penumpang.total;
    S.statistik.totalKwh += Math.round(kwhBersih);
    S.statistik.totalKwhRegen += Math.round(trip.kwhRegen);
    var deltaRep = (tepatWaktu ? 2.2 : -Math.min(6, telatMenit * 0.5)) + (puasEks >= 75 ? 1.4 : -1.8);
    S.statistik.reputasi = Math.max(20, Math.min(100, Math.round((S.statistik.reputasi + deltaRep) * 10) / 10));

    S.posisi = trip.rute.ke;
    if (S.negaraDikunjungi.indexOf(trip.rute.ke.neg) === -1) S.negaraDikunjungi.push(trip.rute.ke.neg);

    var hasil = {
      modeKaryawan: modeKaryawan,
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
      persenRegen: persenRegen,
      biayaListrikRp: biayaListrikRp,
      biayaRawatRp: biayaRawatRp,
      biayaTrackRp: biayaTrackRp,
      biayaKruRp: biayaKruRp,
      sewaArmadaRp: sewaArmadaRp,
      bonusOtpRp: bonusOtpRp,
      dendaTelatRp: dendaTelatRp,
      penghasilanBersih: penghasilanBersih,
      nyaman: Math.round(trip.nyaman),
      puasEko: puasEko, puasBis: puasBis, puasEks: puasEks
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
