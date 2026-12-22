/* fisika.js — Fisika kereta cepat & Maglev 100% manual:
   - 5 tingkat Traksi (20%..100%) berbasis hukum daya P = F·v vs hambatan Davis
   - 3 tingkat Rem Regeneratif + Rem Darurat + Netral (0 MW)
   - Tuas Arah Maju / Mundur (maks 40 km/j saat mundur)
   - Wajib berhenti di zona peron (±180 m): jika tidak mengerem akan MELEWATI PERON & harus mundur! */
(function (g) {
  'use strict';

  var ZONA_PERON_KM = 0.18; // ±180 meter (panjang peron kereta cepat 8-12 gerbong ~350 m)
  var MAKS_MUNDUR_KMH = 40; // batas aman SOP mundur/langsiran

  function hitungBatasJalur(armada, cuaca, rawat, seg) {
    var v = armada.vMax;
    if (seg && seg.batasV) v = Math.min(v, seg.batasV);
    if (cuaca && cuaca.batasVMult) v = Math.min(v, armada.vMax * cuaca.batasVMult);
    var relFactor = (rawat.rel < 35) ? 0.65 : (rawat.rel < 65) ? 0.86 : 1.0;
    var magFactor = (rawat.magnet < 35) ? 0.60 : (rawat.magnet < 65) ? 0.84 : 1.0;
    var coolFactor = (rawat.suhuKoil > 92) ? 0.72 : (rawat.suhuKoil > 82) ? 0.88 : 1.0;
    v *= Math.min(relFactor, magFactor, coolFactor);
    return Math.max(40, Math.round(v / 5) * 5);
  }

  /* Notch:
     -5 = Rem Darurat
     -3 = Rem 3 (Kuat, 100% regeneratif)
     -2 = Rem 2 (Sedang, 65% regeneratif)
     -1 = Rem 1 (Halus, 35% regeneratif)
      0 = Netral (0 MW traksi — melambat alami)
      1..5 = Traksi 20% / 40% / 60% / 80% / 100%
     Mode opsional: 'afb' (Kruis manual sesuai targetKmh masinis — TIDAK berhenti otomatis di stasiun!) */
  function langkah(S, dtSimDetik, cuaca) {
    var trip = S.trip;
    if (!trip || !trip.aktif) return { selesai: false };
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var rawat = S.rawat;

    if (trip.arah !== -1 && trip.arah !== 1) trip.arah = 1;
    if (trip.mode !== 'afb') trip.mode = 'manual';

    var selisihKm = trip.rute.km - trip.jarakKm; // positif = sebelum peron, negatif = MELEWATI peron!
    var seg = (g.MAG_RUTE && g.MAG_RUTE.segmenDi)
      ? g.MAG_RUTE.segmenDi(trip.rute, Math.max(0, Math.min(trip.rute.km, trip.jarakKm)))
      : { nama: 'Jalur Utama', batasV: armada.vMax, gradien: 0, terowongan: false };
    var batasJalur = trip.arah === -1 ? MAKS_MUNDUR_KMH : hitungBatasJalur(armada, cuaca, rawat, seg);
    trip.segmenAktif = seg;
    trip.batasAman = batasJalur;

    var dayaFraksi = 0;
    var remFraksi = 0;
    var remDarurat = false;

    if (trip.mode === 'afb' && trip.arah === 1) {
      var tgt = Math.max(0, Math.min(armada.vMax, trip.targetKmh || 0));
      var diffT = tgt - trip.vKmh;
      if (tgt <= 0 && trip.vKmh > 0.5) { remFraksi = 0.65; trip.notch = -2; }
      else if (diffT > 12) { dayaFraksi = 1.0; trip.notch = 5; }
      else if (diffT > 1.5) { dayaFraksi = Math.max(0.20, Math.min(1.0, diffT / 16 + 0.30)); trip.notch = Math.max(1, Math.min(5, Math.round(dayaFraksi * 5))); }
      else if (diffT >= -2.0) {
        var uAfb = Math.min(1, trip.vKmh / Math.max(1, armada.vMax));
        dayaFraksi = Math.min(1.0, uAfb * (0.28 + 0.16 * uAfb + 0.56 * uAfb * uAfb) * ((cuaca && cuaca.dragMult) || 1.0));
        trip.notch = Math.max(1, Math.min(5, Math.round(dayaFraksi * 5)));
      } else if (diffT > -22) { remFraksi = 0.45; trip.notch = -1; }
      else { remFraksi = 0.90; trip.notch = -3; }
    } else {
      var n = trip.notch || 0;
      if (n <= -5) { remDarurat = true; }
      else if (n === -3 || n === -4) { remFraksi = 1.0; }
      else if (n === -2) { remFraksi = 0.65; }
      else if (n === -1) { remFraksi = 0.35; }
      else if (n === 0) { dayaFraksi = 0; remFraksi = 0; }
      else if (n >= 1 && n <= 5) { dayaFraksi = n * 0.20; } // 20%, 40%, 60%, 80%, 100%
    }

    // Hukum Daya P = F·v vs Hambatan Davis (c0 + c1·u + c2·u²)
    var vMs = trip.vKmh / 3.6;
    var vMaxMs = (trip.arah === -1 ? MAKS_MUNDUR_KMH : armada.vMax) / 3.6;
    var u = Math.min(1.15, vMs / Math.max(1, armada.vMax / 3.6));
    var aBase = armada.accel * 0.46;
    var dragCuaca = (cuaca && cuaca.dragMult) || 1.0;
    var aDrag = (vMs > 0.08) ? aBase * (0.28 + 0.16 * u + 0.56 * u * u) * dragCuaca : 0;
    var aGrade = (seg.gradien || 0) * 9.81 * trip.arah;

    // Jika terlalu jauh melewati peron (> 4 km), sinyal blok ujung memaksa rem darurat
    if (trip.arah === 1 && trip.jarakKm > trip.rute.km + 4.0) {
      remDarurat = true;
      trip.notch = -5;
    }

    var aMs2 = 0;
    var regenAktif = false;
    if (remDarurat) {
      aMs2 = -armada.brakeRegen * 1.75 - aDrag;
      if (vMs > 2) {
        trip.nyaman = Math.max(10, trip.nyaman - 4.2 * dtSimDetik);
        trip.jumlahEB = (trip.jumlahEB || 0) + 1;
      }
    } else if (remFraksi > 0) {
      aMs2 = -armada.brakeRegen * remFraksi - aDrag - aGrade;
      regenAktif = vMs > 3.0;
    } else if (dayaFraksi > 0) {
      var aAdhesi = armada.accel * dayaFraksi;
      var aDaya = (aBase * dayaFraksi) / Math.max(0.28, u);
      var aTrac = Math.min(aAdhesi, aDaya);
      aMs2 = aTrac - aDrag - aGrade;
    } else {
      aMs2 = -aDrag - aGrade;
    }

    var vBaruMs = Math.max(0, Math.min(vMaxMs * 1.01, vMs + aMs2 * dtSimDetik));
    var dv = Math.abs(vBaruMs - vMs);
    trip.vKmh = vBaruMs * 3.6;
    trip.accelMs2 = aMs2;
    trip.regenAktif = regenAktif;

    // Pergerakan jarak (Maju: +, Mundur: -)
    var dKm = (vBaruMs * dtSimDetik) / 1000;
    trip.jarakKm = Math.max(0, trip.jarakKm + dKm * trip.arah);
    trip.totalJarakTempuhKm = (trip.totalJarakTempuhKm || 0) + dKm;

    // Estimasi jarak pengereman aman (Rem 2/3) untuk panduan visual masinis
    var aRemRef = Math.max(0.45, armada.brakeRegen * 0.72);
    trip.jarakRemKm = (vBaruMs * vBaruMs) / (2 * aRemRef) / 1000;

    // Status zona peron & lewat peron (overshoot)
    var selisihBaru = trip.rute.km - trip.jarakKm;
    trip.diZonaPeron = Math.abs(selisihBaru) <= ZONA_PERON_KM;
    trip.lewatPeron = selisihBaru < -ZONA_PERON_KM;
    if (trip.lewatPeron) {
      if (!trip.pernahLewatPeron) {
        trip.pernahLewatPeron = true;
        trip.nyaman = Math.max(20, trip.nyaman - 14);
      }
      trip.jarakLewatMeter = Math.round(Math.abs(selisihBaru) * 1000);
    } else {
      trip.jarakLewatMeter = 0;
    }

    // Konsumsi listrik (kWh) & pemulihan rem regeneratif (½ m Δv²)
    var dJam = dtSimDetik / 3600;
    var bebanAuxMw = armada.tipe === 'maglev' ? 0.55 : 0.30;
    var dayaMw = bebanAuxMw;
    if (dayaFraksi > 0) {
      var dragF = 0.45 + 0.55 * (u * u) * dragCuaca;
      dayaMw = Math.min(armada.dayaMw, armada.dayaMw * dayaFraksi * (0.40 + 0.60 * dragF) + bebanAuxMw);
      trip.kwhPakai += dayaMw * 1000 * dJam;
    } else if (regenAktif) {
      var massaKg = (armada.masaTon || 380) * 1000;
      var dKEJoule = Math.max(0, 0.5 * massaKg * (vMs * vMs - vBaruMs * vBaruMs));
      var regenKwh = (dKEJoule / 3.6e6) * armada.regenEff;
      trip.kwhRegen += regenKwh;
      dayaMw = -(regenKwh / Math.max(1e-6, dJam)) / 1000;
      trip.kwhPakai += bebanAuxMw * 1000 * dJam;
    } else {
      trip.kwhPakai += bebanAuxMw * 1000 * dJam;
    }
    trip.dayaMw = dayaMw;

    // Suhu koil magnet / sistem traksi
    var targetSuhu = 35 + dayaFraksi * 28 + u * 14 + (rawat.magnet < 60 ? 18 : 0);
    if (cuaca && cuaca.suhu > 34) targetSuhu += 5;
    if (cuaca && cuaca.suhu < 5) targetSuhu -= 6;
    rawat.suhuKoil += (targetSuhu - rawat.suhuKoil) * Math.min(1, dtSimDetik * 0.022);
    rawat.suhuKoil = Math.max(22, Math.min(104, rawat.suhuKoil));

    // Keausan rel & magnet
    var stress = trip.vKmh > batasJalur + 8 ? 2.5 : 1.0;
    rawat.rel = Math.max(0, rawat.rel - dKm * 0.0042 * armada.ausRelMult * stress);
    rawat.magnet = Math.max(0, rawat.magnet - dKm * 0.0056 * armada.ausMagnetMult * stress);

    // Kenyamanan penumpang (dipengaruhi overspeed & pengereman kasar)
    if (trip.vKmh > batasJalur + 8) {
      trip.nyaman = Math.max(15, trip.nyaman - 1.5 * dtSimDetik);
      trip.overspeedDetik += dtSimDetik;
    } else if (dv > 1.35 * dtSimDetik && !remDarurat) {
      trip.nyaman = Math.max(25, trip.nyaman - 0.3 * dtSimDetik);
    } else {
      trip.nyaman = Math.min(100, trip.nyaman + 0.3 * dtSimDetik);
    }

    // Waktu simulasi maju
    var dMenit = dtSimDetik / 60;
    trip.waktuTempuhMenit += dMenit;
    S.waktu.menit += dMenit;
    while (S.waktu.menit >= 1440) {
      S.waktu.menit -= 1440;
      S.waktu.hari += 1;
      if (g.MAG_UANG) g.MAG_UANG.bayarCicilanHarian(S);
    }

    // WAJIB berhenti total (v < 1.5 km/j) DI DALAM ZONA PERON (±180 m)! Tidak bisa lewat tanpa ngerem!
    var selesai = trip.diZonaPeron && trip.vKmh < 1.5 && trip.waktuTempuhMenit > 0.5;
    return { selesai: selesai, sisaKm: selisihBaru, dKm: dKm };
  }

  function selesaikanPerjalanan(S) {
    var trip = S.trip;
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var selisihMenit = Math.round(trip.waktuTempuhMenit - trip.rute.menitJadwal);
    var tepatWaktu = selisihMenit <= 2;
    var telatMenit = Math.max(0, selisihMenit - 2);
    var pernahLewat = !!trip.pernahLewatPeron;

    var kwhBersih = Math.max(1, trip.kwhPakai - trip.kwhRegen);
    var persenRegen = trip.kwhPakai > 0 ? Math.round((trip.kwhRegen / trip.kwhPakai) * 100) : 0;
    var tarifListrik = g.KK_LN ? g.KK_LN.tarifListrikKwhRp(trip.rute.ke.neg) : 1445;

    var biayaListrikRp = Math.round(kwhBersih * tarifListrik);
    var biayaRawatRp = Math.round(trip.rute.km * armada.rawatPerKmRp);
    var biayaTrackRp = Math.round(trip.rute.km * (trip.rute.lintasLaut ? 65000 : 28000) + (trip.rute.lintasNegara ? 8500000 : 0));
    var biayaKruRp = Math.round(1800000 + trip.rute.km * 7500);
    var sewaArmadaRp = (S.karier.tahap >= 1 && S.armadaMilik.indexOf(armada.id) < 0)
      ? (armada.sewaPerTripRp || 18000000) : 0;

    var bonusPresisiRp = !pernahLewat ? (S.karier.tahap === 0 ? 150000 : 3500000) : 0;
    var dendaLewatRp = pernahLewat ? (S.karier.tahap === 0 ? 200000 : 5000000) : 0;
    var bonusOtpRp = 0;
    var dendaTelatRp = 0;
    var penghasilanBersih = 0;
    var modeKaryawan = S.karier.tahap === 0;

    if (modeKaryawan) {
      var gajiPokok = Math.round(350000 + trip.rute.km * 4000);
      var bonusHemat = persenRegen >= 12 ? Math.round(gajiPokok * 0.12) : 0;
      bonusOtpRp = (tepatWaktu ? Math.round(gajiPokok * 0.22) : 0) + bonusHemat + bonusPresisiRp;
      dendaTelatRp = telatMenit > 0 ? Math.min(Math.round(gajiPokok * 0.25), telatMenit * 25000) : 0;
      penghasilanBersih = Math.max(150000, gajiPokok + bonusOtpRp - dendaTelatRp - dendaLewatRp);
    } else {
      bonusOtpRp = (tepatWaktu ? Math.round(trip.penumpang.pendapatanTiketRp * 0.05) : 0) + bonusPresisiRp;
      dendaTelatRp = telatMenit > 0 ? Math.min(Math.round(trip.penumpang.pendapatanTiketRp * 0.25), telatMenit * 450000) : 0;
      penghasilanBersih = trip.penumpang.pendapatanTiketRp + bonusOtpRp - biayaListrikRp - biayaRawatRp - biayaTrackRp - biayaKruRp - sewaArmadaRp - dendaTelatRp - dendaLewatRp;
    }

    S.uang.bankRp = Math.round((S.uang.bankRp || 0) + penghasilanBersih);
    g.MAG_UANG.catatRiwayat(S, (modeKaryawan ? 'Gaji Dinas ' : 'Operasional ') + trip.rute.dari.kota + ' → ' + trip.rute.ke.kota, penghasilanBersih);

    var nBase = trip.nyaman - (telatMenit * 2.2) - ((trip.jumlahEB || 0) * 5) - (pernahLewat ? 8 : 0);
    var puasEko = Math.max(15, Math.min(100, Math.round(nBase + 8)));
    var puasBis = Math.max(10, Math.min(100, Math.round(nBase)));
    var puasEks = Math.max(5, Math.min(100, Math.round(nBase - 6)));

    S.statistik.tripTotal += 1;
    if (tepatWaktu && !pernahLewat) S.statistik.tripTepat += 1;
    S.statistik.otpRata = Math.round((S.statistik.tripTepat / S.statistik.tripTotal) * 100);
    S.statistik.totalKm += Math.round(trip.rute.km);
    S.statistik.totalPenumpang += trip.penumpang.total;
    S.statistik.totalKwh += Math.round(kwhBersih);
    S.statistik.totalKwhRegen += Math.round(trip.kwhRegen);
    var deltaRep = (tepatWaktu ? 2.2 : -Math.min(6, telatMenit * 0.5)) + (puasEks >= 75 ? 1.4 : -1.8) - (pernahLewat ? 3 : 0);
    S.statistik.reputasi = Math.max(20, Math.min(100, Math.round((S.statistik.reputasi + deltaRep) * 10) / 10));

    S.posisi = trip.rute.ke;
    if (S.negaraDikunjungi.indexOf(trip.rute.ke.neg) === -1) S.negaraDikunjungi.push(trip.rute.ke.neg);

    var hasil = {
      modeKaryawan: modeKaryawan,
      pernahLewatPeron: pernahLewat,
      dendaLewatRp: dendaLewatRp,
      bonusPresisiRp: bonusPresisiRp,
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
    ZONA_PERON_KM: ZONA_PERON_KM,
    MAKS_MUNDUR_KMH: MAKS_MUNDUR_KMH,
    hitungBatasJalur: hitungBatasJalur,
    langkah: langkah,
    selesaikanPerjalanan: selesaikanPerjalanan
  };
})(typeof window !== 'undefined' ? window : globalThis);
