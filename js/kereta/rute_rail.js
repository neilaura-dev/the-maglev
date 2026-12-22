/* rute_rail.js — Jaringan rel darat nyata di atas KK_WILAYAH (223 negara).
   Kereta HANYA menghubungkan kota dalam satu pulau/benua daratan yang sama
   (atau terowongan bawah laut nyata sempit seperti Selat Sunda & Channel Tunnel).
   Pindah pulau/benua jauh dilakukan via Pindah Hub (Pesawat/Feri), BUKAN kereta menyeberang laut! */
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

  /* Tentukan landmass / koridor rel darat nyata untuk setiap stasiun */
  var NEG_EURASIA = {
    sg:1, my:1, th:1, mm:1, la:1, kh:1, vn:1, bd:1, 'in':1, pk:1, np:1, bt:1,
    cn:1, hk:1, mo:1, kr:1, kp:1, mn:1, ru:1, kz:1, kg:1, uz:1, tm:1, tj:1, af:1,
    ir:1, iq:1, kw:1, jo:1, sa:1, ae:1, qa:1, om:1, ye:1, sy:1, lb:1, il:1, ps:1,
    tr:1, az:1, ge:1, am:1, by:1, ua:1, md:1, pl:1, cz:1, sk:1, hu:1, ro:1, bg:1,
    gr:1, mk:1, al:1, rs:1, me:1, ba:1, hr:1, si:1, at:1, ch:1, li:1, de:1, nl:1,
    be:1, lu:1, fr:1, mc:1, ad:1, es:1, pt:1, it:1, sm:1, va:1, dk:1, se:1, no:1, fi:1
  };
  var NEG_AFRIKA = {
    eg:1, ly:1, tn:1, dz:1, ma:1, eh:1, mr:1, sn:1, gm:1, gw:1, gn:1, sl:1, lr:1,
    ci:1, ml:1, bf:1, gh:1, tg:1, bj:1, ne:1, ng:1, td:1, cm:1, cf:1, gq:1, ga:1,
    cg:1, cd:1, sd:1, ss:1, et:1, er:1, dj:1, so:1, ke:1, ug:1, rw:1, bi:1, tz:1,
    ao:1, zm:1, mw:1, mz:1, zw:1, bw:1, na:1, za:1, sz:1, ls:1
  };
  var NEG_AM_UTARA = { us:1, ca:1, mx:1, gt:1, bz:1, sv:1, hn:1, ni:1, cr:1, pa:1 };
  var NEG_AM_SELATAN = { co:1, ve:1, gy:1, sr:1, gf:1, ec:1, pe:1, br:1, bo:1, py:1, cl:1, ar:1, uy:1 };

  function deteksiKoridor(id, neg, prov, lat, lon) {
    var p = String(prov || '').toLowerCase();
    var sId = String(id || '').toLowerCase();
    if (neg === 'id') {
      if (/jakarta|banten|jawa barat|jawa tengah|yogyakarta|jawa timur|dki/.test(p)) return { kode: 'id_jawa', nama: 'Pulau Jawa' };
      if (/aceh|sumatera utara|sumatera barat|riau|jambi|sumatera selatan|bengkulu|lampung/.test(p) && !/kepulauan riau|bangka/.test(p)) return { kode: 'id_sumatra', nama: 'Pulau Sumatra' };
      if (/kalimantan/.test(p)) return { kode: 'borneo', nama: 'Pulau Kalimantan / Borneo' };
      if (/sulawesi|gorontalo/.test(p)) return { kode: 'id_sulawesi', nama: 'Pulau Sulawesi' };
      if (/bali/.test(p)) return { kode: 'id_bali', nama: 'Pulau Bali' };
      if (/nusa tenggara barat/.test(p)) return { kode: 'id_ntb', nama: 'NTB (Lombok/Sumbawa)' };
      if (/nusa tenggara timur/.test(p)) return { kode: 'id_ntt', nama: 'NTT (Flores/Timor)' };
      if (/papua/.test(p)) return { kode: 'papua', nama: 'Pulau Papua' };
      if (/maluku/.test(p)) return { kode: 'id_maluku', nama: 'Kep. Maluku' };
      if (/kepulauan riau/.test(p)) return { kode: 'id_kepri', nama: 'Kep. Riau' };
      if (/bangka/.test(p)) return { kode: 'id_babel', nama: 'Bangka Belitung' };
      return { kode: 'id_lain_' + sId, nama: prov || 'Pulau Lain' };
    }
    if (neg === 'bn') return { kode: 'borneo', nama: 'Pulau Kalimantan / Borneo' };
    if (neg === 'my') {
      // Malaysia Timur (Sabah/Sarawak/Labuan) ada di Pulau Borneo (bujur > 108°)
      if (lon > 108 || /sarawak|sabah|labuan/.test(p)) return { kode: 'borneo', nama: 'Pulau Kalimantan / Borneo' };
      return { kode: 'eurasia', nama: 'Eurasia Daratan' };
    }
    if (neg === 'pg') return { kode: 'papua', nama: 'Pulau Papua' };
    if (neg === 'tl') return { kode: 'id_ntt', nama: 'Timor' };
    if (neg === 'jp') return { kode: 'jp_main', nama: 'Jepang (Honshu–Kyushu–Hokkaido)' };
    if (neg === 'gb' || neg === 'ie') return { kode: 'britania', nama: 'Kep. Britania' };
    if (neg === 'tw') return { kode: 'taiwan', nama: 'Pulau Taiwan' };
    if (neg === 'lk') return { kode: 'srilanka', nama: 'Sri Lanka' };
    if (neg === 'ph') return { kode: 'filipina', nama: 'Filipina' };
    if (neg === 'au') return { kode: 'australia', nama: 'Australia Daratan' };
    if (neg === 'nz') return { kode: 'nz', nama: 'Selandia Baru' };
    if (NEG_EURASIA[neg]) return { kode: 'eurasia', nama: 'Eurasia Daratan' };
    if (NEG_AFRIKA[neg]) return { kode: 'afrika', nama: 'Afrika Daratan' };
    if (NEG_AM_UTARA[neg]) return { kode: 'amerika_utara', nama: 'Amerika Utara & Tengah' };
    if (NEG_AM_SELATAN[neg]) return { kode: 'amerika_selatan', nama: 'Amerika Selatan' };
    return { kode: 'isl_' + neg, nama: (g.KK_LN ? g.KK_LN.namaNegara(neg) : neg.toUpperCase()) };
  }

  /* Pasangan koridor yang benar-benar terhubung jembatan/terowongan bawah laut sempit */
  var TEROWONGAN_NYATA = {
    'id_jawa|id_sumatra': 'Terowongan Bawah Laut Selat Sunda',
    'id_jawa|id_bali': 'Jembatan / Terowongan Selat Bali',
    'britania|eurasia': 'Channel Tunnel (Eurotunnel)'
  };
  function cekTerowongan(kA, kB) {
    if (kA === kB) return null;
    return TEROWONGAN_NYATA[kA + '|' + kB] || TEROWONGAN_NYATA[kB + '|' + kA] || null;
  }

  function bisaNaikKereta(a, b) {
    if (!a || !b || a.id === b.id) return false;
    if (a.koridor === b.koridor) return true;
    // Hanya izinkan terowongan bawah laut nyata jika jarak stasiun masuk akal (bukan lintas pulau jauh!)
    var tun = cekTerowongan(a.koridor, b.koridor);
    if (!tun) return false;
    var km = haversineKm(a.lat, a.lon, b.lat, b.lon);
    return km <= 650;
  }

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
      var namaSt = (kb.nama || id).replace(/^Kota\s+(Adm\.\s+)?/i, '').replace(/^Kab\.\s+/i, '');
      var kor = deteksiKoridor(id, neg, kb.prov || '', lat, lon);
      out.push({
        id: id,
        nama: 'Stasiun ' + namaSt,
        kota: kb.nama || id,
        prov: kb.prov || '',
        neg: neg,
        koridor: kor.kode,
        koridorNama: kor.nama,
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

  var POPULER_IDS = [
    'jakarta', 'bandung', 'cirebon', 'semarang', 'yogyakarta', 'surakarta', 'surabaya', 'malang', 'serang',
    'medan', 'palembang', 'padang', 'pekanbaru', 'bandaaceh', 'lampung',
    'pontianak', 'singkawang', 'palangkaraya', 'banjarmasin', 'balikpapan', 'samarinda', 'makassar', 'denpasar',
    'sg_central', 'my_kualalumpur', 'my_kuching', 'bn_bsb', 'th_bangkok', 'vn_hanoi', 'cn_beijing', 'cn_shanghai',
    'jp_tokyo', 'jp_osaka', 'kr_seoul', 'de_berlin', 'fr_paris', 'gb_london', 'ch_zurich', 'it_milan',
    'nl_amsterdam', 'es_madrid', 'tr_istanbul', 'sa_riyadh', 'ae_dubai', 'us_newyork', 'us_losangeles', 'au_sydney', 'br_saopaulo', 'eg_cairo', 'in_delhi'
  ];

  function stasiunPopuler() {
    var list = semuaStasiun();
    var map = {};
    list.forEach(function (s) { map[s.id] = s; });
    var res = [];
    POPULER_IDS.forEach(function (id) { if (map[id]) res.push(map[id]); });
    if (res.length < 18) {
      var names = ['Jakarta', 'Bandung', 'Semarang', 'Surabaya', 'Yogyakarta', 'Medan', 'Palembang', 'Pontianak', 'Makassar', 'Denpasar',
        'Singapore', 'Kuala Lumpur', 'Kuching', 'Bandar Seri Begawan', 'Bangkok', 'Tokyo', 'Osaka', 'Seoul', 'Beijing', 'Shanghai',
        'Berlin', 'Paris', 'London', 'Zurich', 'Milan', 'Madrid', 'Dubai', 'Riyadh', 'New York', 'Sydney'];
      var used = {};
      res.forEach(function (r) { used[r.id] = 1; });
      names.forEach(function (nm) {
        var found = list.find(function (s) { return !used[s.id] && s.kota.toLowerCase().indexOf(nm.toLowerCase()) >= 0; });
        if (found) { used[found.id] = 1; res.push(found); }
      });
    }
    return res;
  }

  function cariFilter(query, negFilter, limit, hanyaTersambungDariId) {
    var list = semuaStasiun();
    var asal = hanyaTersambungDariId ? cariStasiun(hanyaTersambungDariId) : null;
    var q = String(query || '').trim().toLowerCase();
    var out = [];
    var lim = limit || 50;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (asal && !bisaNaikKereta(asal, s)) continue;
      if (negFilter && negFilter !== 'all' && s.neg !== negFilter) continue;
      if (q && (s.kota + ' ' + s.prov + ' ' + s.namaNeg + ' ' + s.koridorNama + ' ' + s.id).toLowerCase().indexOf(q) === -1) continue;
      out.push(s);
      if (out.length >= lim) break;
    }
    return out;
  }

  function sistemListrikNegara(neg, armada) {
    if (armada && armada.tipe === 'maglev') return 'LSM Guideway (3–20 kV)';
    var map = {
      id: '25 kV 50Hz AC', cn: '25 kV 50Hz AC', jp: '25 kV 50/60Hz AC', kr: '25 kV 60Hz AC',
      fr: '25 kV 50Hz AC', es: '25 kV 50Hz AC', gb: '25 kV 50Hz AC', it: '25 kV 50Hz AC',
      de: '15 kV 16.7Hz AC', ch: '15 kV 16.7Hz AC', at: '15 kV 16.7Hz AC', se: '15 kV 16.7Hz AC', no: '15 kV 16.7Hz AC',
      my: '25 kV 50Hz AC', th: '25 kV 50Hz AC', sg: '25 kV 50Hz AC', bn: '25 kV 50Hz AC',
      us: '25 kV 60Hz AC', tr: '25 kV 50Hz AC', sa: '25 kV 50Hz AC', ru: '25 kV 50Hz AC', 'in': '25 kV 50Hz AC'
    };
    return map[neg || 'id'] || '25 kV 50Hz AC';
  }

  function buatRute(dariId, keId, armada) {
    var a = typeof dariId === 'object' ? dariId : cariStasiun(dariId);
    var b = typeof keId === 'object' ? keId : cariStasiun(keId);
    if (!a || !b || a.id === b.id) return null;
    if (!bisaNaikKereta(a, b)) return null; // KERETA TIDAK BOLEH LOMPAT LAUT JAUH!

    var kmGaris = Math.max(12, haversineKm(a.lat, a.lon, b.lat, b.lon));
    var kmRel = Math.round(kmGaris * 1.12);
    var lintasNegara = a.neg !== b.neg;
    var namaTerowongan = cekTerowongan(a.koridor, b.koridor) || '';
    var lintasLaut = !!namaTerowongan;

    var posInfo = null;
    if (lintasNegara && g.KK_LN && g.KK_LN.POS) {
      posInfo = g.KK_LN.POS.find(function (p) {
        var ns = [p.neg, p.neg2 || 'id'];
        return (ns.indexOf(a.neg) >= 0 && ns.indexOf(b.neg) >= 0);
      }) || null;
    }

    var vMaxArm = armada ? armada.vMax : 300;
    var segmen = bangunSegmen(kmRel, vMaxArm, lintasLaut, namaTerowongan, lintasNegara, lintasNegara ? (0.42 + (kmRel % 17) / 100) : -1, b.medan === 'gunung' || a.medan === 'gunung');
    // Hitung jadwal realistis langsung dari profil batas kecepatan tiap segmen + margin akselerasi/deselerasi
    var mSeg = 0;
    for (var si = 0; si < segmen.length; si++) {
      var sg = segmen[si];
      var len = Math.max(0, sg.sampai - sg.dari);
      var vEf = Math.max(65, sg.batasV * (sg.pendekatan ? 0.62 : 0.88));
      mSeg += (len / vEf) * 60;
    }
    var menitJadwal = Math.max(16, Math.round(mSeg + 5 + (lintasNegara ? 3 : 0)));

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
      segmen: segmen,
      medan: lintasLaut ? 'pesisir'
        : b.medan === 'gunung' || a.medan === 'gunung' ? 'gunung'
        : b.medan === 'gurun' || a.medan === 'gurun' ? 'gurun'
        : b.medan === 'pesisir' || b.medan === 'pantai' ? 'pesisir'
        : 'kota',
      terowongan: lintasLaut || (kmRel > 280 && (b.medan === 'gunung' || a.medan === 'gunung'))
    };
  }

  /* Bangun profil segmen jalur nyata: keluar stasiun, jalur utama, terowongan/tikungan, perbatasan, & pendekatan stasiun */
  function bangunSegmen(km, vMax, lintasLaut, namaTerowongan, lintasNegara, batasFraksi, gunung) {
    var seg = [];
    var kKeluar = Math.min(4, km * 0.08);
    var kMasuk = Math.max(kKeluar + 2, km - Math.min(8, km * 0.12));
    seg.push({ dari: 0, sampai: kKeluar, nama: 'Zona Wesel Keluar Stasiun', batasV: Math.min(vMax, 130), gradien: 0, terowongan: false });

    var tengah = [];
    if (lintasLaut) {
      var t1 = Math.max(kKeluar + 2, km * 0.35), t2 = Math.min(kMasuk - 2, km * 0.65);
      if (t2 > t1 + 2) tengah.push({ dari: t1, sampai: t2, nama: namaTerowongan || 'Terowongan Bawah Laut', batasV: Math.min(vMax, vMax >= 400 ? 340 : 250), gradien: -0.012, terowongan: true });
    } else if (gunung && km > 60) {
      var g1 = Math.max(kKeluar + 4, km * 0.30), g2 = Math.min(kMasuk - 4, km * 0.58);
      if (g2 > g1 + 4) tengah.push({ dari: g1, sampai: g2, nama: 'Tikungan & Terowongan Pegunungan', batasV: Math.min(vMax, 240), gradien: 0.015, terowongan: true });
    }
    if (lintasNegara && batasFraksi > 0) {
      var bPos = km * batasFraksi;
      var b1 = Math.max(kKeluar + 2, bPos - 5), b2 = Math.min(kMasuk - 2, bPos + 5);
      if (b2 > b1 + 1) tengah.push({ dari: b1, sampai: b2, nama: 'Zona Perbatasan & Transisi Listrik', batasV: Math.min(vMax, 160), gradien: 0, terowongan: false, batasNegara: true });
    }
    tengah.sort(function (x, y) { return x.dari - y.dari; });

    var cur = kKeluar;
    tengah.forEach(function (s) {
      if (s.dari > cur + 0.5) seg.push({ dari: cur, sampai: s.dari, nama: 'Jalur Utama Kecepatan Tinggi', batasV: vMax, gradien: 0, terowongan: false });
      if (s.sampai > cur) {
        seg.push({ dari: Math.max(cur, s.dari), sampai: s.sampai, nama: s.nama, batasV: s.batasV, gradien: s.gradien, terowongan: !!s.terowongan, batasNegara: !!s.batasNegara });
        cur = s.sampai;
      }
    });
    if (kMasuk > cur + 0.5) seg.push({ dari: cur, sampai: kMasuk, nama: 'Jalur Utama Kecepatan Tinggi', batasV: vMax, gradien: 0, terowongan: false });
    seg.push({ dari: kMasuk, sampai: km, nama: 'Zona Pendekatan Stasiun', batasV: Math.min(vMax, 140), gradien: 0, terowongan: false, pendekatan: true });
    return seg;
  }

  function segmenDi(rute, jarakKm) {
    if (!rute || !rute.segmen || !rute.segmen.length) {
      return { nama: 'Jalur Utama Kecepatan Tinggi', batasV: 300, gradien: 0, terowongan: false };
    }
    var d = Math.max(0, jarakKm || 0);
    for (var i = 0; i < rute.segmen.length; i++) {
      if (d <= rute.segmen[i].sampai) return rute.segmen[i];
    }
    return rute.segmen[rute.segmen.length - 1];
  }

  /* Rekomendasi HANYA kota yang terhubung jaringan rel darat nyata (atau terowongan sempit resmi) */
  function rekomendasiRute(dariId, armada, maks) {
    var asal = cariStasiun(dariId);
    if (!asal) return [];
    var list = semuaStasiun();
    var kandidat = [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!bisaNaikKereta(asal, s)) continue;
      if ((s.pop || 0) < 50000 && POPULER_IDS.indexOf(s.id) < 0) continue;
      var d = haversineKm(asal.lat, asal.lon, s.lat, s.lon);
      if (d < 30 || d > 2200) continue;
      var isHub = POPULER_IDS.indexOf(s.id) >= 0;
      var isKotaBesar = /^Kota\s/i.test(s.kota);
      var isSamaPulau = s.koridor === asal.koridor;
      var popSkor = Math.log10(Math.max(50000, s.pop || 100000));
      var distSkor = 1.0 - Math.min(0.45, Math.abs(d - 280) / 1500);
      var skor = popSkor * 1.8 + distSkor * 1.4 + (isKotaBesar ? 2.2 : 0) + (isHub ? 6.5 : 0) + (isSamaPulau ? 2.0 : 0);
      kandidat.push({ s: s, d: d, skor: skor });
    }
    kandidat.sort(function (x, y) { return y.skor - x.skor; });
    return kandidat.slice(0, maks || 12).map(function (x) { return buatRute(asal, x.s, armada); }).filter(Boolean);
  }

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
    bisaNaikKereta: bisaNaikKereta,
    sistemListrikNegara: sistemListrikNegara,
    segmenDi: segmenDi,
    semuaStasiun: semuaStasiun,
    cariStasiun: cariStasiun,
    stasiunPopuler: stasiunPopuler,
    cariFilter: cariFilter,
    buatRute: buatRute,
    rekomendasiRute: rekomendasiRute,
    posisiDiRute: posisiDiRute
  };
})(typeof window !== 'undefined' ? window : globalThis);
