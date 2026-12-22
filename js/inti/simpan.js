/* simpan.js — Sistem Save/Load 5 slot localStorage untuk The Maglev */
(function (g) {
  'use strict';
  var PREFIX = 'the_maglev_save_v1_';
  var SLOT_AKTIF = 'the_maglev_slot_aktif';
  var MAX_SLOT = 5;

  function simpan(slot, S) {
    var idx = Math.max(1, Math.min(MAX_SLOT, +slot || 1));
    try {
      var payload = {
        versi: 1,
        waktuSimpan: Date.now(),
        ringkas: {
          nama: S.pemain && S.pemain.nama || 'Masinis',
          stasiun: S.posisi && S.posisi.nama || 'Jakarta',
          negara: S.posisi && S.posisi.neg || 'id',
          karier: S.karier && S.karier.tahap || 0,
          saldoRp: S.uang && S.uang.bankRp || 0,
          hari: S.waktu && S.waktu.hari || 0,
          otp: S.statistik && S.statistik.otpRata || 100
        },
        state: S
      };
      localStorage.setItem(PREFIX + idx, JSON.stringify(payload));
      localStorage.setItem(SLOT_AKTIF, String(idx));
      return true;
    } catch (e) {
      return false;
    }
  }

  function muat(slot) {
    var idx = Math.max(1, Math.min(MAX_SLOT, +slot || 1));
    try {
      var raw = localStorage.getItem(PREFIX + idx);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.state) return null;
      localStorage.setItem(SLOT_AKTIF, String(idx));
      return parsed.state;
    } catch (e) {
      return null;
    }
  }

  function hapus(slot) {
    var idx = Math.max(1, Math.min(MAX_SLOT, +slot || 1));
    try { localStorage.removeItem(PREFIX + idx); return true; } catch (e) { return false; }
  }

  function daftarSlot() {
    var out = [];
    for (var i = 1; i <= MAX_SLOT; i++) {
      try {
        var raw = localStorage.getItem(PREFIX + i);
        if (!raw) { out.push({ slot: i, kosong: true }); continue; }
        var p = JSON.parse(raw);
        out.push({ slot: i, kosong: false, waktuSimpan: p.waktuSimpan || 0, ringkas: p.ringkas || {} });
      } catch (e) {
        out.push({ slot: i, kosong: true });
      }
    }
    return out;
  }

  function slotTerakhir() {
    try {
      var s = parseInt(localStorage.getItem(SLOT_AKTIF) || '0', 10);
      if (s >= 1 && s <= MAX_SLOT && localStorage.getItem(PREFIX + s)) return s;
      for (var i = 1; i <= MAX_SLOT; i++) if (localStorage.getItem(PREFIX + i)) return i;
    } catch (e) {}
    return 0;
  }

  g.MAG_SIMPAN = {
    MAX_SLOT: MAX_SLOT,
    simpan: simpan,
    muat: muat,
    hapus: hapus,
    daftarSlot: daftarSlot,
    slotTerakhir: slotTerakhir
  };
})(typeof window !== 'undefined' ? window : globalThis);
