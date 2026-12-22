/* cuaca.js — Astronomi matahari, musim lintang, suhu & cuaca dinamis The Maglev */
(function (g) {
  'use strict';
  var RAD = Math.PI / 180;

  function hariDalamTahun(hari) {
    var t = (g.KK_KAL && g.KK_KAL.tgl) ? g.KK_KAL.tgl(hari) : { y: 2026, m: 1, d: 1 };
    var start = Date.UTC(t.y, 0, 1);
    var cur = Date.UTC(t.y, t.m - 1, t.d);
    return { doy: Math.floor((cur - start) / 864e5) + 1, m: t.m, d: t.d, y: t.y };
  }

  function musimInfo(hari, lat) {
    var info = hariDalamTahun(hari);
    var absLat = Math.abs(lat || 0);
    if (absLat < 15) {
      var hujan = (info.m >= 11 || info.m <= 3);
      return { id: hujan ? 'hujan' : 'kemarau', nama: hujan ? 'Musim Hujan' : 'Musim Kemarau', tropis: true };
    }
    var m = info.m;
    var belSel = lat < 0;
    if (belSel) m = ((m + 5) % 12) + 1;
    if (m >= 3 && m <= 5) return { id: 'semi', nama: 'Musim Semi', tropis: false };
    if (m >= 6 && m <= 8) return { id: 'panas', nama: 'Musim Panas', tropis: false };
    if (m >= 9 && m <= 11) return { id: 'gugur', nama: 'Musim Gugur', tropis: false };
    return { id: 'dingin', nama: 'Musim Dingin', tropis: false };
  }

  /* Hitung sudut elevasi matahari (derajat) & jam terbit/terbenam dari lintang/bujur/tanggal/jam lokal */
  function matahari(hari, menitLokal, lat, lon, tzJam) {
    var la = typeof lat === 'number' ? lat : -6.2;
    var lo = typeof lon === 'number' ? lon : 106.8;
    var tz = typeof tzJam === 'number' ? tzJam : 7;
    var doy = hariDalamTahun(hari).doy;
    var decl = 23.44 * Math.sin(((2 * Math.PI) / 365) * (doy - 81));
    var b = ((2 * Math.PI) / 364) * (doy - 81);
    var eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
    var solarNoonMin = 720 - 4 * (lo - 15 * tz) - eot;
    var ha = ((menitLokal - solarNoonMin) / 4) * RAD;
    var phi = la * RAD, decR = decl * RAD;
    var sinAlt = Math.sin(phi) * Math.sin(decR) + Math.cos(phi) * Math.cos(decR) * Math.cos(ha);
    var elevasi = Math.asin(Math.max(-1, Math.min(1, sinAlt))) / RAD;
    var cosH0 = Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(decR)));
    var ha0Deg = Math.acos(cosH0) / RAD;
    return {
      elevasi: elevasi,
      terbit: Math.max(0, Math.min(1440, solarNoonMin - ha0Deg * 4)),
      terbenam: Math.max(0, Math.min(1440, solarNoonMin + ha0Deg * 4)),
      siang: elevasi > 0,
      senja: elevasi <= 0 && elevasi >= -10,
      malam: elevasi < -10
    };
  }

  /* Hash deterministik supaya cuaca konsisten tapi bervariasi per hari & lokasi */
  function hash(seed) {
    var x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function hitungCuaca(hari, menitLokal, lat, lon, medan) {
    var la = typeof lat === 'number' ? lat : -6.2;
    var absLat = Math.abs(la);
    var mInfo = musimInfo(hari, la);
    var blokJam = Math.floor((menitLokal || 0) / 180);
    var r = hash(hari * 3.17 + blokJam * 1.91 + Math.round(la) * 0.37 + Math.round(lon || 0) * 0.13);
    var rAngin = hash(hari * 7.13 + blokJam * 2.41 + Math.round(lon || 0) * 0.51);

    var suhuDasar = 30 - absLat * 0.48;
    if (!mInfo.tropis) {
      if (mInfo.id === 'panas') suhuDasar += 8;
      else if (mInfo.id === 'dingin') suhuDasar -= 12;
      else if (mInfo.id === 'semi') suhuDasar += 1;
      else suhuDasar -= 2;
    }
    if (medan === 'gunung') suhuDasar -= 7;
    if (medan === 'gurun') suhuDasar += 6;
    var diurnal = -4.2 * Math.cos(((menitLokal - 150) / 1440) * Math.PI * 2);
    var suhu = Math.round(suhuDasar + diurnal + (r - 0.5) * 4);

    var jenis = 'cerah', nama = 'Cerah', ikon = '☀️', batasV = 1.0, vis = 1.0, dragMult = 1.0;
    var angin = Math.round(6 + rAngin * 22); // km/jam

    if (suhu <= 1 && r > 0.45) {
      jenis = 'salju'; nama = r > 0.8 ? 'Salju Lebat' : 'Salju Ringan'; ikon = '❄️';
      batasV = r > 0.8 ? 0.68 : 0.82; vis = r > 0.8 ? 0.5 : 0.72; dragMult = 1.12;
      angin = Math.round(14 + rAngin * 28);
    } else if (mInfo.id === 'hujan' && r > 0.52) {
      if (r > 0.88) {
        jenis = 'badai'; nama = 'Badai Angin & Hujan'; ikon = '⛈️';
        batasV = 0.62; vis = 0.45; dragMult = 1.24; angin = Math.round(48 + rAngin * 36);
      } else {
        jenis = 'hujan'; nama = 'Hujan Lebat'; ikon = '🌧️';
        batasV = 0.78; vis = 0.68; dragMult = 1.1; angin = Math.round(20 + rAngin * 24);
      }
    } else if (r > 0.86 && medan !== 'gurun') {
      jenis = 'kabut'; nama = 'Kabut Tebal'; ikon = '🌫️';
      batasV = 0.74; vis = 0.42; dragMult = 1.02;
    } else if (r > 0.74 && medan !== 'gurun') {
      jenis = 'hujan'; nama = 'Hujan Ringan'; ikon = '🌦️';
      batasV = 0.88; vis = 0.8; dragMult = 1.05;
    } else if (r > 0.48) {
      jenis = 'berawan'; nama = 'Berawan'; ikon = '⛅';
      batasV = 0.98; vis = 0.92; dragMult = 1.0;
    }

    return {
      jenis: jenis,
      nama: nama,
      ikon: ikon,
      suhu: suhu,
      anginKmh: angin,
      musim: mInfo.nama,
      musimId: mInfo.id,
      batasVMult: batasV,
      vis: vis,
      dragMult: dragMult
    };
  }

  g.MAG_CUACA = {
    hariDalamTahun: hariDalamTahun,
    musimInfo: musimInfo,
    matahari: matahari,
    hitungCuaca: hitungCuaca
  };
})(typeof window !== 'undefined' ? window : globalThis);
