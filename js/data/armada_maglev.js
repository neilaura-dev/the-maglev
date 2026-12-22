/* armada_maglev.js — Katalog rangkaian kereta cepat (HSR) & Maglev dunia untuk The Maglev.
   Data spesifikasi terinspirasi dari armada nyata (KCIC Whoosh/CR400AF, Shinkansen E5, Shanghai TR08, Chuo L0 SCMaglev, HyperMaglev). */
(function (g) {
  'use strict';

  var ARMADA = [
    {
      id: 'hsr_e250',
      nama: 'AeroRail E250 Komuter Cepat',
      kode: 'E250',
      tipe: 'hsr',
      labelTipe: 'Rel Listrik (HSR)',
      negaraAsal: 'id',
      vMax: 300,           // km/jam
      accel: 0.72,         // m/s²
      brakeRegen: 0.85,    // m/s²
      dayaMw: 8.8,         // MW
      kwhPerKmBase: 16.5,  // kWh/km di jelajah standar
      regenEff: 0.42,      // fraksi energi rem yang kembali ke grid
      kapEko: 320,
      kapBis: 64,
      kapEks: 18,
      gerbong: 8,
      masaTon: 420,
      hargaRp: 185000000000, // Rp 185 Miliar (simulasi pembelian perusahaan)
      sewaHarianRp: 24000000,
      rawatPerKmRp: 38000,
      ausRelMult: 0.85,
      ausMagnetMult: 0.7,
      karierMin: 0,
      warnaUtama: '#e2e8f0',
      warnaGaris: '#ef4444',
      warnaGlow: '#38bdf8',
      ket: 'Kereta cepat 300 km/jam untuk pemula. Andal, hemat listrik, cocok koridor antarkota.'
    },
    {
      id: 'hsr_cr350',
      nama: 'Nusantara CR350 Express',
      kode: 'CR350',
      tipe: 'hsr',
      labelTipe: 'Rel Listrik (HSR)',
      negaraAsal: 'cn',
      vMax: 350,
      accel: 0.82,
      brakeRegen: 0.96,
      dayaMw: 10.4,
      kwhPerKmBase: 19.2,
      regenEff: 0.48,
      kapEko: 410,
      kapBis: 112,
      kapEks: 32,
      gerbong: 8,
      masaTon: 455,
      hargaRp: 340000000000,
      sewaHarianRp: 42000000,
      rawatPerKmRp: 48000,
      ausRelMult: 0.95,
      ausMagnetMult: 0.85,
      karierMin: 0,
      warnaUtama: '#f8fafc',
      warnaGaris: '#0ea5e9',
      warnaGlow: '#22d3ee',
      ket: 'Kelas 350 km/jam terinspirasi Whoosh/Fuxing. Rasio penumpang Bisnis & Eksekutif tinggi.'
    },
    {
      id: 'mag_tr430',
      nama: 'TransMag TR430 Levitasi',
      kode: 'TR430',
      tipe: 'maglev',
      labelTipe: 'Maglev EMS',
      negaraAsal: 'de',
      vMax: 430,
      accel: 1.08,
      brakeRegen: 1.18,
      dayaMw: 16.0,
      kwhPerKmBase: 26.5,
      regenEff: 0.54,
      kapEko: 340,
      kapBis: 120,
      kapEks: 48,
      gerbong: 6,
      masaTon: 310,
      hargaRp: 720000000000,
      sewaHarianRp: 85000000,
      rawatPerKmRp: 68000,
      ausRelMult: 0.55, // tanpa kontak roda-rel
      ausMagnetMult: 1.15,
      karierMin: 1,
      warnaUtama: '#f1f5f9',
      warnaGaris: '#2563eb',
      warnaGlow: '#38bdf8',
      ket: 'Maglev elektromagnetik 430 km/jam tanpa gesekan roda. Akselerasi tajam & suspensi halus.'
    },
    {
      id: 'mag_l0_505',
      nama: 'SCMaglev L0-505 Kriogenik',
      kode: 'L0-505',
      tipe: 'maglev',
      labelTipe: 'SCMaglev Superkonduktor',
      negaraAsal: 'jp',
      vMax: 505,
      accel: 1.24,
      brakeRegen: 1.32,
      dayaMw: 22.0,
      kwhPerKmBase: 33.0,
      regenEff: 0.58,
      kapEko: 480,
      kapBis: 180,
      kapEks: 68,
      gerbong: 10,
      masaTon: 340,
      hargaRp: 1350000000000,
      sewaHarianRp: 155000000,
      rawatPerKmRp: 92000,
      ausRelMult: 0.45,
      ausMagnetMult: 1.35,
      karierMin: 1,
      warnaUtama: '#ffffff',
      warnaGaris: '#0284c7',
      warnaGlow: '#67e8f9',
      ket: 'Superkonduktor 505 km/jam terinspirasi Chuo Shinkansen. Nyaman untuk rute lintas negara.'
    },
    {
      id: 'mag_hx620',
      nama: 'HyperMaglev VX-620 Sovereign',
      kode: 'VX-620',
      tipe: 'maglev',
      labelTipe: 'Hyper-Maglev Generasi Baru',
      negaraAsal: 'jp',
      vMax: 620,
      accel: 1.48,
      brakeRegen: 1.55,
      dayaMw: 30.0,
      kwhPerKmBase: 42.0,
      regenEff: 0.64,
      kapEko: 520,
      kapBis: 220,
      kapEks: 110,
      gerbong: 12,
      masaTon: 325,
      hargaRp: 2450000000000,
      sewaHarianRp: 260000000,
      rawatPerKmRp: 128000,
      ausRelMult: 0.40,
      ausMagnetMult: 1.60,
      karierMin: 2,
      warnaUtama: '#0f172a',
      warnaGaris: '#22d3ee',
      warnaGlow: '#a78bfa',
      ket: 'Flagship 620 km/jam untuk koridor benua. Konsumsi kWh besar tapi tarif tiket Eksekutif luar biasa.'
    }
  ];

  var KELAS_PENUMPANG = {
    eko: { id: 'eko', nama: 'Ekonomi', singkat: 'EKO', multHarga: 1.0, sensNyaman: 0.75, sensOtp: 0.85, warna: '#38bdf8' },
    bis: { id: 'bis', nama: 'Bisnis', singkat: 'BIS', multHarga: 1.75, sensNyaman: 1.15, sensOtp: 1.15, warna: '#f59e0b' },
    eks: { id: 'eks', nama: 'Eksekutif / First', singkat: 'EKS', multHarga: 3.10, sensNyaman: 1.65, sensOtp: 1.55, warna: '#a78bfa' }
  };

  function cariArmada(id) {
    for (var i = 0; i < ARMADA.length; i++) if (ARMADA[i].id === id) return ARMADA[i];
    return ARMADA[0];
  }

  function totalKapasitas(a) {
    return (a.kapEko || 0) + (a.kapBis || 0) + (a.kapEks || 0);
  }

  g.MAG_ARMADA = {
    DAFTAR: ARMADA,
    KELAS: KELAS_PENUMPANG,
    cari: cariArmada,
    totalKapasitas: totalKapasitas
  };
})(typeof window !== 'undefined' ? window : globalThis);
