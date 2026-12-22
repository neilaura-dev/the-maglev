/* fisika.js — Fisika kereta cepat & Maglev berbasis hukum daya P = F·v vs hambatan Davis (c0 + c1·v + c2·v²),
   kendali Traksi bertingkat, AFB (Cruise Target), ATC/ATO otomatis, segmen batas kecepatan, & proteksi stasiun ATP. */
(function (g) {
  'use strict';

  /* Hitung batas kecepatan jalur aktif berdasarkan segmen rel, cuaca, & kondisi teknis */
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

  /* Kurva pendekatan stasiun untuk panduan ATC/ATO */
  function batasPendekatan(sisaKm, batasJalur) {
    if (sisaKm >= 16) return batasJalur;
    return Math.min(batasJalur, Math.max(25, Math.sqrt(Math.max(0, sisaKm)) * 78));
  }

  /* Kontrol notch profesional:
     -5 = Rem Darurat (EB)
     -4 = Rem Penuh (Regen 100%)
     -2 = Rem Sedang (Regen 55%)
      0 = Netral (0 MW traksi — perlambatan alami akibat hambatan udara & induksi)
      3 = Traksi 50% (daya 50% -> kecepatan keseimbangan ~75% vMax, hemat energi)
      5 = Traksi 100% (daya penuh -> mencapai vMax)
     Mode tambahan:
     - trip.mode === 'ato': ATC/ATO Otomatis penuh (mengikuti segmen, cuaca, & berhenti presisi di stasiun)
     - trip.mode === 'afb': Kendali Kecepatan Target AFB (menahan kecepatan presisi di trip.targetKmh)
     - trip.mode === 'manual': Kendali manual langsung sesuai posisi tuas (notch) */
  function langkah(S, dtSimDetik, cuaca) {
    var trip = S.trip;
    if (!trip || !trip.aktif) return { selesai: false };
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var rawat = S.rawat;

    var sisaKm = Math.max(0, trip.rute.km - trip.jarakKm);
    var seg = (g.MAG_RUTE && g.MAG_RUTE.segmenDi) ? g.MAG_RUTE.segmenDi(trip.rute, trip.jarakKm) : { nama: 'Jalur Utama', batasV: armada.vMax, gradien: 0, terowongan: false };
    var batasJalur = hitungBatasJalur(armada, cuaca, rawat, seg);
    var batasPanduan = batasPendekatan(sisaKm, batasJalur);
    trip.segmenAktif = seg;
    trip.batasAman = batasJalur;
    trip.batasPanduan = Math.round(batasPanduan);

    // Kompatibilitas flag ato lama
    if (!trip.mode) trip.mode = trip.ato ? 'ato' : 'manual';
    trip.ato = (trip.mode === 'ato');

    var dayaFraksi = 0; // 0 .. 1
    var remFraksi = 0;  // 0 .. 1
    var remDarurat = false;

    if (trip.mode === 'ato') {
      var targetAto = Math.max(0, Math.min(batasJalur - 2, batasPanduan - 2));
      if (sisaKm < 0.22) targetAto = 0;
      var diffA = targetAto - trip.vKmh;
      if (sisaKm < 0.06 && trip.vKmh < 12) { remFraksi = 0.75; trip.notch = -4; }
      else if (diffA > 22) { dayaFraksi = 1.0; trip.notch = 5; }
      else if (diffA > 4) { dayaFraksi = Math.max(0.25, Math.min(1.0, diffA / 22)); trip.notch = dayaFraksi > 0.7 ? 5 : 3; }
      else if (diffA > -4) {
        // Tahan kecepatan stabil tepat di target
        var uT = Math.min(1, trip.vKmh / Math.max(1, armada.vMax));
        dayaFraksi = Math.min(1.0, uT * (0.14 + 0.22 * uT + 0.64 * uT * uT) * ((cuaca && cuaca.dragMult) || 1.0));
        trip.notch = dayaFraksi > 0.65 ? 5 : 3;
      } else if (diffA > -24) { remFraksi = Math.min(0.65, Math.abs(diffA) / 36); trip.notch = -2; }
      else { remFraksi = 1.0; trip.notch = -4; }
    } else if (trip.mode === 'afb') {
      // AFB / Cruise Control: jaga kecepatan persis di trip.targetKmh yang dipilih masinis!
      var tgt = Math.max(0, Math.min(armada.vMax, trip.targetKmh || 0));
      var diffT = tgt - trip.vKmh;
      if (tgt <= 0 && trip.vKmh > 0.5) {
        remFraksi = 0.7; trip.notch = -2;
      } else if (diffT > 12) {
        dayaFraksi = 1.0; trip.notch = 5;
      } else if (diffT > 1.5) {
        dayaFraksi = Math.max(0.20, Math.min(1.0, diffT / 15 + 0.35)); trip.notch = dayaFraksi > 0.7 ? 5 : 3;
      } else if (diffT >= -2.0) {
        // Keseimbangan daya tepat agar jarum kecepatan tenang di target
        var uAfb = Math.min(1, trip.vKmh / Math.max(1, armada.vMax));
        dayaFraksi = Math.min(1.0, uAfb * (0.14 + 0.22 * uAfb + 0.64 * uAfb * uAfb) * ((cuaca && cuaca.dragMult) || 1.0));
        trip.notch = dayaFraksi > 0.65 ? 5 : 3;
      } else if (diffT > -20) {
        remFraksi = Math.min(0.6, Math.abs(diffT) / 32); trip.notch = -2;
      } else {
        remFraksi = 1.0; trip.notch = -4;
      }
    } else {
      // Mode Manual Murni: setiap posisi tuas punya respons daya & keseimbangan kecepatan nyata!
      var n = trip.notch;
      if (n === -5) { remDarurat = true; }
      else if (n <= -4) { remFraksi = 1.0; }
      else if (n < 0) { remFraksi = 0.55; }
      else if (n === 0) { dayaFraksi = 0; remFraksi = 0; } // Netral murni
      else if (n <= 3) { dayaFraksi = 0.50; }              // Traksi 50% -> keseimbangan ~75% vMax
      else { dayaFraksi = 1.0; }                           // Traksi 100% -> vMax penuh
    }

    // 2. Hukum Fisika Daya P = F·v vs Hambatan Davis (c0 + c1·v + c2·v²)
    var vMs = trip.vKmh / 3.6;
    var vMaxMs = armada.vMax / 3.6;
    var u = Math.min(1.15, vMs / Math.max(1, vMaxMs));
    var aBase = armada.accel * 0.46; // skala gaya hambat sehingga daya 100% seimbang tepat di u = 1.0 (vMax)
    var dragCuaca = (cuaca && cuaca.dragMult) || 1.0;
    var aDrag = (vMs > 0.1) ? aBase * (0.14 + 0.22 * u + 0.64 * u * u) * dragCuaca : 0;
    var aGrade = (seg.gradien || 0) * 9.81; // tanjakan (+) menghambat, turunan (-) membantu

    var aMs2 = 0;
    var regenAktif = false;
    if (remDarurat) {
      aMs2 = -armada.brakeRegen * 1.7 - aDrag;
      trip.nyaman = Math.max(10, trip.nyaman - 5.0 * dtSimDetik);
      trip.jumlahEB = (trip.jumlahEB || 0) + 1;
    } else if (remFraksi > 0) {
      aMs2 = -armada.brakeRegen * remFraksi - aDrag - aGrade;
      regenAktif = vMs > 3.5;
    } else if (dayaFraksi > 0) {
      // Traksi dibatasi adhesi di kecepatan rendah dan dibatasi daya (P/v) di kecepatan tinggi!
      var aAdhesi = armada.accel * dayaFraksi;
      var aDaya = (aBase * dayaFraksi) / Math.max(0.28, u);
      var aTrac = Math.min(aAdhesi, aDaya);
      aMs2 = aTrac - aDrag - aGrade;
    } else {
      // Netral: tidak ada traksi, kereta melambat alami dan nyata!
      aMs2 = -aDrag - aGrade;
    }

    var vBaruMs = Math.max(0, Math.min(vMaxMs * 1.02, vMs + aMs2 * dtSimDetik));
    var dv = Math.abs(vBaruMs - vMs);
    trip.vKmh = vBaruMs * 3.6;
    trip.accelMs2 = aMs2;
    trip.regenAktif = regenAktif;

    // 3. Jarak tempuh
    var dKm = (vBaruMs * dtSimDetik) / 1000;
    if (dKm > sisaKm) dKm = sisaKm;
    trip.jarakKm += dKm;

    // 4. Konsumsi listrik (kWh) & regenerasi energi kinetik nyata (½ m Δv²)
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

    // 5. Suhu koil magnet / sistem traksi
    var targetSuhu = 35 + dayaFraksi * 28 + u * 14 + (rawat.magnet < 60 ? 18 : 0);
    if (cuaca && cuaca.suhu > 34) targetSuhu += 5;
    if (cuaca && cuaca.suhu < 5) targetSuhu -= 6;
    rawat.suhuKoil += (targetSuhu - rawat.suhuKoil) * Math.min(1, dtSimDetik * 0.022);
    rawat.suhuKoil = Math.max(22, Math.min(104, rawat.suhuKoil));

    // 6. Keausan rel/guideway & koil magnet
    var stress = trip.vKmh > batasJalur + 8 ? 2.5 : 1.0;
    rawat.rel = Math.max(0, rawat.rel - dKm * 0.0042 * armada.ausRelMult * stress);
    rawat.magnet = Math.max(0, rawat.magnet - dKm * 0.0056 * armada.ausMagnetMult * stress);

    // 7. Kenyamanan penumpang (cek overspeed terhadap batas segmen/cuaca)
    if (trip.vKmh > batasJalur + 8) {
      trip.nyaman = Math.max(15, trip.nyaman - 1.5 * dtSimDetik);
      trip.overspeedDetik += dtSimDetik;
    } else if (dv > 1.3 * dtSimDetik && !remDarurat) {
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

    // 9. Deteksi kedatangan & Proteksi Stasiun ATP (tidak boleh menabrak stasiun di 300 km/j!)
    var sisaBaru = Math.max(0, trip.rute.km - trip.jarakKm);
    var selesai = false;
    if (sisaBaru <= 0.06 && trip.vKmh <= 42) {
      selesai = true;
      trip.masukStasiunKmh = Math.round(trip.vKmh);
    } else if (sisaBaru <= 0.008) {
      // Intervensi Rem Darurat ATP Stasiun karena masinis lupa mengerem!
      selesai = true;
      trip.atpIntervensi = true;
      trip.masukStasiunKmh = Math.round(trip.vKmh);
      trip.nyaman = Math.max(15, trip.nyaman - 35);
    }
    return { selesai: selesai, sisaKm: sisaBaru, dKm: dKm };
  }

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

    var dendaAtpRp = trip.atpIntervensi ? (S.karier.tahap === 0 ? 350000 : 12000000) : 0;
    var bonusOtpRp = 0;
    var dendaTelatRp = 0;
    var penghasilanBersih = 0;
    var modeKaryawan = S.karier.tahap === 0;

    if (modeKaryawan) {
      var gajiPokok = Math.round(350000 + trip.rute.km * 4000);
      var bonusHemat = persenRegen >= 12 ? Math.round(gajiPokok * 0.12) : 0;
      bonusOtpRp = (tepatWaktu && !trip.atpIntervensi ? Math.round(gajiPokok * 0.22) : 0) + bonusHemat;
      dendaTelatRp = telatMenit > 0 ? Math.min(Math.round(gajiPokok * 0.25), telatMenit * 25000) : 0;
      penghasilanBersih = Math.max(100000, gajiPokok + bonusOtpRp - dendaTelatRp - dendaAtpRp);
    } else {
      bonusOtpRp = (tepatWaktu && !trip.atpIntervensi) ? Math.round(trip.penumpang.pendapatanTiketRp * 0.05) : 0;
      dendaTelatRp = telatMenit > 0 ? Math.min(Math.round(trip.penumpang.pendapatanTiketRp * 0.25), telatMenit * 450000) : 0;
      penghasilanBersih = trip.penumpang.pendapatanTiketRp + bonusOtpRp - biayaListrikRp - biayaRawatRp - biayaTrackRp - biayaKruRp - sewaArmadaRp - dendaTelatRp - dendaAtpRp;
    }

    S.uang.bankRp = Math.round((S.uang.bankRp || 0) + penghasilanBersih);
    g.MAG_UANG.catatRiwayat(S, (modeKaryawan ? 'Gaji Dinas ' : 'Operasional ') + trip.rute.dari.kota + ' → ' + trip.rute.ke.kota, penghasilanBersih);

    var nBase = trip.nyaman - (telatMenit * 2.2) - ((trip.jumlahEB || 0) * 6);
    var puasEko = Math.max(15, Math.min(100, Math.round(nBase + 8)));
    var puasBis = Math.max(10, Math.min(100, Math.round(nBase)));
    var puasEks = Math.max(5, Math.min(100, Math.round(nBase - 6)));

    S.statistik.tripTotal += 1;
    if (tepatWaktu && !trip.atpIntervensi) S.statistik.tripTepat += 1;
    S.statistik.otpRata = Math.round((S.statistik.tripTepat / S.statistik.tripTotal) * 100);
    S.statistik.totalKm += Math.round(trip.rute.km);
    S.statistik.totalPenumpang += trip.penumpang.total;
    S.statistik.totalKwh += Math.round(kwhBersih);
    S.statistik.totalKwhRegen += Math.round(trip.kwhRegen);
    var deltaRep = (tepatWaktu ? 2.2 : -Math.min(6, telatMenit * 0.5)) + (puasEks >= 75 ? 1.4 : -1.8) - (trip.atpIntervensi ? 6 : 0);
    S.statistik.reputasi = Math.max(20, Math.min(100, Math.round((S.statistik.reputasi + deltaRep) * 10) / 10));

    S.posisi = trip.rute.ke;
    if (S.negaraDikunjungi.indexOf(trip.rute.ke.neg) === -1) S.negaraDikunjungi.push(trip.rute.ke.neg);

    var hasil = {
      modeKaryawan: modeKaryawan,
      atpIntervensi: !!trip.atpIntervensi,
      masukStasiunKmh: trip.masukStasiunKmh || 0,
      dendaAtpRp: dendaAtpRp,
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
    hitungBatasJalur: hitungBatasJalur,
    batasPendekatan: batasPendekatan,
    langkah: langkah,
    selesaikanPerjalanan: selesaikanPerjalanan
  };
})(typeof window !== 'undefined' ? window : globalThis);
