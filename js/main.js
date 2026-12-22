/* main.js — Controller utama, state, loop simulasi, HUD, & seluruh modal interaktif The Maglev */
(function (g) {
  'use strict';

  var S = null; // State permainan aktif
  var LAST_NOW = Date.now();
  var LAST_UI_TS = 0;
  var LAST_SAVE_TS = 0;
  var WAKE_LOCK = null;
  var BASE_SIM_MULT = 56; // 1× baru = 4× lama (4 * 14 = 56 detik simulasi per 1 detik nyata)
  var TOAST_TIMER = null;
  var BORDER_TIMER = null;
  var setupState = { nama: 'Masinis', kotaId: '', bankId: 'bca' };

  function $(id) { return document.getElementById(id); }

  /* Jaga layar HP tetap menyala selama bermain (Screen Wake Lock API) */
  function mintaWakeLock() {
    try {
      if (navigator.wakeLock && navigator.wakeLock.request && document.visibilityState === 'visible') {
        navigator.wakeLock.request('screen').then(function (wl) {
          WAKE_LOCK = wl;
          wl.addEventListener('release', function () { WAKE_LOCK = null; });
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function defaultState(opts) {
    var o = opts || {};
    var awalStasiun = g.MAG_RUTE.cariStasiun(o.kotaId || 'jakarta') || g.MAG_RUTE.stasiunPopuler()[0];
    var hariMulai = (g.KK_KAL && g.KK_KAL.dn) ? g.KK_KAL.dn(2026, 1, 5) : 20458;
    return {
      versi: 7,
      pemain: { nama: (o.nama || 'Masinis').trim() || 'Masinis' },
      posisi: awalStasiun,
      negaraDikunjungi: [awalStasiun.neg],
      waktu: { hari: hariMulai, menit: 420, skala: 1 }, // 07:00
      uang: {
        bankId: o.bankId || 'bca',
        bankRp: 15000000, // Modal awal realistis tabungan pribadi masinis (Rp15jt)
        valas: {},
        pinjaman: [],
        riwayat: [{ hari: hariMulai, ket: 'Tabungan Awal Masinis', jumlah: 15000000 }]
      },
      armadaAktif: 'hsr_e250',
      sertifikasi: ['hsr_e250'],
      armadaMilik: [],
      rawat: { rel: 98, magnet: 98, suhuKoil: 36 },
      tarifMult: 1.0,
      lastActiveTs: Date.now(),
      karier: { tahap: 0, ruteAI: [] },
      statistik: {
        tripTotal: 0, tripTepat: 0, otpRata: 100, reputasi: 82,
        totalKm: 0, totalPenumpang: 0, totalKwh: 0, totalKwhRegen: 0
      },
      trip: null
    };
  }

  /* Migrasi otomatis save lama (v1/v2/v3) agar langsung ikut aturan v4 tanpa perlu hapus manual */
  function migrasiSave(loaded) {
    if (!loaded || !loaded.posisi || !loaded.uang) return null;
    var catatan = [];
    var freshPos = g.MAG_RUTE.cariStasiun(loaded.posisi.id);
    if (freshPos) loaded.posisi = freshPos;

    if (!loaded.waktu) loaded.waktu = { hari: g.KK_KAL.dn(2026, 1, 5), menit: 420, skala: 1 };
    loaded.waktu.skala = 1; // kecepatan tunggal natural

    if (!loaded.karier) loaded.karier = { tahap: 0, ruteAI: [] };
    if (!loaded.rawat) loaded.rawat = { rel: 98, magnet: 98, suhuKoil: 36 };
    if (!loaded.statistik) loaded.statistik = { tripTotal: 0, tripTepat: 0, otpRata: 100, reputasi: 82, totalKm: 0, totalPenumpang: 0, totalKwh: 0, totalKwhRegen: 0 };
    if (!Array.isArray(loaded.sertifikasi) || !loaded.sertifikasi.length) {
      loaded.sertifikasi = ['hsr_e250'];
      if (Array.isArray(loaded.armadaMilik)) loaded.armadaMilik.forEach(function (id) { if (loaded.sertifikasi.indexOf(id) < 0) loaded.sertifikasi.push(id); });
    }
    if (!Array.isArray(loaded.armadaMilik)) loaded.armadaMilik = [];
    if (!loaded.armadaAktif) loaded.armadaAktif = 'hsr_e250';
    if (!Array.isArray(loaded.negaraDikunjungi)) loaded.negaraDikunjungi = [loaded.posisi.neg];

    // Cek trip aktif lama: batalkan jika rute melintasi laut jauh & pastikan mode manual (tanpa autopilot)
    if (loaded.trip && loaded.trip.aktif && loaded.trip.rute) {
      var a = g.MAG_RUTE.cariStasiun(loaded.trip.rute.dari && loaded.trip.rute.dari.id || loaded.posisi.id);
      var b = g.MAG_RUTE.cariStasiun(loaded.trip.rute.ke && loaded.trip.rute.ke.id);
      var armada = g.MAG_ARMADA.cari(loaded.armadaAktif);
      if (!a || !b || !g.MAG_RUTE.bisaNaikKereta(a, b)) {
        loaded.trip = null;
        catatan.push('Rute lintas laut lama dibatalkan otomatis');
      } else {
        var rBaru = g.MAG_RUTE.buatRute(a, b, armada);
        if (rBaru) loaded.trip.rute = rBaru;
        if (loaded.trip.mode === 'ato') loaded.trip.mode = 'manual';
        loaded.trip.ato = false;
        if (loaded.trip.arah !== -1 && loaded.trip.arah !== 1) loaded.trip.arah = 1;
      }
    }

    // Koreksi modal awal v1 (Rp500jt) yang tidak realistis saat masih Masinis
    var verLama = loaded.versi || 1;
    if (verLama < 4 && loaded.karier.tahap === 0 && loaded.statistik.tripTotal < 5 && loaded.uang.bankRp >= 200000000 && (!loaded.uang.pinjaman || !loaded.uang.pinjaman.length)) {
      loaded.uang.bankRp = 15000000;
      loaded.uang.riwayat = loaded.uang.riwayat || [];
      loaded.uang.riwayat.unshift({ hari: loaded.waktu.hari, ket: 'Penyesuaian saldo realistis Masinis', jumlah: 0 });
      catatan.push('saldo disesuaikan ke standar Masinis');
    }

    loaded.versi = 7;
    if (!loaded.lastActiveTs) loaded.lastActiveTs = Date.now();
    return { state: loaded, catatan: catatan };
  }

  function showToast(pesan, dur) {
    var el = $('toast');
    if (!el) return;
    el.textContent = pesan;
    el.hidden = false;
    clearTimeout(TOAST_TIMER);
    TOAST_TIMER = setTimeout(function () { el.hidden = true; }, dur || 3400);
  }

  function showBorderBanner(judul, sub, flag) {
    var el = $('border-banner');
    if (!el) return;
    el.innerHTML = '<span class="bb-flag">' + flag + '</span><div class="bb-body"><b>' + judul + '</b><small>' + sub + '</small></div>';
    el.hidden = false;
    if (g.MAG_SUARA) g.MAG_SUARA.belPerbatasan();
    clearTimeout(BORDER_TIMER);
    BORDER_TIMER = setTimeout(function () { el.hidden = true; }, 6500);
  }

  function formatJam(menit) {
    var totalDetik = ((Math.floor((menit || 0) * 60) % 86400) + 86400) % 86400;
    var hh = Math.floor(totalDetik / 3600);
    var mm = Math.floor((totalDetik % 3600) / 60);
    var ss = totalDetik % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function formatTanggal(hari) {
    var t = (g.KK_KAL && g.KK_KAL.tgl) ? g.KK_KAL.tgl(hari) : { y: 2026, m: 1, d: 5, dow: 1 };
    var bln = (g.KK_NYATA && g.KK_NYATA.namaBulan) ? g.KK_NYATA.namaBulan[t.m - 1] : String(t.m);
    var hr = (g.KK_NYATA && g.KK_NYATA.hariSingkat) ? g.KK_NYATA.hariSingkat[t.dow] : '';
    return (hr ? hr + ', ' : '') + t.d + ' ' + bln + ' ' + t.y;
  }

  function getEnvNow() {
    var st = S ? S.posisi : null;
    var lat = st ? st.lat : -6.2, lon = st ? st.lon : 106.8, neg = st ? st.neg : 'id';
    var medan = st ? st.medan : 'kota';
    var hari = S ? S.waktu.hari : 20458;
    var menit = S ? S.waktu.menit : 420;
    if (S && S.trip && S.trip.aktif) {
      var pos = g.MAG_RUTE.posisiDiRute(S.trip.rute, S.trip.jarakKm / Math.max(0.1, S.trip.rute.km));
      lat = pos.lat; lon = pos.lon; neg = pos.neg; medan = S.trip.rute.medan;
    }
    var tz = g.KK_LN ? g.KK_LN.zonaWaktu(hari, lon, neg, st && st.prov) : 7;
    var tzLbl = g.KK_LN ? g.KK_LN.labelZonaWaktu(hari, lon, neg, st && st.prov) : 'WIB';
    var mat = g.MAG_CUACA.matahari(hari, menit, lat, lon, tz);
    var cuaca = g.MAG_CUACA.hitungCuaca(hari, menit, lat, lon, medan);
    return { lat: lat, lon: lon, neg: neg, tz: tz, tzLbl: tzLbl, mat: mat, cuaca: cuaca };
  }

  function updateHUD(env) {
    if (!S) return;
    var neg = env.neg;
    var flag = g.KK_LN.benderaNegara(neg);
    var namaNeg = g.KK_LN.namaNegara(neg);
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var kInfo = g.MAG_KARIER.infoTahap(S.karier.tahap);

    $('h-flag').textContent = flag;
    if (S.trip && S.trip.aktif) {
      $('h-lokasi').textContent = S.trip.rute.dari.kota + ' → ' + S.trip.rute.ke.kota;
      $('h-sub').textContent = armada.kode + ' · ' + namaNeg + ' · 👥 ' + S.trip.penumpang.total + ' (EKO ' + S.trip.penumpang.eko + ' / BIS ' + S.trip.penumpang.bis + ' / EKS ' + S.trip.penumpang.eks + ')';
    } else {
      $('h-lokasi').textContent = S.posisi.nama + ' (' + namaNeg + ')';
      $('h-sub').textContent = 'Pop. ' + Math.round((S.posisi.pop || 0) / 1000).toLocaleString('id-ID') + 'rb · ' + (S.posisi.ibadah ? '🕌 ' + S.posisi.ibadah : S.posisi.prov || namaNeg);
    }

    $('h-jam').textContent = formatJam(S.waktu.menit);
    $('h-tz').textContent = env.tzLbl;
    $('h-cuaca').textContent = formatTanggal(S.waktu.hari) + ' · ' + env.cuaca.ikon + ' ' + env.cuaca.suhu + '°C · ' + env.cuaca.musim;

    $('h-saldo').textContent = g.MAG_UANG.formatLokal(S.uang.bankRp, neg);
    $('h-otp').textContent = S.statistik.otpRata + '%';
    $('h-karier').textContent = kInfo.ikon + ' ' + kInfo.nama;

    // Strip rute & jarak peron / peringatan overshoot
    var strip = $('rute-strip');
    if (S.trip && S.trip.aktif) {
      strip.hidden = false;
      var t = S.trip;
      var pct = Math.max(0, Math.min(100, (t.jarakKm / Math.max(0.1, t.rute.km)) * 100));
      var selisih = t.rute.km - t.jarakKm;
      $('rs-judul').textContent = t.rute.dari.bendera + ' ' + t.rute.dari.kota + ' → ' + t.rute.ke.bendera + ' ' + t.rute.ke.kota;
      if (t.lewatPeron) {
        $('rs-km').textContent = 'LEWAT +' + (t.jarakLewatMeter || Math.round(Math.abs(selisih) * 1000)) + ' m';
      } else if (t.diZonaPeron) {
        $('rs-km').textContent = 'DI PERON (' + Math.round(selisih * 1000) + ' m)';
      } else {
        $('rs-km').textContent = 'Sisa ' + selisih.toFixed(1) + ' / ' + t.rute.km + ' km';
      }
      var zonaEl = $('rs-zona');
      if (zonaEl) {
        var seg = t.segmenAktif || { nama: 'Jalur Utama', batasV: armada.vMax };
        if (t.lewatPeron) {
          zonaEl.style.color = '#fb7185';
          zonaEl.textContent = '⚠️ MELEWATI PERON! Rem hingga 0 km/j, pilih Arah: Mundur, lalu kembali ke peron!';
        } else if (t.diZonaPeron) {
          zonaEl.style.color = '#34d399';
          zonaEl.textContent = '✅ DI ZONA PERON! Rem sampai 0 km/j untuk berhenti & membuka pintu penumpang.';
        } else if (selisih <= Math.max(4, (t.jarakRemKm || 0) * 1.35) && t.vKmh > 25) {
          zonaEl.style.color = '#fbbf24';
          zonaEl.textContent = '⚠️ MULAI REM SEKARANG · Sisa ' + selisih.toFixed(1) + ' km · Jarak rem ~' + (t.jarakRemKm || 0).toFixed(1) + ' km';
        } else {
          zonaEl.style.color = '#fde68a';
          zonaEl.textContent = (seg.terowongan ? '🚇 ' : '🛤️ ') + seg.nama + ' · Batas ' + (t.batasAman || seg.batasV) + ' km/j';
        }
      }
      $('rs-fill').style.width = pct.toFixed(1) + '%';
      var bm = $('rs-border');
      if (t.rute.lintasNegara) { bm.hidden = false; bm.style.left = (t.rute.batasFraksi * 100) + '%'; }
      else bm.hidden = true;

      var jadwalSisa = t.rute.menitJadwal - t.waktuTempuhMenit;
      var otpCls = jadwalSisa >= -2 ? 'ok' : jadwalSisa >= -8 ? 'warn' : 'bad';
      $('rs-eta').className = otpCls;
      $('rs-eta').textContent = 'Jadwal: ' + Math.round(t.waktuTempuhMenit) + '/' + t.rute.menitJadwal + ' mnt';
      $('rs-kwh').textContent = 'Listrik: ' + Math.round(t.kwhPakai - t.kwhRegen) + ' kWh (Hemat Rem +' + Math.round(t.kwhRegen) + ')';
    } else {
      strip.hidden = true;
    }

    // Status kanan (Rel / Magnet / Suhu)
    var rCls = S.rawat.rel < 40 ? 'bad' : S.rawat.rel < 70 ? 'warn' : '';
    var mCls = S.rawat.magnet < 35 ? 'bad' : S.rawat.magnet < 65 ? 'warn' : '';
    var sCls = S.rawat.suhuKoil > 90 ? 'bad' : S.rawat.suhuKoil > 78 ? 'warn' : '';
    $('st-rel').className = 'chip-stat ' + rCls; $('st-rel-v').textContent = Math.round(S.rawat.rel) + '%';
    $('st-mag').className = 'chip-stat ' + mCls; $('st-mag-v').textContent = Math.round(S.rawat.magnet) + '%';
    $('st-suhu').className = 'chip-stat ' + sCls; $('st-suhu-v').textContent = Math.round(S.rawat.suhuKoil) + '°C';

    // Speedometer & Telemetri
    var v = S.trip ? Math.round(S.trip.vKmh) : 0;
    $('sp-v').textContent = (S.trip && S.trip.arah === -1 && v > 0 ? '-' : '') + v;
    $('sp-bar').style.width = Math.min(100, (v / Math.max(100, armada.vMax)) * 100) + '%';
    $('sp-batas').textContent = (S.trip ? S.trip.batasAman : Math.round(armada.vMax * env.cuaca.batasVMult)) + ' km/j';
    $('sp-mw').textContent = S.trip ? (S.trip.dayaMw < 0 ? 'Regen ' + S.trip.dayaMw.toFixed(1) : S.trip.dayaMw.toFixed(1)) + ' MW' : '0.0 MW';
    $('sp-nyaman').textContent = (S.trip ? Math.round(S.trip.nyaman) : 100) + '%';
    $('sp-rem').textContent = S.trip ? (S.trip.jarakRemKm || 0).toFixed(1) + ' km' : '0.0 km';
    $('sp-seri').textContent = armada.kode;

    // Highlight 10-tombol Master Controller (Darurat, Rem 3..1, Netral, Traksi 20%..100%)
    var notchAktif = S.trip ? (S.trip.notch || 0) : 0;
    var modeKendali = (S.trip && S.trip.mode === 'afb') ? 'afb' : 'manual';
    var mappedBtn = notchAktif <= -5 ? -5 : notchAktif <= -3 ? -3 : notchAktif === -2 ? -2 : notchAktif === -1 ? -1 : Math.max(0, Math.min(5, notchAktif));
    document.querySelectorAll('.notch-btn').forEach(function (btn) {
      var val = parseInt(btn.dataset.notch, 10);
      btn.classList.remove('aktif', 'rem', 'eb', 'netral', 'daya');
      if (val === mappedBtn) {
        btn.classList.add('aktif');
        if (val === -5) btn.classList.add('eb');
        else if (val < 0) btn.classList.add('rem');
        else if (val === 0) btn.classList.add('netral');
        else btn.classList.add('daya');
      }
    });

    var skEl = $('status-kendali');
    if (skEl) {
      if (!S.trip || !S.trip.aktif) {
        skEl.textContent = S.posisi.nama + ' (' + (S.posisi.koridorNama || S.posisi.namaNeg) + ') · Tekan "Pilih Rute" untuk mulai bertugas';
      } else if (S.trip.lewatPeron) {
        skEl.textContent = '⚠️ Terlewat +' + S.trip.jarakLewatMeter + ' m! Rem hingga 0 km/j → tekan "Arah: Mundur" → kembali ke peron';
      } else if (S.trip.diZonaPeron) {
        skEl.textContent = '✅ Di zona peron! Rem sampai 0 km/j untuk berhenti & menurunkan penumpang';
      } else if (S.trip.arah === -1) {
        skEl.textContent = '◀ Mode MUNDUR (maks 40 km/j) · Kembalikan kereta ke titik henti peron';
      } else if (modeKendali === 'afb') {
        skEl.textContent = 'Kruis AFB ' + Math.round(S.trip.targetKmh || 0) + ' km/j · Masinis tetap wajib mengerem sendiri saat mendekati stasiun!';
      } else {
        var aksiMan = notchAktif <= -5 ? 'Rem Darurat' : notchAktif < 0 ? 'Rem ' + Math.abs(notchAktif) + ' (Mengisi ulang listrik)' : notchAktif === 0 ? 'Netral (0 MW — melambat alami)' : 'Traksi ' + (notchAktif * 20) + '%';
        skEl.textContent = 'Kendali Manual · ' + aksiMan + ' · Batas jalur ' + (S.trip.batasAman || armada.vMax) + ' km/j';
      }
    }

    var arahBtn = $('btn-arah');
    if (arahBtn) {
      var mundur = !!(S.trip && S.trip.arah === -1);
      arahBtn.textContent = mundur ? 'Arah: Mundur' : 'Arah: Maju';
      arahBtn.classList.toggle('aktif', mundur);
    }
    var afbBtn = $('btn-afb-info');
    if (afbBtn) {
      var tKmh = (S.trip && typeof S.trip.targetKmh === 'number') ? S.trip.targetKmh : Math.round(armada.vMax * 0.7 / 20) * 20;
      afbBtn.textContent = 'Kruis ' + tKmh + ' km/j';
      afbBtn.classList.toggle('aktif', modeKendali === 'afb');
    }
    $('btn-berangkat').hidden = !!(S.trip && S.trip.aktif);
  }

  /* Tick simulasi berbasis Date.now() agar kebal sleep/throttle & tetap jalan saat tidak disentuh */
  function stepSim(dtReal) {
    if (!S) return;
    S.waktu.skala = 1;
    var env = getEnvNow();
    if (S.trip && S.trip.aktif) {
      var totalSim = Math.min(36000, dtReal * BASE_SIM_MULT); // kecepatan tunggal natural (~1 menit game/detik)
      var rem = totalSim;
      var selesai = false;
      var posAwal, posAkhir, res;
      while (rem > 0 && S.trip && S.trip.aktif) {
        var chunk = Math.min(2.0, rem);
        posAwal = g.MAG_RUTE.posisiDiRute(S.trip.rute, S.trip.jarakKm / Math.max(0.1, S.trip.rute.km));
        res = g.MAG_FISIKA.langkah(S, chunk, env.cuaca);
        posAkhir = g.MAG_RUTE.posisiDiRute(S.trip.rute, S.trip.jarakKm / Math.max(0.1, S.trip.rute.km));
        rem -= chunk;

        if (!posAwal.dekatBatas && posAkhir.dekatBatas && !S.trip.notifDekatBatas) {
          S.trip.notifDekatBatas = true;
          showBorderBanner(
            'Mendekati Perbatasan ' + S.trip.rute.ke.namaNeg,
            S.trip.rute.posNama + ' · Sistem listrik: ' + (S.trip.rute.sistemListrikB || '25 kV AC'),
            S.trip.rute.ke.bendera
          );
        }
        if (!posAwal.lewatBatas && posAkhir.lewatBatas && !S.trip.notifLewatBatas) {
          S.trip.notifLewatBatas = true;
          var mInfo = g.KK_LN.infoMataUang(S.trip.rute.ke.neg);
          var trf = g.KK_LN.tarifListrikKwhRp(S.trip.rute.ke.neg);
          showBorderBanner(
            'Selamat Datang di ' + S.trip.rute.ke.namaNeg + '!',
            'Mata uang: ' + mInfo.mata + ' (' + mInfo.simbol + ') · Listrik: ' + g.MAG_UANG.formatRp(trf) + '/kWh · ' + (S.trip.rute.sistemListrikB || ''),
            S.trip.rute.ke.bendera
          );
        }
        if (res.selesai) { selesai = true; break; }
      }

      if (g.MAG_SUARA && S.trip) g.MAG_SUARA.update(S.trip.vKmh, S.trip.regenAktif, true);

      if (selesai && S.trip) {
        var tahapLama = S.karier.tahap;
        var hasil = g.MAG_FISIKA.selesaikanPerjalanan(S);
        var labaAI = g.MAG_KARIER.prosesRuteAI(S);
        if (g.MAG_SUARA) { g.MAG_SUARA.update(0, false, false); g.MAG_SUARA.belStasiun(); }
        g.MAG_SIMPAN.simpan(1, S);
        tampilRingkasanTiba(hasil, labaAI, S.karier.tahap > tahapLama ? S.karier.tahap : -1);
      }
    } else {
      // Saat menunggu di stasiun, jam dunia ikut memakai skala yang sama (terasa jelas beda 1× vs 2×!)
      S.waktu.menit += dtReal * (BASE_SIM_MULT / 60) * S.waktu.skala;
      while (S.waktu.menit >= 1440) {
        S.waktu.menit -= 1440;
        S.waktu.hari += 1;
        if (g.MAG_UANG) g.MAG_UANG.bayarCicilanHarian(S);
      }
      if (g.MAG_SUARA) g.MAG_SUARA.update(0, false, false);
    }

    var now = Date.now();
    S.lastActiveTs = now;
    if (now - LAST_SAVE_TS > 2500) {
      LAST_SAVE_TS = now;
      try { g.MAG_SIMPAN.simpan(1, S); } catch (e) {}
    }
  }

  /* Main loop tahan error (tidak pernah mati diam-diam) */
  function loop(ts) {
    try {
      var now = Date.now();
      var dtReal = Math.max(0, Math.min(600, (now - LAST_NOW) / 1000));
      LAST_NOW = now;

      if (S) stepSim(dtReal);
      var env = getEnvNow();
      g.MAG_ADEGAN.render(S, env.cuaca, env.mat, Math.min(0.1, dtReal));

      if (S && now - LAST_UI_TS > 120) {
        LAST_UI_TS = now;
        updateHUD(env);
      }
    } catch (e) {
      console.error('Loop guard:', e);
    }
    requestAnimationFrame(loop);
  }

  /* ====== MULAI PERJALANAN ====== */
  function berangkatKe(keId) {
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var rute = g.MAG_RUTE.buatRute(S.posisi.id, keId, armada);
    if (!rute) { showToast('Rute tidak valid.'); return; }
    var pnp = g.MAG_UANG.generatePenumpang(S, rute, armada, S.tarifMult);
    S.trip = {
      aktif: true,
      rute: rute,
      penumpang: pnp,
      jarakKm: 0,
      vKmh: 0,
      accelMs2: 0,
      arah: 1,
      notch: 0,
      mode: 'manual',
      ato: false,
      targetKmh: Math.round((armada.vMax * 0.75) / 20) * 20,
      batasAman: armada.vMax,
      jarakRemKm: 0,
      diZonaPeron: false,
      lewatPeron: false,
      pernahLewatPeron: false,
      jarakLewatMeter: 0,
      dayaMw: 0,
      kwhPakai: 0,
      kwhRegen: 0,
      regenAktif: false,
      nyaman: 100,
      overspeedDetik: 0,
      waktuTempuhMenit: 0,
      notifDekatBatas: false,
      notifLewatBatas: false
    };
    tutupModal();
    if (g.MAG_SUARA) { g.MAG_SUARA.mulaiLoop(); g.MAG_SUARA.belStasiun(); }
    showToast('🚄 Siap di ' + rute.dari.nama + '! Pilih Traksi (20%–100%) untuk berangkat ke ' + rute.ke.kota + ' (' + rute.km + ' km).', 4500);
  }

  /* ====== MODAL HELPER ====== */
  function bukaModal(judul, html, onReady) {
    $('modal-judul').textContent = judul;
    $('modal-isi').innerHTML = html;
    $('modal-wrap').hidden = false;
    if (typeof onReady === 'function') onReady($('modal-isi'));
  }
  function tutupModal() { $('modal-wrap').hidden = true; }

  function tampilRingkasanTiba(h, labaAI, naikTahap) {
    var promHtml = '';
    if (naikTahap >= 0) {
      var ti = g.MAG_KARIER.infoTahap(naikTahap);
      promHtml = '<div class="kartu pilih"><h4>🎉 NAIK PANGKAT: ' + ti.ikon + ' ' + ti.nama + '</h4><p>' + ti.ket + '</p></div>';
    }
    if (h.pernahLewatPeron) {
      promHtml += '<div class="kartu" style="border-color:var(--rose)"><h4>⚠️ Sempat Melewati Peron</h4><p>Kereta melewati titik henti dan harus mundur ke peron. Denda operasional ' + g.MAG_UANG.formatRp(h.dendaLewatRp) + ' dan kenyamanan penumpang berkurang.</p></div>';
    } else if (h.bonusPresisiRp > 0) {
      promHtml += '<div class="kartu" style="border-color:var(--emerald)"><h4>✅ Pemberhentian Presisi di Peron</h4><p>Berhenti mulus tepat di zona peron tanpa overshoot! Bonus presisi +' + g.MAG_UANG.formatRp(h.bonusPresisiRp) + '.</p></div>';
    }
    var rincianKeu = h.modeKaryawan
      ? '<div class="baris-kv"><span>Status</span><b style="color:var(--cyan)">Karyawan (Masinis) — Listrik/Rel/Kru Ditanggung Perusahaan</b></div>' +
        '<div class="baris-kv"><span>Gaji Trip (' + h.km + ' km)</span><b>' + g.MAG_UANG.formatRp(h.penghasilanBersih - h.bonusOtpRp + h.dendaTelatRp) + '</b></div>' +
        '<div class="baris-kv"><span>Bonus OTP & Hemat Energi (' + h.persenRegen + '% regen)</span><b style="color:var(--emerald)">+' + g.MAG_UANG.formatRp(h.bonusOtpRp) + '</b></div>' +
        (h.dendaTelatRp > 0 ? '<div class="baris-kv"><span>Potongan Keterlambatan</span><b style="color:var(--rose)">-' + g.MAG_UANG.formatRp(h.dendaTelatRp) + '</b></div>' : '') +
        '<div class="baris-kv"><span>Info Biaya Perusahaan (Listrik + Rel)</span><span style="color:var(--muted)">' + g.MAG_UANG.formatRp(h.biayaListrikRp + h.biayaRawatRp) + '</span></div>'
      : '<div class="baris-kv"><span>Tiket EKO (' + h.penumpang.eko + ') · BIS (' + h.penumpang.bis + ') · EKS (' + h.penumpang.eks + ')</span><b>' + g.MAG_UANG.formatRp(h.penumpang.pendapatanTiketRp) + '</b></div>' +
        '<div class="baris-kv"><span>Bonus OTP</span><b style="color:var(--emerald)">+' + g.MAG_UANG.formatRp(h.bonusOtpRp) + '</b></div>' +
        '<div class="baris-kv"><span>Listrik Lokal (' + h.kwhBersih + ' kWh · ' + h.negKe.toUpperCase() + ')</span><b style="color:var(--rose)">-' + g.MAG_UANG.formatRp(h.biayaListrikRp) + '</b></div>' +
        '<div class="baris-kv"><span>Perawatan Rel & Magnet</span><b style="color:var(--rose)">-' + g.MAG_UANG.formatRp(h.biayaRawatRp) + '</b></div>' +
        '<div class="baris-kv"><span>Track Access Fee & Kru</span><b style="color:var(--rose)">-' + g.MAG_UANG.formatRp(h.biayaTrackRp + h.biayaKruRp) + '</b></div>' +
        (h.sewaArmadaRp > 0 ? '<div class="baris-kv"><span>Sewa Operasional Armada</span><b style="color:var(--rose)">-' + g.MAG_UANG.formatRp(h.sewaArmadaRp) + '</b></div>' : '') +
        (h.dendaTelatRp > 0 ? '<div class="baris-kv"><span>Denda Keterlambatan</span><b style="color:var(--rose)">-' + g.MAG_UANG.formatRp(h.dendaTelatRp) + '</b></div>' : '') +
        (labaAI > 0 ? '<div class="baris-kv"><span>Laba Bersih Rute AI</span><b style="color:var(--emerald)">+' + g.MAG_UANG.formatRp(labaAI) + '</b></div>' : '');

    var html = promHtml +
      '<div class="grid-3">' +
        '<div class="kartu"><span class="stat-label">Ketepatan Waktu</span><span class="stat-angka">' + (h.tepatWaktu ? '✅ Tepat' : '⚠️ +' + h.selisihMenit + 'm') + '</span><p>' + h.aktualMenit + ' / ' + h.jadwalMenit + ' menit</p></div>' +
        '<div class="kartu"><span class="stat-label">Listrik Bersih</span><span class="stat-angka">' + h.kwhBersih + ' kWh</span><p>Pakai ' + h.kwhPakai + ' · Regen +' + h.kwhRegen + ' (' + h.persenRegen + '%)</p></div>' +
        '<div class="kartu"><span class="stat-label">Kepuasan Kelas</span><span class="stat-angka">' + h.nyaman + '%</span><p>EKO ' + h.puasEko + '% · BIS ' + h.puasBis + '% · EKS ' + h.puasEks + '%</p></div>' +
      '</div>' +
      '<div class="kartu">' + rincianKeu +
        '<hr style="border-color:var(--line);width:100%">' +
        '<div class="baris-kv"><span><b>Total Masuk Rekening</b></span><b style="font-size:15px;color:' + (h.penghasilanBersih >= 0 ? 'var(--emerald)' : 'var(--rose)') + '">' + (h.penghasilanBersih >= 0 ? '+' : '') + g.MAG_UANG.formatRp(h.penghasilanBersih) + '</b></div>' +
      '</div>' +
      '<div class="grid-2">' +
        '<button class="btn-aksi netral" id="m-tiba-tutup">Lihat Stasiun</button>' +
        '<button class="btn-aksi" id="m-tiba-rute">🚄 Pilih Rute Berikutnya</button>' +
      '</div>';
    bukaModal('🏁 Tiba di ' + h.ke + '!', html, function (root) {
      root.querySelector('#m-tiba-tutup').onclick = tutupModal;
      root.querySelector('#m-tiba-rute').onclick = function () { modalRute(); };
    });
  }

  /* ====== MODAL RUTE (JARINGAN REL DARAT NYATA + PINDAH HUB DUNIA) ====== */
  function modalRute(tabAwal) {
    var tabAktif = (tabAwal === 'hub') ? 'hub' : 'rel';
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var korNama = S.posisi.koridorNama || S.posisi.namaNeg;
    var rek = g.MAG_RUTE.rekomendasiRute(S.posisi.id, armada, 14);
    var dapatUbahTarif = S.karier.tahap >= 1;

    var html =
      '<div class="tabs">' +
        '<button class="tab-btn ' + (tabAktif === 'rel' ? 'aktif' : '') + '" id="tb-rel">🚄 Rute Rel Darat (' + korNama + ')</button>' +
        '<button class="tab-btn ' + (tabAktif === 'hub' ? 'aktif' : '') + '" id="tb-hub">✈️ Pindah Pulau / Hub Dunia</button>' +
      '</div>' +
      '<div id="pane-rel"' + (tabAktif === 'rel' ? '' : ' hidden') + ' style="display:flex;flex-direction:column;gap:9px">' +
        '<div class="kartu">' +
          '<div class="baris-kv"><span>Stasiun Saat Ini</span><b>' + S.posisi.bendera + ' ' + S.posisi.nama + '</b></div>' +
          '<div class="baris-kv"><span>Jaringan Rel Tersambung</span><b style="color:var(--cyan)">' + korNama + '</b></div>' +
          '<div class="baris-kv"><span>Harga Tiket (EKO/BIS/EKS)</span><b>' + Math.round(S.tarifMult * 100) + '% ' + (dapatUbahTarif ? '' : '<span class="badge kuning">Buka di Operator Rute</span>') + '</b></div>' +
          (dapatUbahTarif ? '<input type="range" id="in-tarif-mult" min="0.7" max="1.6" step="0.05" value="' + S.tarifMult + '">' : '') +
        '</div>' +
        '<div class="search-bar"><input id="in-cari-st" class="inp" placeholder="Cari stasiun tersambung di ' + korNama + '..."></div>' +
        '<div id="hasil-rute" style="display:flex;flex-direction:column;gap:7px"></div>' +
      '</div>' +
      '<div id="pane-hub"' + (tabAktif === 'hub' ? '' : ' hidden') + ' style="display:flex;flex-direction:column;gap:9px">' +
        '<div class="kartu pilih"><p>Kereta cepat <b>tidak bisa melintasi laut lepas</b>. Untuk pindah ke pulau/benua lain (mis. Kalimantan/Borneo, Singapura/Eurasia, Jepang, Eropa), gunakan pindah hub dengan pesawat/feri di bawah ini.</p></div>' +
        '<div id="hasil-hub" style="display:flex;flex-direction:column;gap:7px"></div>' +
      '</div>';

    bukaModal('🗺️ Rute & Jaringan Kereta Cepat', html, function (root) {
      var listEl = root.querySelector('#hasil-rute');
      var hubEl = root.querySelector('#hasil-hub');
      var trInp = root.querySelector('#in-tarif-mult');
      if (trInp) trInp.oninput = function () { S.tarifMult = parseFloat(trInp.value); };

      root.querySelector('#tb-rel').onclick = function () { modalRute('rel'); };
      root.querySelector('#tb-hub').onclick = function () { modalRute('hub'); };

      function renderItems(rutes) {
        if (!rutes.length) { listEl.innerHTML = '<p style="color:var(--muted)">Tidak ada stasiun darat tersambung yang cocok.</p>'; return; }
        listEl.innerHTML = rutes.map(function (r) {
          var est = g.MAG_UANG.generatePenumpang(S, r, armada, S.tarifMult);
          var badgeNeg = r.lintasNegara ? '<span class="badge kuning">🛂 Lintas Negara</span>' : '<span class="badge hijau">Domestik</span>';
          var badgeLaut = r.lintasLaut ? ' <span class="badge">🚇 ' + (r.namaTerowongan || 'Terowongan') + '</span>' : '';
          return '<div class="rute-item">' +
            '<div class="rute-item-info">' +
              '<b>' + r.ke.bendera + ' ' + r.ke.nama + ' ' + badgeNeg + badgeLaut + '</b>' +
              '<small>' + r.km + ' km · Jadwal ' + r.menitJadwal + ' mnt · ' + (r.sistemListrikB || '') + ' · Est. ' + est.total + ' pnp · EKO ' + g.MAG_UANG.formatRp(est.hEko) + '</small>' +
            '</div>' +
            '<button class="btn-aksi" data-go="' + r.ke.id + '"' + (S.trip ? ' disabled' : '') + '>Berangkat</button>' +
          '</div>';
        }).join('');
        listEl.querySelectorAll('[data-go]').forEach(function (b) {
          b.onclick = function () { berangkatKe(b.dataset.go); };
        });
      }

      renderItems(rek);
      root.querySelector('#in-cari-st').oninput = function (e) {
        var q = e.target.value.trim();
        if (!q) { renderItems(rek); return; }
        var hasil = g.MAG_RUTE.cariFilter(q, 'all', 20, S.posisi.id)
          .filter(function (s) { return s.id !== S.posisi.id; })
          .map(function (s) { return g.MAG_RUTE.buatRute(S.posisi.id, s, armada); })
          .filter(Boolean);
        renderItems(hasil);
      };

      // Render daftar hub pulau/benua lain untuk pindah via pesawat/feri
      var semuaHub = g.MAG_RUTE.stasiunPopuler();
      var hubLain = [];
      var seenKor = {};
      semuaHub.forEach(function (s) {
        if (s.koridor === S.posisi.koridor) return;
        if (seenKor[s.koridor] && hubLain.length >= 16) return;
        seenKor[s.koridor] = 1;
        hubLain.push(s);
      });
      hubEl.innerHTML = hubLain.map(function (s) {
        var km = Math.round(g.MAG_RUTE.haversineKm(S.posisi.lat, S.posisi.lon, s.lat, s.lon));
        var biaya = Math.max(750000, Math.round(km * 1200));
        return '<div class="rute-item">' +
          '<div class="rute-item-info">' +
            '<b>' + s.bendera + ' ' + s.nama + ' — ' + s.namaNeg + '</b>' +
            '<small>Jaringan: ' + s.koridorNama + ' · Jarak udara ' + km.toLocaleString('id-ID') + ' km · Biaya pindah hub: ' + g.MAG_UANG.formatRp(biaya) + '</small>' +
          '</div>' +
          '<button class="btn-aksi kuning" data-hub="' + s.id + '" data-biaya="' + biaya + '"' + (S.trip ? ' disabled' : '') + '>✈️ Pindah</button>' +
        '</div>';
      }).join('');
      hubEl.querySelectorAll('[data-hub]').forEach(function (b) {
        b.onclick = function () {
          var biaya = parseInt(b.dataset.biaya, 10) || 0;
          if (S.uang.bankRp < biaya) return showToast('Saldo bank kurang untuk pindah hub (' + g.MAG_UANG.formatRp(biaya) + ').');
          var target = g.MAG_RUTE.cariStasiun(b.dataset.hub);
          S.uang.bankRp -= biaya;
          S.posisi = target;
          if (S.negaraDikunjungi.indexOf(target.neg) === -1) S.negaraDikunjungi.push(target.neg);
          g.MAG_UANG.catatRiwayat(S, 'Pindah Hub (Pesawat/Feri) ke ' + target.kota, -biaya);
          g.MAG_SIMPAN.simpan(1, S);
          showToast('✈️ Tiba di hub ' + target.nama + ' (' + target.koridorNama + ')!');
          modalRute('rel');
        };
      });
    });
  }

  /* ====== MODAL ARMADA & PERAWATAN ====== */
  function modalArmada() {
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var isKaryawan = S.karier.tahap === 0;
    var biayaRel = isKaryawan ? 0 : Math.round((100 - S.rawat.rel) * 650000);
    var biayaMag = isKaryawan ? 0 : Math.round((100 - S.rawat.magnet) * 950000);
    var biayaCool = (isKaryawan || S.rawat.suhuKoil <= 42) ? 0 : Math.round((S.rawat.suhuKoil - 38) * 180000);

    var html =
      '<div class="kartu pilih"><p>' +
        (isKaryawan
          ? 'ℹ️ <b>Masinis (Karyawan):</b> Anda bisa mengambil <b>Sertifikasi Masinis</b> untuk langsung mengemudikan armada perusahaan lain (termasuk CR350 & Maglev TR430). Biaya servis depo ditanggung perusahaan.'
          : 'ℹ️ <b>Operator / Perusahaan:</b> Pilih armada yang sudah tersertifikasi. Unit yang belum dibeli penuh dikenakan sewa operasional per trip.') +
      '</p></div>' +
      '<div class="grid-3">' +
        '<div class="kartu"><h4>Rel / Guideway <span class="badge">' + Math.round(S.rawat.rel) + '%</span></h4>' +
          '<div class="bar-meter ' + (S.rawat.rel < 40 ? 'bad' : S.rawat.rel < 70 ? 'warn' : '') + '"><span style="width:' + S.rawat.rel + '%"></span></div>' +
          '<button class="btn-aksi hijau" id="bt-rep-rel"' + (S.rawat.rel >= 99 ? ' disabled' : '') + '>' + (isKaryawan ? 'Jadwalkan Servis (Perusahaan)' : 'Rawat (' + g.MAG_UANG.formatRp(biayaRel) + ')') + '</button></div>' +
        '<div class="kartu"><h4>Koil Magnet <span class="badge">' + Math.round(S.rawat.magnet) + '%</span></h4>' +
          '<div class="bar-meter ' + (S.rawat.magnet < 35 ? 'bad' : S.rawat.magnet < 65 ? 'warn' : '') + '"><span style="width:' + S.rawat.magnet + '%"></span></div>' +
          '<button class="btn-aksi hijau" id="bt-rep-mag"' + (S.rawat.magnet >= 99 ? ' disabled' : '') + '>' + (isKaryawan ? 'Inspeksi Koil (Perusahaan)' : 'Servis (' + g.MAG_UANG.formatRp(biayaMag) + ')') + '</button></div>' +
        '<div class="kartu"><h4>Suhu Koil <span class="badge">' + Math.round(S.rawat.suhuKoil) + '°C</span></h4>' +
          '<div class="bar-meter ' + (S.rawat.suhuKoil > 85 ? 'bad' : S.rawat.suhuKoil > 68 ? 'warn' : '') + '"><span style="width:' + Math.min(100, S.rawat.suhuKoil) + '%"></span></div>' +
          '<button class="btn-aksi" id="bt-rep-cool"' + (S.rawat.suhuKoil <= 42 ? ' disabled' : '') + '>' + (isKaryawan ? 'Dinginkan (Perusahaan)' : 'Dinginkan (' + g.MAG_UANG.formatRp(biayaCool) + ')') + '</button></div>' +
      '</div>' +
      '<h4 style="margin:4px 0 0">Katalog Armada HSR & Maglev (Pilih / Sertifikasi / Beli)</h4>' +
      '<div class="grid-auto">' + g.MAG_ARMADA.DAFTAR.map(function (a) {
        var punyaSert = (S.sertifikasi || []).indexOf(a.id) >= 0;
        var milik = (S.armadaMilik || []).indexOf(a.id) >= 0;
        var aktif = S.armadaAktif === a.id;
        var kurangTrip = (S.statistik.tripTotal || 0) < (a.syaratTripSertifikasi || 0);
        var sedangJalan = !!(S.trip && S.trip.aktif);
        var tombol = '';
        if (aktif) {
          tombol = '<button class="btn-aksi netral" disabled>Aktif Digunakan</button>';
        } else if (punyaSert || milik) {
          tombol = '<button class="btn-aksi hijau" data-pakai="' + a.id + '"' + (sedangJalan ? ' disabled' : '') + '>' + (sedangJalan ? 'Selesaikan Trip Dulu' : 'Gunakan Armada Ini') + '</button>';
        } else if (kurangTrip) {
          tombol = '<button class="btn-aksi netral" disabled>Butuh ' + a.syaratTripSertifikasi + ' Trip Selesai (' + S.statistik.tripTotal + '/' + a.syaratTripSertifikasi + ')</button>';
        } else {
          tombol = '<button class="btn-aksi" data-sert="' + a.id + '"' + (sedangJalan ? ' disabled' : '') + '>Ambil Sertifikasi (' + g.MAG_UANG.formatRp(a.biayaSertifikasiRp) + ')</button>';
        }
        var btnBeli = (!isKaryawan && !milik && punyaSert)
          ? '<button class="btn-aksi kuning" data-beli="' + a.id + '">Beli Unit Penuh (DP 15% ' + g.MAG_UANG.formatRp(Math.round(a.hargaRp * 0.15)) + ')</button>'
          : '';
        return '<div class="kartu ' + (aktif ? 'pilih' : '') + '">' +
          '<h4>' + a.kode + ' <span class="badge ' + (a.tipe === 'maglev' ? 'ungu' : '') + '">' + a.vMax + ' km/j</span></h4>' +
          '<p><b>' + a.nama + '</b><br>' + a.ket + '</p>' +
          '<div class="baris-kv"><span>Tipe</span><b>' + (a.tipe === 'maglev' ? 'Maglev' : 'Rel Baja HSR') + '</b></div>' +
          '<div class="baris-kv"><span>Kapasitas (EKO/BIS/EKS)</span><b>' + a.kapEko + '/' + a.kapBis + '/' + a.kapEks + '</b></div>' +
          '<div class="baris-kv"><span>Daya / Efisiensi Regen</span><b>' + a.dayaMw + ' MW · ' + Math.round(a.regenEff * 100) + '%</b></div>' +
          '<div class="baris-kv"><span>Status</span><b>' + (milik ? 'Milik Sendiri' : punyaSert ? 'Tersertifikasi' : 'Belum Sertifikasi') + '</b></div>' +
          tombol + btnBeli + '</div>';
      }).join('') + '</div>';

    bukaModal('🚄 Armada, Sertifikasi & Depo', html, function (root) {
      root.querySelector('#bt-rep-rel').onclick = function () {
        if (!isKaryawan && S.uang.bankRp < biayaRel) return showToast('Saldo bank tidak cukup.');
        S.uang.bankRp -= biayaRel; S.rawat.rel = 100;
        if (!isKaryawan) g.MAG_UANG.catatRiwayat(S, 'Perawatan Rel/Guideway', -biayaRel);
        showToast('Rel / Guideway selesai diservis!'); modalArmada();
      };
      root.querySelector('#bt-rep-mag').onclick = function () {
        if (!isKaryawan && S.uang.bankRp < biayaMag) return showToast('Saldo bank tidak cukup.');
        S.uang.bankRp -= biayaMag; S.rawat.magnet = 100;
        if (!isKaryawan) g.MAG_UANG.catatRiwayat(S, 'Servis Koil Magnet', -biayaMag);
        showToast('Koil magnet kembali 100%!'); modalArmada();
      };
      root.querySelector('#bt-rep-cool').onclick = function () {
        if (!isKaryawan && S.uang.bankRp < biayaCool) return showToast('Saldo bank tidak cukup.');
        S.uang.bankRp -= biayaCool; S.rawat.suhuKoil = 36;
        if (!isKaryawan) g.MAG_UANG.catatRiwayat(S, 'Isi Ulang Pendingin Kriogenik', -biayaCool);
        showToast('Suhu koil kembali normal (36°C)!'); modalArmada();
      };
      root.querySelectorAll('[data-pakai]').forEach(function (b) {
        b.onclick = function () {
          S.armadaAktif = b.dataset.pakai;
          g.MAG_SIMPAN.simpan(1, S);
          showToast('Armada aktif diganti ke ' + g.MAG_ARMADA.cari(S.armadaAktif).nama);
          modalArmada();
        };
      });
      root.querySelectorAll('[data-sert]').forEach(function (b) {
        b.onclick = function () {
          var a = g.MAG_ARMADA.cari(b.dataset.sert);
          if (S.uang.bankRp < a.biayaSertifikasiRp) return showToast('Saldo kurang. Butuh ' + g.MAG_UANG.formatRp(a.biayaSertifikasiRp));
          S.uang.bankRp -= a.biayaSertifikasiRp;
          S.sertifikasi = S.sertifikasi || ['hsr_e250'];
          if (S.sertifikasi.indexOf(a.id) < 0) S.sertifikasi.push(a.id);
          S.armadaAktif = a.id;
          g.MAG_UANG.catatRiwayat(S, 'Sertifikasi Masinis ' + a.kode, -a.biayaSertifikasiRp);
          g.MAG_SIMPAN.simpan(1, S);
          showToast('🎓 Lulus sertifikasi & langsung menggunakan ' + a.nama + '!');
          modalArmada();
        };
      });
      root.querySelectorAll('[data-beli]').forEach(function (b) {
        b.onclick = function () {
          var a = g.MAG_ARMADA.cari(b.dataset.beli);
          var dp = Math.round(a.hargaRp * 0.15);
          if (S.uang.bankRp < dp) return showToast('Saldo kurang. Butuh DP 15%: ' + g.MAG_UANG.formatRp(dp));
          S.uang.bankRp -= dp;
          if (S.armadaMilik.indexOf(a.id) < 0) S.armadaMilik.push(a.id);
          S.armadaAktif = a.id;
          g.MAG_UANG.catatRiwayat(S, 'DP 15% Beli Unit ' + a.kode, -dp);
          g.MAG_SIMPAN.simpan(1, S);
          showToast('Berhasil memiliki unit ' + a.nama + '!');
          modalArmada();
        };
      });
    });
  }

  /* ====== MODAL BANK DUNIA & KURS ====== */
  function modalBank() {
    var env = getEnvNow();
    var neg = env.neg;
    var banks = g.KK_LN.daftarBankNegara(neg);
    var mInfo = g.KK_LN.infoMataUang(neg);
    var totalUtang = S.uang.pinjaman.reduce(function (a, x) { return a + x.sisa; }, 0);
    var limitK = g.MAG_UANG.limitKredit(S);
    var bungaPct = (g.MAG_UANG.bungaTahunan(S) * 100).toFixed(1);
    var tarifListrik = g.KK_LN.tarifListrikKwhRp(neg);
    var opsiPinjam = S.karier.tahap >= 2
      ? [[10e9, 'Rp10M (Koridor Baru)'], [50e9, 'Rp50M (Ekspansi Regional)'], [150e9, 'Rp150M (Armada HSR)']]
      : S.karier.tahap === 1
      ? [[250e6, 'Rp250jt (Operasional)'], [750e6, 'Rp750jt (Sewa & Rute)'], [1500e6, 'Rp1,5M (Modal Ekspansi)']]
      : [[10e6, 'Rp10jt (KTA Pribadi)'], [25e6, 'Rp25jt (Tabungan Modal)'], [40e6, 'Rp40jt (Modal Operator)']];

    var valasKeys = Object.keys(S.uang.valas || {});
    var valasHtml = valasKeys.length
      ? valasKeys.map(function (k) {
          return '<button class="pill-btn" data-fx-back="' + k + '" title="Tukar balik ke IDR">' + k + ': ' + S.uang.valas[k].toLocaleString('id-ID') + ' ↩</button>';
        }).join(' ')
      : '<span style="color:var(--muted);font-size:11px">Belum ada valas asing</span>';

    var pinjamListHtml = S.uang.pinjaman.length
      ? S.uang.pinjaman.map(function (p) {
          return '<div class="baris-kv"><span>' + p.bank + ' (sisa ' + g.MAG_UANG.formatRp(p.sisa) + ' · jt. tempo ' + (p.sisaHariJatuhTempo || 30) + ' hr)</span><button class="btn-aksi netral" data-lunasi="' + p.id + '">Lunasi</button></div>';
        }).join('')
      : '';

    var html =
      '<div class="grid-2">' +
        '<div class="kartu"><span class="stat-label">Saldo Bank Utama (Setara IDR)</span><span class="stat-angka" style="color:var(--emerald)">' + g.MAG_UANG.formatRp(S.uang.bankRp) + '</span><p>Di negara aktif (' + g.KK_LN.namaNegara(neg) + '): <b>' + g.MAG_UANG.formatLokal(S.uang.bankRp, neg) + '</b><br>Kurs: 1 ' + mInfo.mata + ' ≈ Rp' + Math.round(mInfo.kurs).toLocaleString('id-ID') + '<br>Listrik lokal: <b>' + g.MAG_UANG.formatRp(tarifListrik) + '/kWh</b> · Limit kredit: <b>' + g.MAG_UANG.formatRp(limitK) + '</b></p></div>' +
        '<div class="kartu"><span class="stat-label">Total Pinjaman / Kredit (' + bungaPct + '%/thn)</span><span class="stat-angka" style="color:' + (totalUtang > 0 ? 'var(--amber)' : 'var(--cyan)') + '">' + g.MAG_UANG.formatRp(totalUtang) + '</span><p>' + S.uang.pinjaman.length + ' kontrak aktif · Cicilan jatuh tempo tiap 30 hari game.</p><div style="display:flex;gap:5px;flex-wrap:wrap">' + valasHtml + '</div>' + pinjamListHtml + '</div>' +
      '</div>' +
      '<div class="kartu"><h4>🏦 Bank Dunia di ' + g.KK_LN.benderaNegara(neg) + ' ' + g.KK_LN.namaNegara(neg) + ' (5 Bank Asli)</h4>' +
        '<div class="grid-auto">' + banks.slice(0, 5).map(function (b) {
          return '<div class="kartu" style="padding:8px 10px"><b>' + b.nama + '</b><small style="color:var(--muted)">' + b.singkat + '</small></div>';
        }).join('') + '</div></div>' +
      '<div class="grid-2">' +
        '<div class="kartu"><h4>Ajukan Kredit / Pinjaman Bank</h4>' +
          '<select id="in-pinjam-amt" class="inp">' + opsiPinjam.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select>' +
          '<button class="btn-aksi kuning" id="bt-pinjam">Ajukan Pinjaman (Tenor 24 bln)</button></div>' +
        '<div class="kartu"><h4>Tukar Valas (' + mInfo.mata + ')</h4>' +
          '<input id="in-fx-amt" class="inp" type="number" value="5000000" min="500000" step="500000">' +
          '<button class="btn-aksi" id="bt-fx"' + (neg === 'id' ? ' disabled' : '') + '>Tukar dari Bank ke ' + mInfo.mata + ' (fee 1,2%)</button></div>' +
      '</div>' +
      '<div class="kartu"><h4>Mutasi Terakhir</h4>' +
        (S.uang.riwayat || []).slice(0, 8).map(function (r) {
          return '<div class="baris-kv"><span>' + r.ket + '</span><b style="color:' + (r.jumlah >= 0 ? 'var(--emerald)' : 'var(--rose)') + '">' + (r.jumlah >= 0 ? '+' : '') + g.MAG_UANG.formatRp(r.jumlah) + '</b></div>';
        }).join('') + '</div>';

    bukaModal('🏦 Bank Dunia, Kurs Valas & Kredit', html, function (root) {
      root.querySelector('#bt-pinjam').onclick = function () {
        var amt = parseInt(root.querySelector('#in-pinjam-amt').value, 10);
        var res = g.MAG_UANG.ajukanPinjaman(S, amt, banks[0].nama, neg, 24);
        if (!res.ok) return showToast(res.pesan);
        showToast('Pinjaman cair ' + g.MAG_UANG.formatRp(amt) + '! Cicilan ' + g.MAG_UANG.formatRp(res.cicilan) + '/bln.');
        modalBank();
      };
      root.querySelectorAll('[data-lunasi]').forEach(function (b) {
        b.onclick = function () {
          var res = g.MAG_UANG.lunasiPinjaman(S, b.dataset.lunasi);
          if (!res.ok) return showToast(res.pesan);
          showToast('Kredit lunas: ' + g.MAG_UANG.formatRp(res.lunas));
          modalBank();
        };
      });
      root.querySelectorAll('[data-fx-back]').forEach(function (b) {
        b.onclick = function () {
          var res = g.MAG_UANG.tukarValasKeBank(S, b.dataset.fxBack);
          if (!res.ok) return showToast(res.pesan);
          showToast('Valas ditukar ke bank: +' + g.MAG_UANG.formatRp(res.bersihRp));
          modalBank();
        };
      });
      var btFx = root.querySelector('#bt-fx');
      if (btFx) btFx.onclick = function () {
        var amt = parseInt(root.querySelector('#in-fx-amt').value, 10);
        var res = g.MAG_UANG.tukarKeDompetLokal(S, neg, amt);
        if (!res.ok) return showToast(res.pesan);
        showToast('Berhasil tukar ke ' + res.simbol + res.dapat.toLocaleString('id-ID') + ' ' + res.mata);
        modalBank();
      };
    });
  }

  /* ====== MODAL KARIER & RUTE AI ====== */
  function modalKarier() {
    var st = S.statistik;
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var html =
      '<div class="grid-3">' + g.MAG_KARIER.TAHAP.map(function (t) {
        var aktif = S.karier.tahap === t.id;
        var lewat = S.karier.tahap > t.id;
        return '<div class="kartu ' + (aktif ? 'pilih' : '') + '"><h4>' + t.ikon + ' ' + t.nama + (aktif ? ' <span class="badge hijau">Aktif</span>' : lewat ? ' <span class="badge">Lulus</span>' : '') + '</h4>' +
          '<p>' + t.ket + '</p>' +
          (t.syaratTrip > 0 ? '<small style="color:var(--cyan)">Syarat: ' + t.syaratTrip + ' trip · OTP ≥ ' + t.syaratOtp + '% · ' + g.MAG_UANG.formatRp(t.syaratSaldoRp) + '</small>' : '') + '</div>';
      }).join('') + '</div>' +
      '<div class="kartu"><div class="grid-3">' +
        '<div><span class="stat-label">Total Perjalanan</span><br><b class="stat-angka">' + st.tripTotal + '</b></div>' +
        '<div><span class="stat-label">OTP Rata-rata</span><br><b class="stat-angka" style="color:var(--cyan)">' + st.otpRata + '%</b></div>' +
        '<div><span class="stat-label">Negara Dikunjungi</span><br><b class="stat-angka" style="color:var(--amber)">' + S.negaraDikunjungi.length + ' / 223</b></div>' +
        '<div><span class="stat-label">Total Jarak</span><br><b class="stat-angka">' + st.totalKm.toLocaleString('id-ID') + ' km</b></div>' +
        '<div><span class="stat-label">Total Penumpang</span><br><b class="stat-angka">' + st.totalPenumpang.toLocaleString('id-ID') + '</b></div>' +
        '<div><span class="stat-label">Regen Energi</span><br><b class="stat-angka" style="color:var(--emerald)">+' + st.totalKwhRegen.toLocaleString('id-ID') + ' kWh</b></div>' +
      '</div></div>' +
      '<div class="kartu"><h4>🤖 Jaringan Rute AI (' + S.karier.ruteAI.length + ' aktif)</h4>' +
        (S.karier.tahap < 2 ? '<p>Capai tahap <b>Perusahaan Kereta Cepat</b> untuk merekrut masinis AI & menghasilkan laba pasif lintas negara.</p>' :
          '<button class="btn-aksi hijau" id="bt-tambah-ai">+ Buka Kontrak Rute AI dari ' + S.posisi.kota + '</button>') +
        S.karier.ruteAI.map(function (r) {
          return '<div class="baris-kv"><span>' + r.benderaA + r.benderaB + ' ' + r.nama + ' (' + r.km + ' km)</span><b style="color:var(--emerald)">+' + g.MAG_UANG.formatRp(r.labaPerSiklusRp) + '/trip</b></div>';
        }).join('') +
      '</div>';

    bukaModal('🏆 Mode Karier & Statistik Perusahaan', html, function (root) {
      var bt = root.querySelector('#bt-tambah-ai');
      if (bt) bt.onclick = function () {
        var rek = g.MAG_RUTE.rekomendasiRute(S.posisi.id, armada, 1)[0];
        if (!rek) return showToast('Tidak ada rute AI tersedia.');
        var res = g.MAG_KARIER.bukaRuteAI(S, rek);
        if (!res.ok) return showToast(res.pesan);
        showToast('Rute AI baru aktif! Laba +' + g.MAG_UANG.formatRp(res.laba) + '/trip');
        modalKarier();
      };
    });
  }

  /* ====== MODAL PANDUAN & PENJELASAN ISTILAH ====== */
  function modalPanduan() {
    var html =
      '<div class="kartu"><h4>1. Cara Mengemudikan & Berhenti di Stasiun</h4>' +
        '<p><b>Traksi 20% – 100%:</b> Mengatur daya motor kereta. Tiap tingkat punya batas keseimbangan kecepatan sendiri (20% paling pelan & irit, 100% kecepatan puncak).<br>' +
        '<b>Netral (0 MW):</b> Daya diputus, kereta melambat alami karena hambatan udara.<br>' +
        '<b>Rem 1 / 2 / 3 (Regeneratif):</b> Memperlambat kereta secara bertahap sekaligus mengubah energi gerak kembali menjadi listrik.<br>' +
        '<b>Darurat:</b> Pengereman maksimal untuk keadaan bahaya (mengurangi kenyamanan penumpang).<br>' +
        '<b>Berhenti di Peron:</b> Pantau <b>Jarak Rem</b>. Anda <b>wajib mengerem sendiri</b> hingga <b>0 km/j</b> di dalam zona peron (±180 m). Jika tidak mengerem dan <b>melewati peron</b>, rem hingga 0 km/j → tekan <b>Arah: Mundur</b> → mundur pelan (maks 40 km/j) masuk kembali ke peron lalu berhenti.</p></div>' +
      '<div class="grid-2">' +
        '<div class="kartu"><h4>2. Apa itu Listrik (kWh & MW)?</h4>' +
          '<p><b>MW (Megawatt):</b> Daya listrik sesaat yang ditarik kereta (+ berarti menyedot listrik, − berarti Rem Regeneratif mengembalikan listrik ke jaringan).<br>' +
          '<b>kWh (Kilowatt-jam):</b> Total energi listrik yang terpakai selama perjalanan. Semakin tinggi kWh bersih, semakin besar tagihan listrik sesuai tarif negara setempat. Hemat kWh memberi bonus efisiensi!</p></div>' +
        '<div class="kartu"><h4>3. Apa itu Kenyamanan Penumpang?</h4>' +
          '<p>Mengukur kenyamanan penumpang kelas Ekonomi, Bisnis, & Eksekutif (Eksekutif paling sensitif). Nilai turun jika Anda melampaui <b>Batas Jalur</b>, memakai <b>Rem Darurat</b>, atau <b>melewati peron</b>. Kenyamanan memengaruhi reputasi & jumlah penumpang trip berikutnya.</p></div>' +
        '<div class="kartu"><h4>4. Apa itu OTP, Rel, Magnet & Koil?</h4>' +
          '<p><b>OTP (On-Time Performance):</b> Persentase ketepatan tiba sesuai jadwal. Diperlukan untuk naik pangkat karier.<br>' +
          '<b>Rel / Guideway & Koil Magnet:</b> Aus seiring jarak tempuh. Jika di bawah 65%, batas kecepatan aman otomatis diturunkan.<br>' +
          '<b>Suhu Koil (°C):</b> Naik saat memakai Traksi 100% terus-menerus. Di atas 82°C daya aman dikurangi agar tidak overheat.</p></div>' +
        '<div class="kartu"><h4>5. Alur Karier & Armada</h4>' +
          '<p>Mulai sebagai <b>Masinis</b> dengan tabungan Rp15jt. Ambil <b>Sertifikasi Masinis</b> di menu <b>Armada</b> (CR350 Rp4,5jt · Maglev TR430 Rp12jt) untuk langsung mengemudikan kereta lebih cepat. Kumpulkan pengalaman & modal/kredit bank untuk naik ke <b>Operator Rute</b> dan <b>Perusahaan Kereta Cepat</b>.</p></div>' +
      '</div>';
    bukaModal('ℹ️ Panduan Masinis & Penjelasan Indikator', html);
  }

  /* ====== MODAL SIMPAN / LOAD / PENGATURAN ====== */
  function modalSimpan() {
    var slots = g.MAG_SIMPAN.daftarSlot();
    var html =
      '<div class="kartu"><div class="baris-kv"><span>Efek Suara & Dengung Maglev</span><button class="btn-aksi ' + (g.MAG_SUARA.apakahAktif() ? 'hijau' : 'netral') + '" id="bt-toggle-suara">' + (g.MAG_SUARA.apakahAktif() ? '🔊 Aktif' : '🔇 Bisu') + '</button></div>' +
        '<div class="baris-kv"><span>Versi Game</span><b style="color:var(--cyan)">v7 (Manual Penuh · 5 Traksi · Mundur · Sertifikasi)</b></div>' +
        '<div class="baris-kv"><span>Ulang Karier dari Awal</span><button class="btn-aksi merah" id="bt-reset-karier">🔄 Reset Karier Baru</button></div>' +
        '<p>Kontrol Keyboard: <b>W / ↑</b> Naikkan Traksi · <b>S / ↓</b> Turunkan / Rem · <b>Space</b> Rem Darurat · <b>R</b> Balik Arah (saat 0 km/j) · <b>H</b> Klakson.</p></div>' +
      slots.map(function (sl) {
        var r = sl.ringkas || {};
        return '<div class="rute-item">' +
          '<div class="rute-item-info"><b>Slot ' + sl.slot + (sl.kosong ? ' — Kosong' : ' — ' + r.nama + ' (' + r.stasiun + ')') + '</b>' +
            '<small>' + (sl.kosong ? 'Belum ada data tersimpan.' : g.MAG_UANG.formatRp(r.saldoRp) + ' · OTP ' + r.otp + '% · ' + new Date(sl.waktuSimpan).toLocaleString('id-ID')) + '</small></div>' +
          '<div style="display:flex;gap:6px">' +
            '<button class="btn-aksi" data-save="' + sl.slot + '">Simpan</button>' +
            (sl.kosong ? '' : '<button class="btn-aksi hijau" data-load="' + sl.slot + '">Muat</button>') +
          '</div></div>';
      }).join('');

    bukaModal('💾 Simpan, Muat & Pengaturan', html, function (root) {
      root.querySelector('#bt-toggle-suara').onclick = function () {
        g.MAG_SUARA.setAktif(!g.MAG_SUARA.apakahAktif());
        modalSimpan();
      };
      root.querySelector('#bt-reset-karier').onclick = function () {
        for (var i = 1; i <= 5; i++) g.MAG_SIMPAN.hapus(i);
        tutupModal();
        $('hud-atas').hidden = true; $('kokpit').hidden = true; $('status-kanan').hidden = true; $('rute-strip').hidden = true;
        $('layar-awal').hidden = false;
        $('b-lanjut').hidden = true;
        showToast('Seluruh save lama dihapus. Silakan mulai karier baru!');
      };
      root.querySelectorAll('[data-save]').forEach(function (b) {
        b.onclick = function () {
          g.MAG_SIMPAN.simpan(b.dataset.save, S);
          showToast('Disimpan ke Slot ' + b.dataset.save + '!');
          modalSimpan();
        };
      });
      root.querySelectorAll('[data-load]').forEach(function (b) {
        b.onclick = function () {
          var loaded = g.MAG_SIMPAN.muat(b.dataset.load);
          if (loaded) {
            var mig = migrasiSave(loaded);
            if (mig) { S = mig.state; g.MAG_SIMPAN.simpan(b.dataset.load, S); }
            else S = loaded;
            masukGame(); tutupModal(); showToast('Slot ' + b.dataset.load + ' dimuat (v4)!');
          }
        };
      });
    });
  }

  /* ====== ONBOARDING & START ====== */
  function masukGame() {
    $('layar-awal').hidden = true;
    $('layar-setup').hidden = true;
    $('hud-atas').hidden = false;
    $('kokpit').hidden = false;
    $('status-kanan').hidden = false;
    if (g.MAG_SUARA) g.MAG_SUARA.mulaiLoop();
    mintaWakeLock();
    updateHUD(getEnvNow());
  }

  function renderSetup() {
    var pop = g.MAG_RUTE.stasiunPopuler();
    if (!setupState.kotaId && pop.length) setupState.kotaId = pop[0].id;
    $('in-setup-nama').value = setupState.nama;
    $('in-setup-kota').innerHTML = pop.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === setupState.kotaId ? ' selected' : '') + '>' + s.bendera + ' ' + s.nama + ' — ' + s.namaNeg + '</option>';
    }).join('');
    $('in-setup-bank').innerHTML = (g.KK_NYATA.bank || []).map(function (b) {
      return '<option value="' + b.id + '"' + (b.id === setupState.bankId ? ' selected' : '') + '>' + b.nama + ' (' + b.app + ')</option>';
    }).join('');
  }

  function bindEvents() {
    $('b-mulai-baru').onclick = function () {
      $('layar-awal').hidden = true;
      $('layar-setup').hidden = false;
      renderSetup();
    };
    $('b-lanjut').onclick = function () {
      var sl = g.MAG_SIMPAN.slotTerakhir();
      var loaded = sl ? g.MAG_SIMPAN.muat(sl) : null;
      var mig = migrasiSave(loaded);
      if (mig && mig.state) {
        S = mig.state;
        g.MAG_SIMPAN.simpan(sl, S);
        masukGame();
        showToast('Melanjutkan Slot ' + sl + ' (v4)');
      }
    };
    $('b-setup-kembali').onclick = function () {
      $('layar-setup').hidden = true;
      $('layar-awal').hidden = false;
    };
    $('b-setup-go').onclick = function () {
      S = defaultState({
        nama: $('in-setup-nama').value,
        kotaId: $('in-setup-kota').value,
        bankId: $('in-setup-bank').value
      });
      g.MAG_SIMPAN.simpan(1, S);
      masukGame();
      modalRute();
    };
    $('b-modal-tutup').onclick = tutupModal;
    $('modal-wrap').onclick = function (e) { if (e.target === $('modal-wrap')) tutupModal(); };

    // Kokpit buttons (100% Manual: 5 Traksi, Netral, 3 Rem, Darurat, Arah Maju/Mundur, & Kruis AFB)
    document.querySelectorAll('.notch-btn').forEach(function (btn) {
      btn.onclick = function () {
        if (!S || !S.trip) return;
        S.trip.mode = 'manual';
        S.trip.ato = false;
        S.trip.notch = parseInt(btn.dataset.notch, 10);
      };
    });
    function toggleArah() {
      if (!S || !S.trip) return;
      if (S.trip.vKmh >= 1.5) {
        showToast('Berhenti total (0 km/j) terlebih dahulu sebelum membalik arah kereta!');
        return;
      }
      S.trip.arah = S.trip.arah === -1 ? 1 : -1;
      S.trip.mode = 'manual';
      S.trip.notch = 0;
      showToast(S.trip.arah === -1 ? '◀ Arah diubah ke MUNDUR (maks 40 km/j)' : '▶ Arah diubah ke MAJU');
    }
    $('btn-arah').onclick = toggleArah;
    function ubahAfb(delta) {
      if (!S || !S.trip) return;
      if (S.trip.arah === -1) { showToast('Kruis AFB hanya tersedia saat Arah Maju.'); return; }
      var arm = g.MAG_ARMADA.cari(S.armadaAktif);
      var cur = typeof S.trip.targetKmh === 'number' ? S.trip.targetKmh : Math.round(S.trip.vKmh / 20) * 20;
      var next = Math.max(0, Math.min(arm.vMax, Math.round((cur + delta) / 20) * 20));
      S.trip.targetKmh = next;
      S.trip.mode = 'afb';
      S.trip.ato = false;
      showToast('Kruis AFB aktif: menahan ' + next + ' km/j (rem sendiri saat mendekati peron)', 2200);
    }
    $('btn-afb-kurang').onclick = function () { ubahAfb(-20); };
    $('btn-afb-tambah').onclick = function () { ubahAfb(20); };
    $('btn-afb-info').onclick = function () { ubahAfb(0); };
    $('btn-klakson').onclick = function () { if (g.MAG_SUARA) g.MAG_SUARA.klakson(); showToast('📯 Klakson dibunyikan'); };
    $('btn-panduan').onclick = modalPanduan;
    $('btn-berangkat').onclick = modalRute;
    $('st-rel').onclick = modalPanduan;
    $('st-mag').onclick = modalPanduan;
    $('st-suhu').onclick = modalPanduan;

    // Navigasi kanan
    $('nav-rute').onclick = modalRute;
    $('nav-armada').onclick = modalArmada;
    $('nav-bank').onclick = modalBank;
    $('hud-uang-btn').onclick = modalBank;
    $('nav-karier').onclick = modalKarier;
    $('nav-simpan').onclick = modalSimpan;
    $('nav-beranda').onclick = function () {
      if (S) g.MAG_SIMPAN.simpan(1, S);
      $('hud-atas').hidden = true; $('kokpit').hidden = true; $('status-kanan').hidden = true; $('rute-strip').hidden = true;
      $('layar-awal').hidden = false;
      $('b-lanjut').hidden = !g.MAG_SIMPAN.slotTerakhir();
    };

    // Keyboard shortcuts (manual 5 traksi + 3 rem + balik arah R)
    g.addEventListener('keydown', function (e) {
      if (!S || $('modal-wrap').hidden === false) return;
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (!S.trip) return;
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') { S.trip.mode = 'manual'; S.trip.notch = Math.min(5, (S.trip.notch || 0) + 1); }
      else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') { S.trip.mode = 'manual'; S.trip.notch = Math.max(-3, (S.trip.notch || 0) - 1); }
      else if (e.key === ' ') { e.preventDefault(); S.trip.mode = 'manual'; S.trip.notch = -5; }
      else if (e.key === 'r' || e.key === 'R') { toggleArah(); }
      else if (e.key === 'h' || e.key === 'H') { if (g.MAG_SUARA) g.MAG_SUARA.klakson(); }
    });

    // Anti-mati saat tab di-background / HP tidak disentuh: re-acquire Wake Lock pada gesture & catch-up simulasi
    function simpanSekarang() {
      if (!S) return;
      S.lastActiveTs = Date.now();
      try { g.MAG_SIMPAN.simpan(1, S); } catch (e) {}
    }
    ['pointerdown', 'touchstart', 'click'].forEach(function (ev) {
      document.addEventListener(ev, function () { if (S && !WAKE_LOCK) mintaWakeLock(); }, { passive: true });
    });
    g.addEventListener('pagehide', simpanSekarang);
    g.addEventListener('beforeunload', simpanSekarang);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        simpanSekarang();
      } else if (document.visibilityState === 'visible') {
        mintaWakeLock();
        var now = Date.now();
        var gap = Math.max(0, Math.min(3600, (now - LAST_NOW) / 1000));
        LAST_NOW = now;
        if (S && gap > 0.2) stepSim(gap);
      }
    });
    setInterval(function () {
      if (!S) return;
      var now = Date.now();
      var gap = (now - LAST_NOW) / 1000;
      if (gap >= 0.25) {
        LAST_NOW = now;
        try { stepSim(Math.min(3600, gap)); } catch (e) {}
      }
    }, 250);

    $('btn-tetap-portrait').onclick = function () { $('putar-hp').classList.remove('tampil'); };
  }

  function init() {
    g.MAG_ADEGAN.init($('adegan'));
    bindEvents();
    var totalNeg = g.KK_LN ? g.KK_LN.KODE_LN.length : 0;
    var totalSt = g.MAG_RUTE ? g.MAG_RUTE.semuaStasiun().length : 0;
    $('info-data').textContent = 'Peta dunia siap: ' + totalNeg + ' negara · ' + totalSt.toLocaleString('id-ID') + ' hub stasiun · Jaringan rel darat nyata';

    // AUTO-RESUME saat halaman di-refresh + migrasi otomatis save lama + catch-up waktu saat tertutup!
    var sl = g.MAG_SIMPAN.slotTerakhir();
    if (sl) {
      var loaded = g.MAG_SIMPAN.muat(sl);
      var mig = migrasiSave(loaded);
      if (mig && mig.state) {
        S = mig.state;
        LAST_NOW = Date.now();
        var offlineSec = S.lastActiveTs ? Math.max(0, Math.min(3600, (Date.now() - S.lastActiveTs) / 1000)) : 0;
        g.MAG_SIMPAN.simpan(sl, S);
        masukGame();
        if (S.trip && S.trip.aktif && offlineSec > 0.5) {
          stepSim(offlineSec);
          if (S.trip && S.trip.aktif) {
            showToast('▶ Melanjutkan perjalanan (' + Math.round(S.trip.jarakKm) + '/' + S.trip.rute.km + ' km)');
          }
        } else if (mig.catatan.length) {
          showToast('🔄 Save diperbarui ke v4: ' + mig.catatan.join(', '), 5200);
        } else {
          showToast('▶ Melanjutkan karier di ' + S.posisi.nama);
        }
        $('b-lanjut').hidden = false;
      }
    }

    if (innerHeight > innerWidth && innerWidth <= 900) $('putar-hp').classList.add('tampil');
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        try { reg.update(); } catch (e) {}
      }).catch(function () {});
    }
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
