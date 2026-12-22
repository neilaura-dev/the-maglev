/* armada_maglev.js — Katalog armada HSR & Maglev dengan spesifikasi nyata, biaya sertifikasi masinis, sewa operasional, & harga beli unit. */
(function (g) {
  'use strict';

  var ARMADA = [
    {
      id: 'hsr_e250',
      nama: 'AeroRail E250 (Rel Listrik)',
      kode: 'E250',
      tipe: 'hsr',
      labelTipe: 'Kereta Cepat Rel Baja (25 kV AC)',
      negaraAsal: 'id',
      vMax: 300,
      accel: 0.72,
      brakeRegen: 0.90,
      dayaMw: 8.8,
      kwhPerKmBase: 16.5,
      regenEff: 0.44,
      kapEko: 320,
      kapBis: 64,
      kapEks: 18,
      gerbong: 8,
      masaTon: 420,
      biayaSertifikasiRp: 0,
      syaratTripSertifikasi: 0,
      hargaRp: 185000000000,
      sewaPerTripRp: 14000000,
      rawatPerKmRp: 38000,
      ausRelMult: 0.85,
      ausMagnetMult: 0.65,
      warnaUtama: '#e2e8f0',
      warnaGaris: '#dc2626',
      warnaGlow: '#38bdf8',
      ket: 'Kereta cepat rel baja 300 km/jam dengan pantograf 25 kV AC. Hemat listrik, cocok untuk tugas awal masinis.'
    },
    {
      id: 'hsr_cr350',
      nama: 'Nusantara CR350 (Kelas Whoosh)',
      kode: 'CR350',
      tipe: 'hsr',
      labelTipe: 'Kereta Cepat Rel Baja (25 kV AC)',
      negaraAsal: 'cn',
      vMax: 350,
      accel: 0.84,
      brakeRegen: 1.02,
      dayaMw: 10.4,
      kwhPerKmBase: 19.2,
      regenEff: 0.48,
      kapEko: 410,
      kapBis: 112,
      kapEks: 32,
      gerbong: 8,
      masaTon: 455,
      biayaSertifikasiRp: 4500000,
      syaratTripSertifikasi: 0,
      hargaRp: 340000000000,
      sewaPerTripRp: 24000000,
      rawatPerKmRp: 48000,
      ausRelMult: 0.95,
      ausMagnetMult: 0.80,
      warnaUtama: '#f8fafc',
      warnaGaris: '#0284c7',
      warnaGlow: '#22d3ee',
      ket: 'Kereta cepat 350 km/jam setara CR400AF Whoosh. Kapasitas 554 penumpang dengan 3 kelas lengkap.'
    },
    {
      id: 'mag_tr430',
      nama: 'TransMag TR430 (Maglev EMS)',
      kode: 'TR430',
      tipe: 'maglev',
      labelTipe: 'Maglev Elektromagnetik (Tanpa Roda)',
      negaraAsal: 'de',
      vMax: 430,
      accel: 1.08,
      brakeRegen: 1.24,
      dayaMw: 16.0,
      kwhPerKmBase: 26.5,
      regenEff: 0.55,
      kapEko: 340,
      kapBis: 120,
      kapEks: 48,
      gerbong: 6,
      masaTon: 310,
      biayaSertifikasiRp: 12000000,
      syaratTripSertifikasi: 1,
      hargaRp: 720000000000,
      sewaPerTripRp: 45000000,
      rawatPerKmRp: 68000,
      ausRelMult: 0.50,
      ausMagnetMult: 1.15,
      warnaUtama: '#f1f5f9',
      warnaGaris: '#2563eb',
      warnaGlow: '#38bdf8',
      ket: 'Maglev levitasi elektromagnetik 430 km/jam (inspirasi Shanghai Transrapid). Melayang tanpa gesekan roda.'
    },
    {
      id: 'mag_l0_505',
      nama: 'SCMaglev L0-505 (Superkonduktor)',
      kode: 'L0-505',
      tipe: 'maglev',
      labelTipe: 'SCMaglev Kriogenik (Helium Cair)',
      negaraAsal: 'jp',
      vMax: 505,
      accel: 1.25,
      brakeRegen: 1.38,
      dayaMw: 22.0,
      kwhPerKmBase: 33.0,
      regenEff: 0.60,
      kapEko: 480,
      kapBis: 180,
      kapEks: 68,
      gerbong: 10,
      masaTon: 340,
      biayaSertifikasiRp: 24000000,
      syaratTripSertifikasi: 3,
      hargaRp: 1350000000000,
      sewaPerTripRp: 80000000,
      rawatPerKmRp: 92000,
      ausRelMult: 0.42,
      ausMagnetMult: 1.35,
      warnaUtama: '#ffffff',
      warnaGaris: '#0369a1',
      warnaGlow: '#67e8f9',
      ket: 'SCMaglev 505 km/jam terinspirasi Chuo Shinkansen Jepang. Kapasitas 728 penumpang, ideal rute jarak jauh.'
    },
    {
      id: 'mag_hx620',
      nama: 'HyperMaglev VX-600 (Generasi Baru)',
      kode: 'VX-600',
      tipe: 'maglev',
      labelTipe: 'Maglev LSM Kecepatan Ultra',
      negaraAsal: 'jp',
      vMax: 600,
      accel: 1.45,
      brakeRegen: 1.56,
      dayaMw: 29.0,
      kwhPerKmBase: 41.0,
      regenEff: 0.64,
      kapEko: 520,
      kapBis: 220,
      kapEks: 110,
      gerbong: 12,
      masaTon: 325,
      biayaSertifikasiRp: 42000000,
      syaratTripSertifikasi: 6,
      hargaRp: 2450000000000,
      sewaPerTripRp: 135000000,
      rawatPerKmRp: 128000,
      ausRelMult: 0.38,
      ausMagnetMult: 1.55,
      warnaUtama: '#0f172a',
      warnaGaris: '#22d3ee',
      warnaGlow: '#a78bfa',
      ket: 'Maglev 600 km/jam berkapasitas 850 penumpang. Membutuhkan pengereman jauh lebih awal saat mendekati stasiun.'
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
