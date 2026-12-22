/* main.js — Controller utama, state, loop simulasi, HUD, & seluruh modal interaktif The Maglev */
(function (g) {
  'use strict';

  var S = null; // State permainan aktif
  var LAST_TS = 0;
  var LAST_UI_TS = 0;
  var TOAST_TIMER = null;
  var BORDER_TIMER = null;
  var setupState = { nama: 'Masinis', kotaId: '', bankId: 'bca' };

  function $(id) { return document.getElementById(id); }

  function defaultState(opts) {
    var o = opts || {};
    var awalStasiun = g.MAG_RUTE.cariStasiun(o.kotaId || 'jakarta') || g.MAG_RUTE.stasiunPopuler()[0];
    var hariMulai = (g.KK_KAL && g.KK_KAL.dn) ? g.KK_KAL.dn(2026, 1, 5) : 20458;
    return {
      versi: 1,
      pemain: { nama: (o.nama || 'Masinis').trim() || 'Masinis' },
      posisi: awalStasiun,
      negaraDikunjungi: [awalStasiun.neg],
      waktu: { hari: hariMulai, menit: 420, skala: 1 }, // 07:00
      uang: {
        bankId: o.bankId || 'bca',
        bankRp: 500000000, // Modal awal Rp500jt (cukup untuk operasional & DP ekspansi)
        valas: {},
        pinjaman: [],
        riwayat: [{ hari: hariMulai, ket: 'Modal Awal & Insentif Masinis', jumlah: 500000000 }]
      },
      armadaAktif: 'hsr_e250',
      armadaMilik: ['hsr_e250'],
      rawat: { rel: 98, magnet: 98, suhuKoil: 38 },
      tarifMult: 1.0,
      karier: { tahap: 0, ruteAI: [] },
      statistik: {
        tripTotal: 0, tripTepat: 0, otpRata: 100, reputasi: 82,
        totalKm: 0, totalPenumpang: 0, totalKwh: 0, totalKwhRegen: 0
      },
      trip: null
    };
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
    var m = ((Math.floor(menit) % 1440) + 1440) % 1440;
    var hh = Math.floor(m / 60), mm = m % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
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

    // Strip rute
    var strip = $('rute-strip');
    if (S.trip && S.trip.aktif) {
      strip.hidden = false;
      var t = S.trip;
      var pct = Math.min(100, (t.jarakKm / Math.max(0.1, t.rute.km)) * 100);
      var sisa = Math.max(0, t.rute.km - t.jarakKm);
      $('rs-judul').textContent = t.rute.dari.bendera + ' ' + t.rute.dari.kota + ' → ' + t.rute.ke.bendera + ' ' + t.rute.ke.kota;
      $('rs-km').textContent = sisa.toFixed(1) + ' / ' + t.rute.km + ' km';
      $('rs-fill').style.width = pct.toFixed(1) + '%';
      var bm = $('rs-border');
      if (t.rute.lintasNegara) { bm.hidden = false; bm.style.left = (t.rute.batasFraksi * 100) + '%'; }
      else bm.hidden = true;

      var estSisa = t.vKmh > 15 ? (sisa / t.vKmh) * 60 : Math.max(1, t.rute.menitJadwal - t.waktuTempuhMenit);
      var jadwalSisa = t.rute.menitJadwal - t.waktuTempuhMenit;
      var otpCls = jadwalSisa >= -2 ? 'ok' : jadwalSisa >= -8 ? 'warn' : 'bad';
      $('rs-eta').className = otpCls;
      $('rs-eta').textContent = 'Jadwal: ' + Math.round(t.waktuTempuhMenit) + '/' + t.rute.menitJadwal + ' mnt (ETA ~' + Math.round(estSisa) + ' mnt)';
      $('rs-kwh').textContent = '⚡ ' + Math.round(t.kwhPakai - t.kwhRegen) + ' kWh (Regen +' + Math.round(t.kwhRegen) + ')';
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
    $('sp-v').textContent = v;
    $('sp-bar').style.width = Math.min(100, (v / Math.max(100, armada.vMax)) * 100) + '%';
    $('sp-batas').textContent = (S.trip ? S.trip.batasAman : Math.round(armada.vMax * env.cuaca.batasVMult)) + ' km/j';
    $('sp-mw').textContent = S.trip ? (S.trip.dayaMw >= 0 ? S.trip.dayaMw.toFixed(1) : S.trip.dayaMw.toFixed(1)) + ' MW' : '0.0 MW';
    $('sp-nyaman').textContent = (S.trip ? Math.round(S.trip.nyaman) : 100) + '%';
    $('sp-seri').textContent = armada.kode;

    // Highlight notch buttons
    var notchAktif = S.trip ? S.trip.notch : 0;
    document.querySelectorAll('.notch-btn').forEach(function (btn) {
      var val = parseInt(btn.dataset.notch, 10);
      btn.classList.remove('aktif', 'rem', 'eb', 'netral', 'daya');
      if (val === notchAktif) {
        btn.classList.add('aktif');
        if (val === -5) btn.classList.add('eb');
        else if (val < 0) btn.classList.add('rem');
        else if (val === 0) btn.classList.add('netral');
        else btn.classList.add('daya');
      }
    });

    $('btn-ato').classList.toggle('aktif', !!(S.trip && S.trip.ato));
    $('btn-berangkat').hidden = !!(S.trip && S.trip.aktif);
    $('btn-batal').hidden = !(S.trip && S.trip.aktif);
    document.querySelectorAll('.spd-btn').forEach(function (b) {
      b.classList.toggle('aktif', parseInt(b.dataset.spd, 10) === S.waktu.skala);
    });
  }

  /* Main loop */
  function loop(ts) {
    if (!LAST_TS) LAST_TS = ts;
    var dtReal = Math.min(0.1, (ts - LAST_TS) / 1000);
    LAST_TS = ts;

    var env = getEnvNow();
    if (S && S.trip && S.trip.aktif) {
      var dtSim = dtReal * S.waktu.skala * 14; // 1 detik nyata = 14 detik simulasi pada 1x agar dinamis & seru
      var posSebelum = g.MAG_RUTE.posisiDiRute(S.trip.rute, S.trip.jarakKm / Math.max(0.1, S.trip.rute.km));
      var res = g.MAG_FISIKA.langkah(S, dtSim, env.cuaca);
      var posSesudah = g.MAG_RUTE.posisiDiRute(S.trip.rute, S.trip.jarakKm / Math.max(0.1, S.trip.rute.km));

      // Notifikasi mendekati & melintasi perbatasan negara!
      if (!posSebelum.dekatBatas && posSesudah.dekatBatas && !S.trip.notifDekatBatas) {
        S.trip.notifDekatBatas = true;
        showBorderBanner(
          'Mendekati Perbatasan ' + S.trip.rute.ke.namaNeg,
          S.trip.rute.posNama + ' · Siapkan izin lintas rel & cek zona waktu!',
          S.trip.rute.ke.bendera
        );
      }
      if (!posSebelum.lewatBatas && posSesudah.lewatBatas && !S.trip.notifLewatBatas) {
        S.trip.notifLewatBatas = true;
        var mInfo = g.KK_LN.infoMataUang(S.trip.rute.ke.neg);
        var trf = g.KK_LN.tarifListrikKwhRp(S.trip.rute.ke.neg);
        showBorderBanner(
          'Selamat Datang di ' + S.trip.rute.ke.namaNeg + '!',
          'Mata uang: ' + mInfo.mata + ' (' + mInfo.simbol + ') · Tarif listrik: ' + g.MAG_UANG.formatRp(trf) + '/kWh',
          S.trip.rute.ke.bendera
        );
      }

      if (g.MAG_SUARA) g.MAG_SUARA.update(S.trip.vKmh, S.trip.regenAktif, true);

      if (res.selesai) {
        var tahapLama = S.karier.tahap;
        var hasil = g.MAG_FISIKA.selesaikanPerjalanan(S);
        var labaAI = g.MAG_KARIER.prosesRuteAI(S);
        if (g.MAG_SUARA) { g.MAG_SUARA.update(0, false, false); g.MAG_SUARA.belStasiun(); }
        g.MAG_SIMPAN.simpan(1, S);
        tampilRingkasanTiba(hasil, labaAI, S.karier.tahap > tahapLama ? S.karier.tahap : -1);
      }
    } else if (g.MAG_SUARA) {
      g.MAG_SUARA.update(0, false, false);
    }

    g.MAG_ADEGAN.render(S, env.cuaca, env.mat, dtReal);

    if (S && ts - LAST_UI_TS > 110) {
      LAST_UI_TS = ts;
      updateHUD(env);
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
      notch: 0,
      ato: true, // mulai dengan ATO aktif supaya langsung mulus, pemain bisa ambil alih kapan saja
      batasAman: armada.vMax,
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
    showToast('🚄 Berangkat ke ' + rute.ke.nama + ' (' + rute.km + ' km) · ' + pnp.total + ' penumpang!');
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
    var html = promHtml +
      '<div class="grid-3">' +
        '<div class="kartu"><span class="stat-label">Ketepatan Waktu</span><span class="stat-angka">' + (h.tepatWaktu ? '✅ Tepat' : '⚠️ +' + h.selisihMenit + 'm') + '</span><p>' + h.aktualMenit + ' / ' + h.jadwalMenit + ' menit</p></div>' +
        '<div class="kartu"><span class="stat-label">Listrik Bersih</span><span class="stat-angka">' + h.kwhBersih + ' kWh</span><p>Pakai ' + h.kwhPakai + ' · Regen +' + h.kwhRegen + '</p></div>' +
        '<div class="kartu"><span class="stat-label">Kenyamanan</span><span class="stat-angka">' + h.nyaman + '%</span><p>' + h.penumpang.total + ' penumpang (EKO ' + h.penumpang.eko + ' / BIS ' + h.penumpang.bis + ' / EKS ' + h.penumpang.eks + ')</p></div>' +
      '</div>' +
      '<div class="kartu">' +
        '<div class="baris-kv"><span>Pendapatan Tiket (3 Kelas)</span><b>' + g.MAG_UANG.formatRp(h.penumpang.pendapatanTiketRp) + '</b></div>' +
        '<div class="baris-kv"><span>Bonus OTP / Efisiensi</span><b style="color:var(--emerald)">+' + g.MAG_UANG.formatRp(h.bonusOtpRp) + '</b></div>' +
        '<div class="baris-kv"><span>Biaya Listrik Lokal (' + h.negKe.toUpperCase() + ')</span><b style="color:var(--rose)">-' + g.MAG_UANG.formatRp(h.biayaListrikRp) + '</b></div>' +
        '<div class="baris-kv"><span>Biaya Perawatan Rel/Magnet</span><b style="color:var(--rose)">-' + g.MAG_UANG.formatRp(h.biayaRawatRp) + '</b></div>' +
        (h.dendaTelatRp > 0 ? '<div class="baris-kv"><span>Denda Keterlambatan</span><b style="color:var(--rose)">-' + g.MAG_UANG.formatRp(h.dendaTelatRp) + '</b></div>' : '') +
        (labaAI > 0 ? '<div class="baris-kv"><span>Laba Pasif Rute AI</span><b style="color:var(--emerald)">+' + g.MAG_UANG.formatRp(labaAI) + '</b></div>' : '') +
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

  /* ====== MODAL RUTE (223 NEGARA) ====== */
  function modalRute() {
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var rek = g.MAG_RUTE.rekomendasiRute(S.posisi.id, armada, 12);
    var dapatUbahTarif = S.karier.tahap >= 1;

    var html =
      '<div class="kartu">' +
        '<div class="baris-kv"><span>Stasiun Asal</span><b>' + S.posisi.bendera + ' ' + S.posisi.nama + ' (' + S.posisi.namaNeg + ')</b></div>' +
        '<div class="baris-kv"><span>Faktor Harga Tiket (EKO / BIS / EKS)</span><b>' + Math.round(S.tarifMult * 100) + '% ' + (dapatUbahTarif ? '' : '<span class="badge kuning">Buka di Operator Rute</span>') + '</b></div>' +
        (dapatUbahTarif ? '<input type="range" id="in-tarif-mult" min="0.7" max="1.6" step="0.05" value="' + S.tarifMult + '">' : '') +
      '</div>' +
      '<div class="search-bar"><input id="in-cari-st" class="inp" placeholder="Cari kota / provinsi / 223 negara (mis. Tokyo, Berlin, Surabaya, Dubai)..."></div>' +
      '<div id="hasil-rute" style="display:flex;flex-direction:column;gap:7px"></div>';

    bukaModal('🗺️ Pilih Rute & Jadwal Keberangkatan', html, function (root) {
      var listEl = root.querySelector('#hasil-rute');
      var trInp = root.querySelector('#in-tarif-mult');
      if (trInp) trInp.oninput = function () { S.tarifMult = parseFloat(trInp.value); };

      function renderItems(rutes) {
        if (!rutes.length) { listEl.innerHTML = '<p style="color:var(--muted)">Tidak ditemukan stasiun yang cocok.</p>'; return; }
        listEl.innerHTML = rutes.map(function (r) {
          var est = g.MAG_UANG.generatePenumpang(S, r, armada, S.tarifMult);
          var badgeNeg = r.lintasNegara ? '<span class="badge kuning">🛂 Lintas Negara</span>' : '<span class="badge hijau">Domestik</span>';
          return '<div class="rute-item">' +
            '<div class="rute-item-info">' +
              '<b>' + r.ke.bendera + ' ' + r.ke.nama + ' ' + badgeNeg + '</b>' +
              '<small>' + r.km + ' km · Jadwal ' + r.menitJadwal + ' mnt · Est. ' + est.total + ' pnp · Tiket EKO ' + g.MAG_UANG.formatRp(est.hEko) + ' · EKS ' + g.MAG_UANG.formatRp(est.hEks) + '</small>' +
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
        var hasil = g.MAG_RUTE.cariFilter(q, 'all', 18)
          .filter(function (s) { return s.id !== S.posisi.id; })
          .map(function (s) { return g.MAG_RUTE.buatRute(S.posisi.id, s, armada); });
        renderItems(hasil);
      };
    });
  }

  /* ====== MODAL ARMADA & PERAWATAN ====== */
  function modalArmada() {
    var armada = g.MAG_ARMADA.cari(S.armadaAktif);
    var biayaRel = Math.round((100 - S.rawat.rel) * 650000);
    var biayaMag = Math.round((100 - S.rawat.magnet) * 950000);
    var biayaCool = S.rawat.suhuKoil > 42 ? Math.round((S.rawat.suhuKoil - 38) * 180000) : 0;

    var html =
      '<div class="grid-3">' +
        '<div class="kartu"><h4>Rel / Guideway <span class="badge">' + Math.round(S.rawat.rel) + '%</span></h4>' +
          '<div class="bar-meter ' + (S.rawat.rel < 40 ? 'bad' : S.rawat.rel < 70 ? 'warn' : '') + '"><span style="width:' + S.rawat.rel + '%"></span></div>' +
          '<button class="btn-aksi hijau" id="bt-rep-rel"' + (biayaRel < 50000 ? ' disabled' : '') + '>Rawat (' + g.MAG_UANG.formatRp(biayaRel) + ')</button></div>' +
        '<div class="kartu"><h4>Koil Magnet <span class="badge">' + Math.round(S.rawat.magnet) + '%</span></h4>' +
          '<div class="bar-meter ' + (S.rawat.magnet < 35 ? 'bad' : S.rawat.magnet < 65 ? 'warn' : '') + '"><span style="width:' + S.rawat.magnet + '%"></span></div>' +
          '<button class="btn-aksi hijau" id="bt-rep-mag"' + (biayaMag < 50000 ? ' disabled' : '') + '>Servis (' + g.MAG_UANG.formatRp(biayaMag) + ')</button></div>' +
        '<div class="kartu"><h4>Pendingin Kriogenik <span class="badge">' + Math.round(S.rawat.suhuKoil) + '°C</span></h4>' +
          '<div class="bar-meter ' + (S.rawat.suhuKoil > 85 ? 'bad' : S.rawat.suhuKoil > 68 ? 'warn' : '') + '"><span style="width:' + Math.min(100, S.rawat.suhuKoil) + '%"></span></div>' +
          '<button class="btn-aksi" id="bt-rep-cool"' + (biayaCool < 50000 ? ' disabled' : '') + '>Dinginkan (' + g.MAG_UANG.formatRp(biayaCool) + ')</button></div>' +
      '</div>' +
      '<h4 style="margin:4px 0 0">Katalog Armada HSR & Maglev</h4>' +
      '<div class="grid-auto">' + g.MAG_ARMADA.DAFTAR.map(function (a) {
        var milik = S.armadaMilik.indexOf(a.id) >= 0;
        var aktif = S.armadaAktif === a.id;
        var kunci = S.karier.tahap < a.karierMin;
        var btn = aktif ? '<button class="btn-aksi netral" disabled>Aktif Digunakan</button>'
          : milik ? '<button class="btn-aksi hijau" data-pakai="' + a.id + '">Gunakan</button>'
          : kunci ? '<button class="btn-aksi netral" disabled>Butuh ' + g.MAG_KARIER.infoTahap(a.karierMin).nama + '</button>'
          : '<button class="btn-aksi" data-beli="' + a.id + '">Beli / Sewa Lisensi (' + g.MAG_UANG.formatRp(Math.round(a.hargaRp * 0.002)) + ')</button>';
        return '<div class="kartu ' + (aktif ? 'pilih' : '') + '">' +
          '<h4>' + a.kode + ' <span class="badge ' + (a.tipe === 'maglev' ? 'ungu' : '') + '">' + a.vMax + ' km/j</span></h4>' +
          '<p><b>' + a.nama + '</b><br>' + a.ket + '</p>' +
          '<div class="baris-kv"><span>Kapasitas</span><b>' + a.kapEko + ' / ' + a.kapBis + ' / ' + a.kapEks + '</b></div>' +
          '<div class="baris-kv"><span>Daya / Regen</span><b>' + a.dayaMw + ' MW · ' + Math.round(a.regenEff * 100) + '%</b></div>' +
          btn + '</div>';
      }).join('') + '</div>';

    bukaModal('🚄 Armada, Depo & Perawatan Magnet', html, function (root) {
      root.querySelector('#bt-rep-rel').onclick = function () {
        if (S.uang.bankRp < biayaRel) return showToast('Saldo bank tidak cukup.');
        S.uang.bankRp -= biayaRel; S.rawat.rel = 100; g.MAG_UANG.catatRiwayat(S, 'Perawatan Rel/Guideway', -biayaRel); modalArmada();
      };
      root.querySelector('#bt-rep-mag').onclick = function () {
        if (S.uang.bankRp < biayaMag) return showToast('Saldo bank tidak cukup.');
        S.uang.bankRp -= biayaMag; S.rawat.magnet = 100; g.MAG_UANG.catatRiwayat(S, 'Servis Koil Magnet', -biayaMag); modalArmada();
      };
      root.querySelector('#bt-rep-cool').onclick = function () {
        if (S.uang.bankRp < biayaCool) return showToast('Saldo bank tidak cukup.');
        S.uang.bankRp -= biayaCool; S.rawat.suhuKoil = 36; g.MAG_UANG.catatRiwayat(S, 'Isi Ulang Pendingin Kriogenik', -biayaCool); modalArmada();
      };
      root.querySelectorAll('[data-pakai]').forEach(function (b) {
        b.onclick = function () { S.armadaAktif = b.dataset.pakai; showToast('Armada diganti ke ' + b.dataset.pakai.toUpperCase()); modalArmada(); };
      });
      root.querySelectorAll('[data-beli]').forEach(function (b) {
        b.onclick = function () {
          var a = g.MAG_ARMADA.cari(b.dataset.beli);
          var dp = Math.round(a.hargaRp * 0.002); // lisensi/DP realistis untuk progresi awal yang seru
          if (S.uang.bankRp < dp) return showToast('Saldo kurang. Butuh ' + g.MAG_UANG.formatRp(dp) + ' (ajukan kredit di Bank Dunia!).');
          S.uang.bankRp -= dp;
          S.armadaMilik.push(a.id);
          S.armadaAktif = a.id;
          g.MAG_UANG.catatRiwayat(S, 'Lisensi Armada ' + a.kode, -dp);
          showToast('Berhasil memiliki & mengaktifkan ' + a.nama + '!');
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
    var tarifListrik = g.KK_LN.tarifListrikKwhRp(neg);

    var valasKeys = Object.keys(S.uang.valas || {});
    var valasHtml = valasKeys.length
      ? valasKeys.map(function (k) { return '<span class="badge">' + k + ': ' + S.uang.valas[k].toLocaleString('id-ID') + '</span>'; }).join(' ')
      : '<span style="color:var(--muted);font-size:11px">Belum ada valas asing</span>';

    var html =
      '<div class="grid-2">' +
        '<div class="kartu"><span class="stat-label">Saldo Bank Utama (Setara IDR)</span><span class="stat-angka" style="color:var(--emerald)">' + g.MAG_UANG.formatRp(S.uang.bankRp) + '</span><p>Di negara aktif (' + g.KK_LN.namaNegara(neg) + '): <b>' + g.MAG_UANG.formatLokal(S.uang.bankRp, neg) + '</b><br>Kurs: 1 ' + mInfo.mata + ' ≈ Rp' + Math.round(mInfo.kurs).toLocaleString('id-ID') + '<br>Tarif listrik lokal: <b>' + g.MAG_UANG.formatRp(tarifListrik) + '/kWh</b></p></div>' +
        '<div class="kartu"><span class="stat-label">Total Pinjaman / Kredit</span><span class="stat-angka" style="color:' + (totalUtang > 0 ? 'var(--amber)' : 'var(--cyan)') + '">' + g.MAG_UANG.formatRp(totalUtang) + '</span><p>' + S.uang.pinjaman.length + ' kontrak aktif · Cicilan dipotong otomatis tiap hari game.</p><div>' + valasHtml + '</div></div>' +
      '</div>' +
      '<div class="kartu"><h4>🏦 Bank Dunia di ' + g.KK_LN.benderaNegara(neg) + ' ' + g.KK_LN.namaNegara(neg) + ' (5 Bank Asli)</h4>' +
        '<div class="grid-auto">' + banks.slice(0, 5).map(function (b) {
          return '<div class="kartu" style="padding:8px 10px"><b>' + b.nama + '</b><small style="color:var(--muted)">' + b.singkat + '</small></div>';
        }).join('') + '</div></div>' +
      '<div class="grid-2">' +
        '<div class="kartu"><h4>Ajukan Kredit / Pinjaman Bank</h4>' +
          '<select id="in-pinjam-amt" class="inp"><option value="100000000">Rp100jt (Operasional)</option><option value="350000000">Rp350jt (Ekspansi Rute)</option><option value="800000000">Rp800jt (Armada Maglev)</option></select>' +
          '<button class="btn-aksi kuning" id="bt-pinjam">Ajukan Pinjaman (Tenor 24 bln)</button></div>' +
        '<div class="kartu"><h4>Tukar Valas (' + mInfo.mata + ')</h4>' +
          '<input id="in-fx-amt" class="inp" type="number" value="10000000" min="1000000" step="1000000">' +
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

  /* ====== MODAL SIMPAN / LOAD / PENGATURAN ====== */
  function modalSimpan() {
    var slots = g.MAG_SIMPAN.daftarSlot();
    var html =
      '<div class="kartu"><div class="baris-kv"><span>Efek Suara & Dengung Maglev</span><button class="btn-aksi ' + (g.MAG_SUARA.apakahAktif() ? 'hijau' : 'netral') + '" id="bt-toggle-suara">' + (g.MAG_SUARA.apakahAktif() ? '🔊 Aktif' : '🔇 Bisu') + '</button></div>' +
        '<p>Kontrol Keyboard: <b>W / ↑</b> tambah daya · <b>S / ↓</b> rem regeneratif · <b>Space</b> rem darurat · <b>A</b> ATO autopilot · <b>H</b> klakson · <b>1 / 2 / 4</b> kecepatan waktu.</p></div>' +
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
          if (loaded) { S = loaded; masukGame(); tutupModal(); showToast('Slot ' + b.dataset.load + ' dimuat!'); }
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
      if (loaded) { S = loaded; masukGame(); showToast('Melanjutkan Slot ' + sl); }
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

    // Kokpit buttons
    document.querySelectorAll('.notch-btn').forEach(function (btn) {
      btn.onclick = function () {
        if (!S || !S.trip) return;
        S.trip.ato = false;
        S.trip.notch = parseInt(btn.dataset.notch, 10);
      };
    });
    $('btn-ato').onclick = function () {
      if (!S || !S.trip) { modalRute(); return; }
      S.trip.ato = !S.trip.ato;
      showToast(S.trip.ato ? 'ATO Autopilot AKTIF' : 'Mode Manual AKTIF');
    };
    $('btn-klakson').onclick = function () { if (g.MAG_SUARA) g.MAG_SUARA.klakson(); showToast('📯 Klakson Maglev dibunyikan'); };
    $('btn-berangkat').onclick = modalRute;
    $('btn-batal').onclick = function () {
      if (!S || !S.trip) return;
      S.trip = null;
      showToast('Perjalanan dihentikan, kembali ke stasiun.');
    };
    document.querySelectorAll('.spd-btn').forEach(function (b) {
      b.onclick = function () { if (S) S.waktu.skala = parseInt(b.dataset.spd, 10); };
    });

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

    // Keyboard shortcuts
    g.addEventListener('keydown', function (e) {
      if (!S || $('modal-wrap').hidden === false) return;
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (!S.trip) return;
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') { S.trip.ato = false; S.trip.notch = Math.min(5, S.trip.notch + 1); }
      else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') { S.trip.ato = false; S.trip.notch = Math.max(-4, S.trip.notch - 1); }
      else if (e.key === ' ') { e.preventDefault(); S.trip.ato = false; S.trip.notch = -5; }
      else if (e.key === 'a' || e.key === 'A') { S.trip.ato = !S.trip.ato; showToast(S.trip.ato ? 'ATO AKTIF' : 'MANUAL'); }
      else if (e.key === 'h' || e.key === 'H') { if (g.MAG_SUARA) g.MAG_SUARA.klakson(); }
      else if (e.key === '1') S.waktu.skala = 1;
      else if (e.key === '2') S.waktu.skala = 2;
      else if (e.key === '4') S.waktu.skala = 4;
    });

    $('btn-tetap-portrait').onclick = function () { $('putar-hp').classList.remove('tampil'); };
  }

  function init() {
    g.MAG_ADEGAN.init($('adegan'));
    bindEvents();
    var totalNeg = g.KK_LN ? g.KK_LN.KODE_LN.length : 0;
    var totalSt = g.MAG_RUTE ? g.MAG_RUTE.semuaStasiun().length : 0;
    $('info-data').textContent = 'Peta dunia siap: ' + totalNeg + ' negara · ' + totalSt.toLocaleString('id-ID') + ' hub stasiun · ' + (g.KK_LN ? g.KK_LN.POS.length : 0) + ' pos lintas batas';
    var sl = g.MAG_SIMPAN.slotTerakhir();
    if (sl) $('b-lanjut').hidden = false;

    if (innerHeight > innerWidth && innerWidth <= 900) $('putar-hp').classList.add('tampil');
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
