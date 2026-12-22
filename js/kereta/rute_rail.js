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

  /* Deteksi tegangan / sistem listrik kereta cepat per negara */
  function sistemListrikNegara(neg, armada) {
    if (armada && armada.tipe === 'maglev') return 'LSM Guideway (3–20 kV)';
    var map = {
      id: '25 kV 50Hz AC', cn: '25 kV 50Hz AC', jp: '25 kV 50/60Hz AC', kr: '25 kV 60Hz AC',
      fr: '25 kV 50Hz AC', es: '25 kV 50Hz AC', gb: '25 kV 50Hz AC', it: '25 kV 50Hz AC',
      de: '15 kV 16.7Hz AC', ch: '15 kV 16.7Hz AC', at: '15 kV 16.7Hz AC', se: '15 kV 16.7Hz AC', no: '15 kV 16.7Hz AC',
      nl: '25 kV / 1.5 kV DC', be: '25 kV / 3 kV DC', my: '25 kV 50Hz AC', th: '25 kV 50Hz AC', sg: '25 kV 50Hz AC',
      us: '25 kV 60Hz AC', tr: '25 kV 50Hz AC', sa: '25 kV 50Hz AC', ru: '25 kV 50Hz AC', 'in': '25 kV 50Hz AC'
    };
    return map[neg || 'id'] || '25 kV 50Hz AC';
  }

  /* Buat objek koridor/rute rel cepat antara 2 stasiun dengan deteksi perbatasan negara & selat/terowongan */
  function buatRute(dariId, keId, armada) {
    var a = typeof dariId === 'object' ? dariId : cariStasiun(dariId);
    var b = typeof keId === 'object' ? keId : cariStasiun(keId);
    if (!a || !b || a.id === b.id) return null;

    var kmGaris = Math.max(12, haversineKm(a.lat, a.lon, b.lat, b.lon));
    var kmRel = Math.round(kmGaris * 1.12); // sedikit lebih lurus dari jalan raya
    var lintasNegara = a.neg !== b.neg;

    // Deteksi terowongan/jembatan bawah laut untuk rute antarpulau/selat terkenal
    var pA = (a.prov || '').toLowerCase(), pB = (b.prov || '').toLowerCase();
    var lintasLaut = false;
    var namaTerowongan = '';
    if (a.neg === 'id' && b.neg === 'id') {
      var jawaA = /jakarta|banten|jawa|yogyakarta/.test(pA), jawaB = /jakarta|banten|jawa|yogyakarta/.test(pB);
      var sumA = /aceh|sumat|riau|jambi|bengkulu|lampung|bangka|kepri/.test(pA), sumB = /aceh|sumat|riau|jambi|bengkulu|lampung|bangka|kepri/.test(pB);
      var baliA = /bali|nusa tenggara/.test(pA), baliB = /bali|nusa tenggara/.test(pB);
      if ((jawaA && sumB) || (sumA && jawaB)) { lintasLaut = true; namaTerowongan = 'Terowongan Bawah Laut Selat Sunda'; }
      else if ((jawaA && baliB) || (baliA && jawaB)) { lintasLaut = true; namaTerowongan = 'Jembatan/Terowongan Selat Bali'; }
      else if (a.medan === 'pulau' || b.medan === 'pulau') { lintasLaut = true; namaTerowongan = 'Koridor Bawah Laut Antar-Pulau'; }
    } else if ((a.neg === 'gb' && b.neg === 'fr') || (a.neg === 'fr' && b.neg === 'gb')) {
      lintasLaut = true; namaTerowongan = 'Channel Tunnel (Eurotunnel)';
    } else if ((a.neg === 'id' && (b.neg === 'sg' || b.neg === 'my')) || (b.neg === 'id' && (a.neg === 'sg' || a.neg === 'my'))) {
      lintasLaut = true; namaTerowongan = 'Terowongan Selat Malaka / Singapura';
    } else if (kmRel > 450 && (a.medan === 'pesisir' && b.medan === 'pesisir') && lintasNegara) {
      lintasLaut = true; namaTerowongan = 'Terowongan Bawah Laut Internasional';
    }

    // Cari nama pos lintas batas dari KK_LN.POS jika relevan
    var posInfo = null;
    if (lintasNegara && g.KK_LN && g.KK_LN.POS) {
      posInfo = g.KK_LN.POS.find(function (p) {
        var ns = [p.neg, p.neg2 || 'id'];
        return (ns.indexOf(a.neg) >= 0 && ns.indexOf(b.neg) >= 0);
      }) || null;
    }

    // Estimasi waktu tempuh jadwal realistis (termasuk akselerasi, deselerasi, & dwell stasiun)
    var vCruise = Math.max(150, (armada ? armada.vMax : 300) * (lintasLaut ? 0.80 : 0.88));
    var menitJadwal = Math.max(14, Math.round((kmRel / vCruise) * 60 + 6 + (lintasNegara ? 4 : 0)));

    return {
      id: a.id + '__' + b.id,
      dari: a,
      ke: b,
      km: kmRel,
      lintasNegara: lintasNegara,
      lintasLaut: lintasLaut,
      namaTerowongan: namaTerowongan,
      batasFraksi: lintasNegara ? (0.42 + (kmRel % 17) / 100) : -1,
      posNama: posInfo ? posInfo.nama : (lintasNegara ? ('Pos Imigrasi Rel ' + a.namaNeg + ' ↔ ' + b.namaNeg) : ''),
      sistemListrikA: sistemListrikNegara(a.neg, armada),
      sistemListrikB: sistemListrikNegara(b.neg, armada),
      menitJadwal: menitJadwal,
      medan: lintasLaut ? 'pesisir'
        : b.medan === 'gunung' || a.medan === 'gunung' ? 'gunung'
        : b.medan === 'gurun' || a.medan === 'gurun' ? 'gurun'
        : b.medan === 'pesisir' || b.medan === 'pantai' ? 'pesisir'
        : 'kota',
      terowongan: lintasLaut || (kmRel > 280 && (b.medan === 'gunung' || a.medan === 'gunung'))
    };
  }

  /* Rekomendasi rute memprioritaskan kota besar / hub populer dengan jarak HSR ideal */
  function rekomendasiRute(dariId, armada, maks) {
    var asal = cariStasiun(dariId);
    if (!asal) return [];
    var list = semuaStasiun();
    var domestik = [], intl = [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (s.id === asal.id) continue;
      if ((s.pop || 0) < 60000 && POPULER_IDS.indexOf(s.id) < 0) continue; // hindari pulau/desa kecil dari rekomendasi utama
      var d = haversineKm(asal.lat, asal.lon, s.lat, s.lon);
      if (d < 45 || d > 2200) continue;
      // Skor popularitas: utamakan hub utama / ibu kota provinsi & negara berpenduduk besar
      var isHub = POPULER_IDS.indexOf(s.id) >= 0;
      var isKotaBesar = /^Kota\s/i.test(s.kota);
      var popSkor = Math.log10(Math.max(50000, s.pop || 100000));
      var distSkor = 1.0 - Math.min(0.45, Math.abs(d - 320) / 1600);
      var skor = popSkor * 1.8 + distSkor * 1.4 + (isKotaBesar ? 2.0 : 0) + (isHub ? 6.5 : 0);
      if (s.neg === asal.neg && d <= 1200) domestik.push({ s: s, d: d, skor: skor });
      else if (s.neg !== asal.neg && d <= 2000) intl.push({ s: s, d: d, skor: skor - d * 0.0008 });
    }
    domestik.sort(function (x, y) { return y.skor - x.skor; });
    intl.sort(function (x, y) { return y.skor - x.skor; });

    var pilih = [];
    var used = {};
    domestik.slice(0, 7).forEach(function (x) { if (!used[x.s.id]) { used[x.s.id] = 1; pilih.push(x.s); } });
    var negUsed = {};
    intl.forEach(function (x) {
      if (pilih.length >= (maks || 12)) return;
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
    sistemListrikNegara: sistemListrikNegara,
    semuaStasiun: semuaStasiun,
    cariStasiun: cariStasiun,
    stasiunPopuler: stasiunPopuler,
    cariFilter: cariFilter,
    buatRute: buatRute,
    rekomendasiRute: rekomendasiRute,
    posisiDiRute: posisiDiRute
  };
})(typeof window !== 'undefined' ? window : globalThis);
