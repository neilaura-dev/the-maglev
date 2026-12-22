/* rute_rail.js — Jaringan stasiun & koridor kereta cepat global di atas KK_WILAYAH (223 negara) & KK_RUTE */
(function (g) {
  'use strict';
  var CACHE_STASIUN = null;

  function haversineKm(lat1, lon1, lat2, lon2) {
    var R = 6371;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /* Bangun indeks stasiun utama dari seluruh 223 negara KK_WILAYAH */
  function semuaStasiun() {
    if (CACHE_STASIUN) return CACHE_STASIUN;
    var out = [];
    if (!g.KK_WILAYAH || !g.KK_WILAYAH.semuaKab) return out;
    var sk = g.KK_WILAYAH.semuaKab;
    var keys = Object.keys(sk);
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i];
      var kb = sk[id];
      if (!kb || !kb.kec || !kb.kec.length) continue;
      var k0 = kb.kec[0];
      var lat = typeof kb.lat === 'number' ? kb.lat : k0.lat;
      var lon = typeof kb.lon === 'number' ? kb.lon : k0.lon;
      if (typeof lat !== 'number' || typeof lon !== 'number') continue;
      var neg = (g.KK_LN && g.KK_LN.negaraKab) ? g.KK_LN.negaraKab(id) : 'id';
      var pop = (g.KK_WILAYAH.pendudukWilayah) ? g.KK_WILAYAH.pendudukWilayah(id) : 250000;
      var ibadah = (g.KK_WILAYAH.tempatIbadahTerdekat) ? g.KK_WILAYAH.tempatIbadahTerdekat(id, k0.id) : null;
      var namaSt = (kb.nama || id).replace(/^Kota\s+/i, '').replace(/^Kab\.\s+/i, '');
      out.push({
        id: id,
        nama: 'Stasiun ' + namaSt,
        kota: kb.nama || id,
        prov: kb.prov || '',
        neg: neg,
        bendera: g.KK_LN ? g.KK_LN.benderaNegara(neg) : '🏳️',
        namaNeg: g.KK_LN ? g.KK_LN.namaNegara(neg) : neg.toUpperCase(),
        lat: lat,
        lon: lon,
        medan: k0.medan || 'kota',
        pop: pop || 250000,
        desaContoh: (k0.desa && k0.desa.slice(0, 6)) || [],
        ibadah: ibadah && (ibadah.nama || ibadah) || ''
      });
    }
    CACHE_STASIUN = out;
    return out;
  }

  function cariStasiun(id) {
    var list = semuaStasiun();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || null;
  }

  /* Daftar stasiun awal kurasi: ibu kota populer Indonesia + dunia (tetap bisa cari semua 223 negara!) */
  var POPULER_IDS = [
    'jakarta', 'bandung', 'semarang', 'yogyakarta', 'surabaya', 'medan', 'makassar', 'denpasar', 'pontianak', 'palembang',
    'sg_central', 'my_kualalumpur', 'th_bangkok', 'vn_hanoi', 'cn_beijing', 'cn_shanghai', 'jp_tokyo', 'jp_osaka', 'kr_seoul',
    'de_berlin', 'fr_paris', 'gb_london', 'ch_zurich', 'it_milan', 'nl_amsterdam', 'es_madrid', 'tr_istanbul', 'sa_riyadh', 'ae_dubai',
    'us_newyork', 'us_losangeles', 'au_sydney', 'br_saopaulo', 'eg_cairo', 'za_johannesburg', 'in_delhi'
  ];

  function stasiunPopuler() {
    var list = semuaStasiun();
    var map = {};
    list.forEach(function (s) { map[s.id] = s; });
    var res = [];
    POPULER_IDS.forEach(function (id) { if (map[id]) res.push(map[id]); });
    // Fallback pencarian nama jika ID berbeda
    if (res.length < 18) {
      var names = ['Jakarta', 'Bandung', 'Semarang', 'Surabaya', 'Yogyakarta', 'Medan', 'Makassar', 'Denpasar', 'Pontianak',
        'Singapore', 'Kuala Lumpur', 'Bangkok', 'Tokyo', 'Osaka', 'Seoul', 'Beijing', 'Shanghai',
        'Berlin', 'Munich', 'Paris', 'London', 'Zurich', 'Milan', 'Madrid', 'Dubai', 'Riyadh', 'New York', 'Sydney'];
      var used = {};
      res.forEach(function (r) { used[r.id] = 1; });
      names.forEach(function (nm) {
        var found = list.find(function (s) { return !used[s.id] && s.kota.toLowerCase().indexOf(nm.toLowerCase()) >= 0; });
        if (found) { used[found.id] = 1; res.push(found); }
      });
    }
    return res;
  }

  function cariFilter(query, negFilter, limit) {
    var list = semuaStasiun();
    var q = String(query || '').trim().toLowerCase();
    var out = [];
    var lim = limit || 60;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (negFilter && negFilter !== 'all' && s.neg !== negFilter) continue;
      if (q && (s.kota + ' ' + s.prov + ' ' + s.namaNeg + ' ' + s.id).toLowerCase().indexOf(q) === -1) continue;
      out.push(s);
      if (out.length >= lim) break;
    }
    return out;
  }

  /* Buat objek koridor/rute rel cepat antara 2 stasiun dengan deteksi perbatasan negara */
  function buatRute(dariId, keId, armada) {
    var a = typeof dariId === 'object' ? dariId : cariStasiun(dariId);
    var b = typeof keId === 'object' ? keId : cariStasiun(keId);
    if (!a || !b || a.id === b.id) return null;

    var kmGaris = Math.max(12, haversineKm(a.lat, a.lon, b.lat, b.lon));
    var kmRel = Math.round(kmGaris * 1.12); // sedikit lebih lurus dari jalan raya
    var lintasNegara = a.neg !== b.neg;

    // Cari nama pos lintas batas dari KK_LN.POS jika relevan
    var posInfo = null;
    if (lintasNegara && g.KK_LN && g.KK_LN.POS) {
      posInfo = g.KK_LN.POS.find(function (p) {
        var ns = [p.neg, p.neg2 || 'id'];
        return (ns.indexOf(a.neg) >= 0 && ns.indexOf(b.neg) >= 0);
      }) || null;
    }

    // Estimasi waktu tempuh jadwal (menit game) agar OTP realistis
    var vRata = Math.max(160, (armada ? armada.vMax : 350) * 0.78);
    var menitJadwal = Math.max(12, Math.round((kmRel / vRata) * 60 + 4));

    return {
      id: a.id + '__' + b.id,
      dari: a,
      ke: b,
      km: kmRel,
      lintasNegara: lintasNegara,
      batasFraksi: lintasNegara ? (0.42 + (kmRel % 17) / 100) : -1,
      posNama: posInfo ? posInfo.nama : (lintasNegara ? ('Pos Imigrasi Rel ' + a.namaNeg + ' ↔ ' + b.namaNeg) : ''),
      menitJadwal: menitJadwal,
      medan: b.medan === 'gunung' || a.medan === 'gunung' ? 'gunung'
        : b.medan === 'gurun' || a.medan === 'gurun' ? 'gurun'
        : b.medan === 'pesisir' || b.medan === 'pantai' ? 'pesisir'
        : 'kota',
      terowongan: kmRel > 280 && (b.medan === 'gunung' || a.medan === 'gunung' || lintasNegara)
    };
  }

  /* Rekomendasi rute terdekat & rute internasional menarik dari stasiun saat ini */
  function rekomendasiRute(dariId, armada, maks) {
    var asal = cariStasiun(dariId);
    if (!asal) return [];
    var list = semuaStasiun();
    var domestik = [], intl = [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (s.id === asal.id) continue;
      var d = haversineKm(asal.lat, asal.lon, s.lat, s.lon);
      if (d < 25 || d > 2400) continue;
      if (s.neg === asal.neg && d <= 1200) domestik.push({ s: s, d: d });
      else if (s.neg !== asal.neg && d <= 2000) intl.push({ s: s, d: d });
    }
    domestik.sort(function (x, y) { return Math.abs(x.d - 240) - Math.abs(y.d - 240); });
    intl.sort(function (x, y) { return x.d - y.d; });

    var pilih = [];
    var used = {};
    domestik.slice(0, 6).forEach(function (x) { if (!used[x.s.id]) { used[x.s.id] = 1; pilih.push(x.s); } });
    var negUsed = {};
    intl.forEach(function (x) {
      if (pilih.length >= (maks || 10)) return;
      if (!negUsed[x.s.neg] && !used[x.s.id]) {
        negUsed[x.s.neg] = 1; used[x.s.id] = 1; pilih.push(x.s);
      }
    });
    return pilih.map(function (st) { return buatRute(asal, st, armada); }).filter(Boolean);
  }

  /* Interpolasi posisi koordinat kereta sepanjang rute */
  function posisiDiRute(rute, fraksi) {
    var t = Math.max(0, Math.min(1, fraksi || 0));
    var lat = rute.dari.lat + (rute.ke.lat - rute.dari.lat) * t;
    var lon = rute.dari.lon + (rute.ke.lon - rute.dari.lon) * t;
    var diNegaraTujuan = rute.lintasNegara && t >= rute.batasFraksi;
    var neg = diNegaraTujuan ? rute.ke.neg : rute.dari.neg;
    return {
      lat: lat,
      lon: lon,
      neg: neg,
      diNegaraTujuan: diNegaraTujuan,
      dekatBatas: rute.lintasNegara && t >= rute.batasFraksi - 0.12 && t < rute.batasFraksi,
      lewatBatas: rute.lintasNegara && t >= rute.batasFraksi
    };
  }

  g.MAG_RUTE = {
    haversineKm: haversineKm,
    semuaStasiun: semuaStasiun,
    cariStasiun: cariStasiun,
    stasiunPopuler: stasiunPopuler,
    cariFilter: cariFilter,
    buatRute: buatRute,
    rekomendasiRute: rekomendasiRute,
    posisiDiRute: posisiDiRute
  };
})(typeof window !== 'undefined' ? window : globalThis);
