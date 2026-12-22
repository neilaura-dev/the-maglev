/* suara.js — Audio prosedural Web Audio API untuk dengung Maglev, angin, klakson & bel stasiun */
(function (g) {
  'use strict';
  var ctx = null, aktif = true;
  var oscHum = null, gainHum = null;
  var noiseGain = null, noiseFilter = null;

  function pastikan() {
    if (!aktif) return null;
    if (!ctx) {
      var AC = g.AudioContext || g.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) {}
    }
    return ctx;
  }

  function mulaiLoop() {
    var c = pastikan();
    if (!c || oscHum) return;
    try {
      oscHum = c.createOscillator();
      gainHum = c.createGain();
      oscHum.type = 'triangle';
      oscHum.frequency.value = 65;
      gainHum.gain.value = 0;
      oscHum.connect(gainHum);
      gainHum.connect(c.destination);
      oscHum.start();

      // Angin aerodinamis
      var bufSize = c.sampleRate * 2;
      var buf = c.createBuffer(1, bufSize, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * 0.45;
      var src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      noiseFilter = c.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 300;
      noiseFilter.Q.value = 0.8;
      noiseGain = c.createGain();
      noiseGain.gain.value = 0;
      src.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(c.destination);
      src.start();
    } catch (e) {}
  }

  function update(vKmh, regenOn, running) {
    if (!aktif || !ctx || !gainHum) return;
    var now = ctx.currentTime;
    var t = Math.max(0, Math.min(1, vKmh / 620));
    var baseFreq = regenOn ? 115 + t * 240 : 62 + t * 185;
    oscHum.frequency.setTargetAtTime(baseFreq, now, 0.12);
    gainHum.gain.setTargetAtTime(running && vKmh > 3 ? 0.015 + t * 0.032 : 0, now, 0.15);
    if (noiseGain && noiseFilter) {
      var whoosh = Math.max(0, (vKmh - 120) / 500);
      noiseFilter.frequency.setTargetAtTime(280 + whoosh * 950, now, 0.15);
      noiseGain.gain.setTargetAtTime(running ? whoosh * whoosh * 0.055 : 0, now, 0.15);
    }
  }

  function nada(freq, dur, vol, type) {
    var c = pastikan();
    if (!c) return;
    try {
      var o = c.createOscillator(), gn = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, c.currentTime);
      gn.gain.setValueAtTime(vol || 0.06, c.currentTime);
      gn.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.connect(gn); gn.connect(c.destination);
      o.start(); o.stop(c.currentTime + dur + 0.02);
    } catch (e) {}
  }

  function klakson() {
    nada(311, 0.55, 0.08, 'sawtooth');
    nada(392, 0.55, 0.06, 'triangle');
  }
  function belStasiun() {
    nada(587.3, 0.25, 0.06, 'sine');
    setTimeout(function () { nada(784.0, 0.35, 0.06, 'sine'); }, 180);
    setTimeout(function () { nada(1046.5, 0.55, 0.05, 'sine'); }, 360);
  }
  function belPerbatasan() {
    nada(523.25, 0.22, 0.06, 'triangle');
    setTimeout(function () { nada(659.25, 0.22, 0.06, 'triangle'); }, 160);
    setTimeout(function () { nada(783.99, 0.45, 0.06, 'triangle'); }, 320);
  }
  function setAktif(v) {
    aktif = !!v;
    if (!aktif && gainHum && ctx) {
      gainHum.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (noiseGain) noiseGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    }
  }

  g.MAG_SUARA = {
    mulaiLoop: mulaiLoop,
    update: update,
    klakson: klakson,
    belStasiun: belStasiun,
    belPerbatasan: belPerbatasan,
    setAktif: setAktif,
    apakahAktif: function () { return aktif; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
