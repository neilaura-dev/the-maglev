/* uang.js — Bank Dunia, dompet multi-valas dua arah, kurs FX, kredit/cicilan realistis, & tarif tiket 3 kelas */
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

  /* Tarif tiket dasar realistis dalam Rupiah per km menurut indeks negara & kelas (referensi Whoosh JKT-BDG 142 km ~Rp200rb EKO) */
  function tarifDasarPerKmRp(neg) {
    var idx = (g.KK_LN && g.KK_LN.indeksHargaNegara) ? g.KK_LN.indeksHargaNegara(neg) : 1.0;
    return Math.round(1450 * Math.max(0.75, Math.min(3.8, idx * 0.92)));
  }

  function estimasiHargaTiket(km, neg, kelasId, multTarif) {
    var k = (g.MAG_ARMADA && g.MAG_ARMADA.KELAS[kelasId]) || { multHarga: 1.0 };
    var dkm = tarifDasarPerKmRp(neg);
    var base = Math.max(75000, km * dkm);
    var mult = typeof multTarif === 'number' ? multTarif : 1.0;
    return Math.round((base * k.multHarga * mult) / 1000) * 1000;
  }

  /* Hitung okupansi penumpang 3 kelas berdasarkan jarak, populasi, hari libur, tarif, dan reputasi */
  function generatePenumpang(S, rute, armada, multTarif) {
    var popA = (rute.dari && rute.dari.pop) || 500000;
    var popB = (rute.ke && rute.ke.pop) || 500000;
    var skorPop = Math.min(1.38, Math.max(0.62, Math.log10(Math.max(10000, popA + popB)) / 6.35));
    var liburMult = 1.0;
    if (g.KK_KAL && g.KK_KAL.apakahLibur && S.waktu) {
      var l = g.KK_KAL.apakahLibur(S.waktu.hari);
      if (l && l.length) liburMult = 1.24;
    }
    var repMult = Math.max(0.55, Math.min(1.25, ((S.statistik && S.statistik.reputasi) || 78) / 80));
    var mTar = typeof multTarif === 'number' ? multTarif : 1.0;
    var intlBonus = rute.lintasNegara ? 1.15 : 1.0;

    function isiKelas(kap, elastisitas, faktorDasar) {
      var hargaEffect = Math.max(0.18, Math.min(1.22, 1.0 - (mTar - 1.0) * elastisitas));
      var rasio = Math.min(0.98, Math.max(0.20, faktorDasar * skorPop * liburMult * repMult * intlBonus * hargaEffect * (0.86 + Math.random() * 0.24)));
      return Math.max(1, Math.round(kap * rasio));
    }

    var eko = isiKelas(armada.kapEko, 1.15, 0.72);
    var bis = isiKelas(armada.kapBis, 0.78, 0.58);
    var eks = isiKelas(armada.kapEks, 0.42, 0.46);

    var hEko = estimasiHargaTiket(rute.km, rute.dari.neg, 'eko', mTar);
    var hBis = estimasiHargaTiket(rute.km, rute.dari.neg, 'bis', mTar);
    var hEks = estimasiHargaTiket(rute.km, rute.dari.neg, 'eks', mTar);

    return {
      eko: eko, bis: bis, eks: eks,
      total: eko + bis + eks,
      hEko: hEko, hBis: hBis, hEks: hEks,
      pendapatanEkoRp: eko * hEko,
      pendapatanBisRp: bis * hBis,
      pendapatanEksRp: eks * hEks,
      pendapatanTiketRp: eko * hEko + bis * hBis + eks * hEks
    };
  }

  /* Limit kredit realistis sesuai tahap karier & OTP */
  function limitKredit(S) {
    var tahap = (S.karier && S.karier.tahap) || 0;
    var otpF = Math.max(0.75, Math.min(1.2, ((S.statistik && S.statistik.otpRata) || 85) / 90));
    var base = tahap >= 2 ? 600e9 : tahap === 1 ? 2.5e9 : 50e6;
    return Math.round(base * otpF);
  }

  function bungaTahunan(S) {
    var tahap = (S.karier && S.karier.tahap) || 0;
    return tahap >= 2 ? 0.072 : tahap === 1 ? 0.088 : 0.115;
  }

  /* Hitung cicilan bulanan (anuitas) */
  function hitungCicilanBulanan(pokokRp, bungaThn, tenorBulan) {
    var r = (bungaThn || 0.09) / 12;
    var n = Math.max(1, tenorBulan || 12);
    if (r <= 0) return Math.round(pokokRp / n);
    return Math.round(pokokRp * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
  }

  function ajukanPinjaman(S, pokokRp, bankNama, neg, tenorBulan) {
    var maks = limitKredit(S);
    var totalUtang = (S.uang.pinjaman || []).reduce(function (a, x) { return a + (x.sisa || 0); }, 0);
    if (pokokRp <= 0 || totalUtang + pokokRp > maks) {
      return { ok: false, pesan: 'Melebihi batas kredit karier saat ini (' + formatRp(maks) + ').' };
    }
    var bunga = bungaTahunan(S);
    var tenor = Math.max(6, Math.min(60, tenorBulan || 24));
    var cicilan = hitungCicilanBulanan(pokokRp, bunga, tenor);
    S.uang.pinjaman.push({
      id: 'ln_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      bank: bankNama || 'Bank Dunia',
      neg: neg || 'id',
      pokok: pokokRp,
      sisa: pokokRp,
      bunga: bunga,
      tenor: tenor,
      sisaHariJatuhTempo: 30,
      cicilanBulanan: cicilan
    });
    S.uang.bankRp = Math.round((S.uang.bankRp || 0) + pokokRp);
    catatRiwayat(S, 'Pencairan Kredit (' + (bankNama || 'Bank') + ')', pokokRp);
    return { ok: true, cicilan: cicilan, bunga: bunga };
  }

  function lunasiPinjaman(S, pinjamanId) {
    var idx = (S.uang.pinjaman || []).findIndex(function (p) { return p.id === pinjamanId; });
    if (idx < 0) return { ok: false, pesan: 'Pinjaman tidak ditemukan.' };
    var p = S.uang.pinjaman[idx];
    if (S.uang.bankRp < p.sisa) return { ok: false, pesan: 'Saldo kurang untuk melunasi ' + formatRp(p.sisa) };
    S.uang.bankRp -= p.sisa;
    var jml = p.sisa;
    S.uang.pinjaman.splice(idx, 1);
    catatRiwayat(S, 'Pelunasan Kredit (' + p.bank + ')', -jml);
    return { ok: true, lunas: jml };
  }

  /* Cicilan jatuh tempo tiap 30 hari game (bukan dipotong diam-diam setiap ganti hari) */
  function bayarCicilanHarian(S) {
    if (!S.uang.pinjaman || !S.uang.pinjaman.length) return 0;
    var totalBayar = 0;
    S.uang.pinjaman.forEach(function (p) {
      if (p.sisa <= 0) return;
      p.sisaHariJatuhTempo = (p.sisaHariJatuhTempo || 30) - 1;
      if (p.sisaHariJatuhTempo <= 0) {
        p.sisaHariJatuhTempo = 30;
        var bayar = Math.min(p.sisa, p.cicilanBulanan);
        S.uang.bankRp -= bayar;
        p.sisa = Math.max(0, p.sisa - bayar);
        totalBayar += bayar;
      }
    });
    S.uang.pinjaman = S.uang.pinjaman.filter(function (p) { return p.sisa > 0; });
    if (totalBayar > 0) catatRiwayat(S, 'Tagihan Cicilan Bulanan Bank', -totalBayar);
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
    S.uang.valas[info.mata] = Math.round(((S.uang.valas[info.mata] || 0) + dapat) * 100) / 100;
    catatRiwayat(S, 'Tukar Bank → ' + info.mata + ' (fee 1,2%)', -fee);
    return { ok: true, mata: info.mata, dapat: dapat, simbol: info.simbol, fee: fee };
  }

  function tukarValasKeBank(S, mata) {
    S.uang.valas = S.uang.valas || {};
    var sal = S.uang.valas[mata] || 0;
    if (sal <= 0) return { ok: false, pesan: 'Saldo ' + mata + ' kosong.' };
    var kurs = g.KK_LN.kursMata(mata);
    var kotorRp = Math.round(sal * kurs);
    var fee = Math.round(kotorRp * 0.012);
    var bersih = Math.max(0, kotorRp - fee);
    delete S.uang.valas[mata];
    S.uang.bankRp += bersih;
    catatRiwayat(S, 'Tukar ' + mata + ' → Bank IDR (fee 1,2%)', bersih);
    return { ok: true, bersihRp: bersih, fee: fee };
  }

  function catatRiwayat(S, ket, jumlahRp) {
    S.uang.riwayat = S.uang.riwayat || [];
    S.uang.riwayat.unshift({ hari: S.waktu ? S.waktu.hari : 0, ket: ket, jumlah: Math.round(jumlahRp) });
    if (S.uang.riwayat.length > 40) S.uang.riwayat.length = 40;
  }

  g.MAG_UANG = {
    formatRp: formatRp,
    formatLokal: formatLokal,
    formatDuaMata: formatDuaMata,
    tarifDasarPerKmRp: tarifDasarPerKmRp,
    estimasiHargaTiket: estimasiHargaTiket,
    generatePenumpang: generatePenumpang,
    limitKredit: limitKredit,
    bungaTahunan: bungaTahunan,
    hitungCicilanBulanan: hitungCicilanBulanan,
    ajukanPinjaman: ajukanPinjaman,
    lunasiPinjaman: lunasiPinjaman,
    bayarCicilanHarian: bayarCicilanHarian,
    tukarKeDompetLokal: tukarKeDompetLokal,
    tukarValasKeBank: tukarValasKeBank,
    catatRiwayat: catatRiwayat
  };
})(typeof window !== 'undefined' ? window : globalThis);
