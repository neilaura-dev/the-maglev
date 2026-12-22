/* uang.js — Bank Dunia, dompet multi-valas, kurs FX, kredit/cicilan, & tarif tiket 3 kelas The Maglev */
(function (g) {
  'use strict';

  function formatRp(n) {
    var v = Math.round(Number(n) || 0);
    var sign = v < 0 ? '-' : '';
    var abs = Math.abs(v);
    if (abs >= 1e12) return sign + 'Rp' + (abs / 1e12).toFixed(2).replace('.', ',') + 'T';
    if (abs >= 1e9) return sign + 'Rp' + (abs / 1e9).toFixed(2).replace('.', ',') + 'M';
    if (abs >= 1e6) return sign + 'Rp' + (abs / 1e6).toFixed(1).replace('.', ',') + 'jt';
    return sign + 'Rp' + abs.toLocaleString('id-ID');
  }

  function formatLokal(rpJml, neg) {
    if (!g.KK_LN || !neg || neg === 'id') return formatRp(rpJml);
    return g.KK_LN.formatDariRp(rpJml, neg);
  }

  function formatDuaMata(rpJml, neg) {
    if (!neg || neg === 'id') return formatRp(rpJml);
    return formatLokal(rpJml, neg) + ' (' + formatRp(rpJml) + ')';
  }

  /* Tarif tiket dasar realistis dalam Rupiah per km menurut indeks negara & kelas */
  function tarifDasarPerKmRp(neg) {
    var idx = (g.KK_LN && g.KK_LN.indeksHargaNegara) ? g.KK_LN.indeksHargaNegara(neg) : 1.0;
    return Math.round(1450 * Math.max(0.75, Math.min(3.8, idx * 0.92)));
  }

  function estimasiHargaTiket(km, neg, kelasId, multTarif) {
    var k = (g.MAG_ARMADA && g.MAG_ARMADA.KELAS[kelasId]) || { multHarga: 1.0 };
    var dkm = tarifDasarPerKmRp(neg);
    var base = Math.max(55000, km * dkm);
    var mult = typeof multTarif === 'number' ? multTarif : 1.0;
    return Math.round((base * k.multHarga * mult) / 1000) * 1000;
  }

  /* Hitung okupansi penumpang 3 kelas berdasarkan jarak, populasi, hari libur, tarif, dan reputasi */
  function generatePenumpang(S, rute, armada, multTarif) {
    var popA = (rute.dari && rute.dari.pop) || 500000;
    var popB = (rute.ke && rute.ke.pop) || 500000;
    var skorPop = Math.min(1.45, Math.max(0.65, Math.log10(Math.max(10000, popA + popB)) / 6.3));
    var liburMult = 1.0;
    if (g.KK_KAL && g.KK_KAL.apakahLibur && S.waktu) {
      var l = g.KK_KAL.apakahLibur(S.waktu.hari);
      if (l && l.length) liburMult = 1.28;
    }
    var repMult = Math.max(0.55, Math.min(1.3, (S.statistik.reputasi || 75) / 78));
    var mTar = typeof multTarif === 'number' ? multTarif : 1.0;
    var intlBonus = rute.lintasNegara ? 1.18 : 1.0;

    function isiKelas(kap, elastisitas, faktorDasar) {
      var hargaEffect = Math.max(0.18, Math.min(1.25, 1.0 - (mTar - 1.0) * elastisitas));
      var rasio = Math.min(0.99, Math.max(0.18, faktorDasar * skorPop * liburMult * repMult * intlBonus * hargaEffect * (0.85 + Math.random() * 0.28)));
      return Math.max(1, Math.round(kap * rasio));
    }

    var eko = isiKelas(armada.kapEko, 1.15, 0.74);
    var bis = isiKelas(armada.kapBis, 0.78, 0.62);
    var eks = isiKelas(armada.kapEks, 0.42, 0.48);

    var hEko = estimasiHargaTiket(rute.km, rute.dari.neg, 'eko', mTar);
    var hBis = estimasiHargaTiket(rute.km, rute.dari.neg, 'bis', mTar);
    var hEks = estimasiHargaTiket(rute.km, rute.dari.neg, 'eks', mTar);

    return {
      eko: eko, bis: bis, eks: eks,
      total: eko + bis + eks,
      hEko: hEko, hBis: hBis, hEks: hEks,
      pendapatanTiketRp: eko * hEko + bis * hBis + eks * hEks
    };
  }

  /* Hitung cicilan bulanan (anuitas) */
  function hitungCicilanBulanan(pokokRp, bungaTahunan, tenorBulan) {
    var r = (bungaTahunan || 0.085) / 12;
    var n = Math.max(1, tenorBulan || 12);
    if (r <= 0) return Math.round(pokokRp / n);
    return Math.round(pokokRp * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
  }

  function ajukanPinjaman(S, pokokRp, bankNama, neg, tenorBulan) {
    var maks = Math.max(150e9, (S.karier.tahap === 2 ? 3500e9 : S.karier.tahap === 1 ? 1200e9 : 300e9));
    var totalUtang = (S.uang.pinjaman || []).reduce(function (a, x) { return a + (x.sisa || 0); }, 0);
    if (pokokRp <= 0 || totalUtang + pokokRp > maks) {
      return { ok: false, pesan: 'Melebihi batas kredit karier saat ini (' + formatRp(maks) + ').' };
    }
    var bunga = S.karier.tahap >= 2 ? 0.068 : S.karier.tahap === 1 ? 0.082 : 0.095;
    var tenor = Math.max(6, Math.min(60, tenorBulan || 24));
    var cicilan = hitungCicilanBulanan(pokokRp, bunga, tenor);
    S.uang.pinjaman.push({
      id: 'ln_' + Date.now(),
      bank: bankNama || 'Bank Dunia',
      neg: neg || 'id',
      pokok: pokokRp,
      sisa: pokokRp,
      bunga: bunga,
      tenor: tenor,
      sisaBulan: tenor,
      cicilanBulanan: cicilan
    });
    S.uang.bankRp = Math.round((S.uang.bankRp || 0) + pokokRp);
    catatRiwayat(S, 'Pinjaman ' + (bankNama || 'Bank'), pokokRp);
    return { ok: true, cicilan: cicilan };
  }

  function bayarCicilanHarian(S) {
    if (!S.uang.pinjaman || !S.uang.pinjaman.length) return 0;
    var totalBayar = 0;
    S.uang.pinjaman.forEach(function (p) {
      if (p.sisa <= 0) return;
      var harian = Math.round(p.cicilanBulanan / 30);
      var bayar = Math.min(p.sisa, harian);
      S.uang.bankRp -= bayar;
      p.sisa = Math.max(0, p.sisa - bayar);
      totalBayar += bayar;
    });
    S.uang.pinjaman = S.uang.pinjaman.filter(function (p) { return p.sisa > 0; });
    if (totalBayar > 0) catatRiwayat(S, 'Cicilan Bank', -totalBayar);
    return totalBayar;
  }

  function tukarKeDompetLokal(S, neg, jumlahRp) {
    if (jumlahRp <= 0 || jumlahRp > S.uang.bankRp) return { ok: false, pesan: 'Saldo bank tidak mencukupi.' };
    var fee = Math.round(jumlahRp * 0.012);
    var bersih = jumlahRp - fee;
    S.uang.bankRp -= jumlahRp;
    var info = g.KK_LN.infoMataUang(neg);
    var dapat = g.KK_LN.dariRupiah(bersih, info);
    S.uang.valas = S.uang.valas || {};
    S.uang.valas[info.mata] = (S.uang.valas[info.mata] || 0) + dapat;
    catatRiwayat(S, 'Tukar ke ' + info.mata + ' (fee 1,2%)', -fee);
    return { ok: true, mata: info.mata, dapat: dapat, simbol: info.simbol, fee: fee };
  }

  function catatRiwayat(S, ket, jumlahRp) {
    S.uang.riwayat = S.uang.riwayat || [];
    S.uang.riwayat.unshift({ hari: S.waktu ? S.waktu.hari : 0, ket: ket, jumlah: Math.round(jumlahRp) });
    if (S.uang.riwayat.length > 35) S.uang.riwayat.length = 35;
  }

  g.MAG_UANG = {
    formatRp: formatRp,
    formatLokal: formatLokal,
    formatDuaMata: formatDuaMata,
    tarifDasarPerKmRp: tarifDasarPerKmRp,
    estimasiHargaTiket: estimasiHargaTiket,
    generatePenumpang: generatePenumpang,
    hitungCicilanBulanan: hitungCicilanBulanan,
    ajukanPinjaman: ajukanPinjaman,
    bayarCicilanHarian: bayarCicilanHarian,
    tukarKeDompetLokal: tukarKeDompetLokal,
    catatRiwayat: catatRiwayat
  };
})(typeof window !== 'undefined' ? window : globalThis);
