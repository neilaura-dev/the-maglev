/* adegan.js — Renderer HTML5 Canvas 2D sinematik untuk The Maglev:
   Langit matahari dinamis (sesuai lat/lon & musim), cuaca (hujan/badai/kabut/salju), paralaks medan,
   siluet tempat ibadah/kota, viaduct guideway, gerbang perbatasan negara, & kereta Maglev bercahaya. */
(function (g) {
  'use strict';

  var canvas = null, ctx = null, dpr = 1, W = 960, H = 540;
  var scrollKm = 0;
  var bintang = [], partikel = [];

  function init(cv) {
    canvas = cv;
    ctx = cv.getContext('2d');
    for (var i = 0; i < 85; i++) {
      bintang.push({ x: Math.random(), y: Math.random() * 0.56, r: 0.6 + Math.random() * 1.5, ph: Math.random() * 6.28 });
    }
    for (var j = 0; j < 110; j++) {
      partikel.push({ x: Math.random(), y: Math.random(), s: 0.7 + Math.random() * 1.1 });
    }
    resize();
    g.addEventListener('resize', resize);
  }

  function resize() {
    if (!canvas) return;
    dpr = Math.min(2, g.devicePixelRatio || 1);
    W = canvas.clientWidth || g.innerWidth;
    H = canvas.clientHeight || g.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }
  function lerpColor(c1, c2, t) {
    var k = Math.max(0, Math.min(1, t));
    return 'rgb(' +
      Math.round(lerp(c1[0], c2[0], k)) + ',' +
      Math.round(lerp(c1[1], c2[1], k)) + ',' +
      Math.round(lerp(c1[2], c2[2], k)) + ')';
  }

  function drawSky(mat, cuaca, nowSec) {
    var elev = mat.elevasi; // -90 .. +90
    var top, mid, bot;
    if (elev < -12) {
      top = [5, 10, 24]; mid = [10, 22, 46]; bot = [18, 38, 66];
    } else if (elev < 2) {
      var t1 = (elev + 12) / 14;
      top = [lerp(5, 28, t1), lerp(10, 52, t1), lerp(24, 98, t1)];
      mid = [lerp(10, 140, t1), lerp(22, 82, t1), lerp(46, 108, t1)];
      bot = [lerp(18, 245, t1), lerp(38, 154, t1), lerp(66, 92, t1)];
    } else if (elev < 18) {
      var t2 = (elev - 2) / 16;
      top = [lerp(28, 18, t2), lerp(52, 92, t2), lerp(98, 168, t2)];
      mid = [lerp(140, 74, t2), lerp(82, 154, t2), lerp(108, 214, t2)];
      bot = [lerp(245, 182, t2), lerp(154, 220, t2), lerp(92, 245, t2)];
    } else {
      top = [16, 86, 162]; mid = [64, 148, 212]; bot = [178, 219, 244];
    }

    // Nuansa mendung/badai/salju
    if (cuaca.jenis === 'hujan' || cuaca.jenis === 'badai' || cuaca.jenis === 'kabut' || cuaca.jenis === 'salju') {
      var overcast = cuaca.jenis === 'badai' ? 0.68 : cuaca.jenis === 'hujan' ? 0.45 : 0.38;
      var gr = cuaca.jenis === 'salju' ? [185, 200, 218] : [58, 74, 92];
      top = [lerp(top[0], gr[0] * 0.72, overcast), lerp(top[1], gr[1] * 0.75, overcast), lerp(top[2], gr[2] * 0.85, overcast)];
      mid = [lerp(mid[0], gr[0] * 0.85, overcast), lerp(mid[1], gr[1] * 0.88, overcast), lerp(mid[2], gr[2] * 0.94, overcast)];
      bot = [lerp(bot[0], gr[0], overcast), lerp(bot[1], gr[1], overcast), lerp(bot[2], gr[2], overcast)];
    }

    var grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    grad.addColorStop(0, lerpColor(top, top, 0));
    grad.addColorStop(0.55, lerpColor(mid, mid, 0));
    grad.addColorStop(1, lerpColor(bot, bot, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Bintang saat malam/senja
    if (elev < -2) {
      var sa = Math.min(1, (-elev - 2) / 14);
      for (var i = 0; i < bintang.length; i++) {
        var b = bintang[i];
        var tw = 0.55 + 0.45 * Math.sin(nowSec * 2.2 + b.ph);
        ctx.fillStyle = 'rgba(230,244,255,' + (sa * tw * 0.85).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(b.x * W, b.y * H, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Matahari atau Bulan
    var sunX = W * 0.22 + (W * 0.56) * Math.max(0, Math.min(1, (mat.elevasi + 15) / 100));
    if (elev > -8) {
      var sunY = H * 0.58 - (Math.max(-8, Math.min(72, elev)) / 72) * (H * 0.46);
      var glow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 95);
      var warm = elev < 14;
      glow.addColorStop(0, warm ? 'rgba(255,244,200,0.95)' : 'rgba(255,253,240,0.95)');
      glow.addColorStop(0.3, warm ? 'rgba(251,146,60,0.42)' : 'rgba(253,224,71,0.28)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sunX, sunY, 95, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = warm ? '#ffedd5' : '#fef9c3';
      ctx.beginPath(); ctx.arc(sunX, sunY, 18, 0, Math.PI * 2); ctx.fill();
    } else {
      // Bulan sabit lembut
      var mx = W * 0.72, my = H * 0.22;
      ctx.fillStyle = 'rgba(226,240,255,0.9)';
      ctx.beginPath(); ctx.arc(mx, my, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = lerpColor(top, mid, 0.3);
      ctx.beginPath(); ctx.arc(mx + 6, my - 3, 13, 0, Math.PI * 2); ctx.fill();
    }

    // Awan tipis
    if (cuaca.jenis !== 'cerah' || elev > 5) {
      var cloudAlpha = cuaca.jenis === 'badai' ? 0.55 : cuaca.jenis === 'berawan' ? 0.4 : 0.2;
      ctx.fillStyle = elev < -5
        ? 'rgba(40,56,78,' + (cloudAlpha * 0.7) + ')'
        : 'rgba(235,245,255,' + cloudAlpha + ')';
      var off = (scrollKm * 18) % (W + 320);
      for (var c = 0; c < 6; c++) {
        var cx = ((c * 240 - off) % (W + 320) + (W + 320)) % (W + 320) - 160;
        var cy = H * (0.14 + (c % 3) * 0.08);
        ctx.beginPath();
        ctx.ellipse(cx, cy, 72 + (c % 2) * 28, 18 + (c % 3) * 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* Hitung posisi vertikal rel dinamis agar SELALU di atas dock kokpit bawah & tidak pernah tertutup bar! */
  function hitungRailY() {
    var dock = document.getElementById('kokpit');
    var dockH = (dock && !dock.hidden) ? dock.offsetHeight : 0;
    var hud = document.getElementById('hud-atas');
    var hudH = (hud && !hud.hidden) ? hud.offsetHeight : 54;
    var usableBot = H - dockH - 26;
    var usableTop = hudH + 74;
    if (dockH > 0) {
      return Math.max(usableTop + 44, Math.min(H * 0.56, usableBot));
    }
    return H * 0.58;
  }

  function drawTerrain(medan, cuaca, elev, railY) {
    var night = elev < -4;
    var horizon = Math.min(H * 0.56, railY - 12);
    var winter = cuaca.musimId === 'dingin' || cuaca.jenis === 'salju';

    // Layer 1: Pegunungan / bukit jauh
    var mColor = medan === 'gurun' ? (night ? '#3d2c1e' : '#b88b5a')
      : winter ? (night ? '#223247' : '#7b93ac')
      : medan === 'pesisir' ? (night ? '#12293e' : '#356c8e')
      : (night ? '#13243b' : '#365872');
    ctx.fillStyle = mColor;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 120);
    var p1 = (scrollKm * 45) % 420;
    for (var x = -420; x <= W + 420; x += 48) {
      var xx = x - p1;
      var amp = medan === 'gunung' ? 92 : medan === 'gurun' ? 38 : 54;
      var hPeak = Math.sin((x + scrollKm * 0) * 0.014) * amp * 0.55 + Math.cos(x * 0.007) * amp * 0.45;
      ctx.lineTo(xx, horizon - 28 - Math.abs(hPeak));
    }
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    // Puncak salju tipis di musim dingin/gunung
    if (winter || medan === 'gunung') {
      ctx.strokeStyle = night ? 'rgba(186,230,253,0.22)' : 'rgba(241,245,249,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (var xs = -420; xs <= W + 420; xs += 48) {
        var xxs = xs - p1;
        var a2 = medan === 'gunung' ? 92 : 54;
        var hp = Math.sin(xs * 0.014) * a2 * 0.55 + Math.cos(xs * 0.007) * a2 * 0.45;
        if (Math.abs(hp) > a2 * 0.52) ctx.moveTo(xxs - 12, horizon - 22 - Math.abs(hp));
        else continue;
        ctx.lineTo(xxs, horizon - 29 - Math.abs(hp));
        ctx.lineTo(xxs + 14, horizon - 20 - Math.abs(hp));
      }
      ctx.stroke();
    }

    // Layer 2: Laut jika pesisir, atau perbukitan hijau/kota
    if (medan === 'pesisir') {
      ctx.fillStyle = night ? '#0a223a' : '#126e9c';
      ctx.fillRect(0, horizon - 4, W, H - horizon + 4);
      ctx.strokeStyle = 'rgba(186,230,253,0.24)';
      ctx.lineWidth = 1.5;
      var wOff = (scrollKm * 180) % 120;
      for (var wy = horizon + 10; wy < H * 0.72; wy += 14) {
        for (var wx = -120; wx < W + 120; wx += 120) {
          ctx.beginPath(); ctx.moveTo(wx - wOff, wy); ctx.lineTo(wx - wOff + 48, wy); ctx.stroke();
        }
      }
    } else {
      ctx.fillStyle = medan === 'gurun' ? (night ? '#2c2015' : '#9f7547')
        : winter ? (night ? '#1c2b3d' : '#b7cad9')
        : (night ? '#0d1d2f' : '#244f46');
      ctx.fillRect(0, horizon - 2, W, H - horizon + 2);
    }

    // Layer 3: Siluet kota / pohon / kubah tempat ibadah di horizon
    var bOff = (scrollKm * 210) % 900;
    for (var bi = -1; bi <= Math.ceil(W / 150) + 2; bi++) {
      var bx = bi * 150 - (bOff % 150);
      var seed = Math.abs(Math.floor((bOff / 150) + bi));
      if (medan === 'kota' || seed % 3 === 0) {
        var bw = 32 + (seed * 17) % 38;
        var bh = 38 + (seed * 31) % 72;
        ctx.fillStyle = night ? '#0e1d30' : '#1e3a4c';
        ctx.fillRect(bx, horizon - bh + 2, bw, bh);
        // Jendela gedung menyala saat malam
        if (night) {
          ctx.fillStyle = 'rgba(253,224,71,0.48)';
          for (var ry = horizon - bh + 10; ry < horizon - 8; ry += 11) {
            for (var rx = bx + 6; rx < bx + bw - 6; rx += 9) {
              if ((rx + ry + seed) % 3 === 0) ctx.fillRect(rx, ry, 4, 5);
            }
          }
        }
        // Siluet kubah masjid / menara sesekali
        if (seed % 7 === 0) {
          ctx.fillStyle = night ? '#10243b' : '#224558';
          ctx.beginPath(); ctx.arc(bx + bw / 2, horizon - bh + 2, bw * 0.34, Math.PI, 0); ctx.fill();
          ctx.fillRect(bx + bw + 4, horizon - bh - 18, 6, bh + 18);
        }
      } else {
        // Pohon / tiang sinyal
        ctx.fillStyle = night ? '#0a1925' : (winter ? '#496378' : '#1a473a');
        ctx.beginPath(); ctx.arc(bx + 20, horizon - 12, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(bx + 17, horizon - 6, 6, 12);
      }
    }
  }

  function drawViaduct(elev, isMaglev, inTunnel, railY) {
    var pSpacing = 140;
    var pOff = (scrollKm * 980) % pSpacing;
    var night = elev < -4 || inTunnel;

    if (inTunnel) {
      // Dinding & langit-langit terowongan beton gelap
      ctx.fillStyle = '#09111b';
      ctx.fillRect(0, 0, W, railY + 18);
      ctx.fillStyle = '#111d2c';
      ctx.fillRect(0, railY - 120, W, 18);
      var tOff = (scrollKm * 1200) % 180;
      for (var tx = -180; tx <= W + 180; tx += 180) {
        var txx = tx - tOff;
        ctx.fillStyle = 'rgba(254,240,138,0.82)';
        ctx.fillRect(txx, railY - 102, 34, 4);
        ctx.fillStyle = 'rgba(254,240,138,0.08)';
        ctx.beginPath();
        ctx.moveTo(txx, railY - 98); ctx.lineTo(txx + 34, railY - 98);
        ctx.lineTo(txx + 70, railY); ctx.lineTo(txx - 36, railY);
        ctx.closePath(); ctx.fill();
      }
    }

    // Tiang beton viaduct
    ctx.fillStyle = night ? '#1b2b3d' : '#53687c';
    for (var x = -pSpacing; x <= W + pSpacing; x += pSpacing) {
      var px = x - pOff;
      ctx.fillRect(px, railY + 12, 20, H - railY);
      ctx.fillStyle = night ? '#0f1c2b' : '#3a4f63';
      ctx.fillRect(px + 14, railY + 12, 6, H - railY);
      ctx.fillStyle = night ? '#1b2b3d' : '#53687c';
    }

    // Untuk HSR (rel konvensional listrik): tiang & kawat listrik atas (catenary)
    if (!isMaglev) {
      var mastSpacing = 220;
      var mOff = (scrollKm * 1250) % mastSpacing;
      ctx.fillStyle = night ? '#243a52' : '#64798e';
      for (var mx = -mastSpacing; mx <= W + mastSpacing; mx += mastSpacing) {
        var mxx = mx - mOff;
        ctx.fillRect(mxx, railY - 82, 4, 86);
        ctx.fillRect(mxx - 14, railY - 76, 30, 3);
      }
      // Kawat catenary atas (25 kV AC)
      ctx.strokeStyle = night ? 'rgba(148,163,184,0.45)' : 'rgba(51,65,85,0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, railY - 68); ctx.lineTo(W, railY - 68); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, railY - 76); ctx.lineTo(W, railY - 76); ctx.stroke();
    } else {
      // Untuk Maglev: tiang sensor guideway pendek tanpa kawat atas
      var sSpacing = 240;
      var sOff = (scrollKm * 1250) % sSpacing;
      ctx.fillStyle = night ? '#243a52' : '#6b8196';
      for (var sx = -sSpacing; sx <= W + sSpacing; sx += sSpacing) {
        var sxx = sx - sOff;
        ctx.fillRect(sxx, railY - 16, 4, 20);
        ctx.fillStyle = 'rgba(56,189,248,0.75)';
        ctx.beginPath(); ctx.arc(sxx + 2, railY - 16, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = night ? '#243a52' : '#6b8196';
      }
    }

    // Balok guideway / bantalan rel baja
    ctx.fillStyle = night ? '#1e3044' : '#607488';
    ctx.fillRect(0, railY, W, 18);
    ctx.fillStyle = isMaglev ? '#0ea5e9' : '#94a3b8';
    ctx.fillRect(0, railY - 1, W, 3.2);
    ctx.fillStyle = night ? '#0c1826' : '#33485c';
    ctx.fillRect(0, railY + 12, W, 6);

    // Strip koil LSM (Maglev) atau bantalan rel (HSR)
    var cOff = (scrollKm * 1450) % 44;
    ctx.fillStyle = isMaglev ? 'rgba(125,211,252,0.55)' : 'rgba(203,213,225,0.35)';
    for (var cx = -44; cx <= W + 44; cx += 44) {
      ctx.fillRect(cx - cOff, railY + 4, isMaglev ? 18 : 10, 2.5);
    }
    return railY;
  }

  function drawStationAndBorder(railY, trip) {
    if (!trip || !trip.aktif) return;
    var km = trip.rute.km;
    var d = trip.jarakKm;

    // Kanopi stasiun keberangkatan (0..2.2 km) atau kedatangan (sekitar km tujuan, termasuk saat terlewat!)
    var stOff = null;
    var stLabel = '';
    var isTujuan = false;
    if (d < 2.2) {
      stOff = -d * 520;
      stLabel = trip.rute.dari.nama;
    } else if (Math.abs(km - d) < 2.4) {
      stOff = (km - d) * 520; // positif di kanan (depan kereta), negatif di kiri (SUDAH TERLEWAT!)
      stLabel = trip.rute.ke.nama;
      isTujuan = true;
    }
    if (stOff != null) {
      var headX = W * 0.64;
      var sx = headX - 260 + stOff;
      ctx.fillStyle = 'rgba(15,32,52,0.90)';
      ctx.fillRect(sx, railY - 96, 520, 14);
      ctx.fillStyle = isTujuan ? (trip.lewatPeron ? '#fb7185' : '#34d399') : 'rgba(34,211,238,0.65)';
      ctx.fillRect(sx, railY - 82, 520, 3.5);
      for (var px = sx + 30; px < sx + 500; px += 110) {
        ctx.fillStyle = 'rgba(71,95,120,0.8)';
        ctx.fillRect(px, railY - 80, 6, 80);
      }
      // Garis batas berhenti peron tujuan (TITIK HENTI ±180m)
      if (isTujuan) {
        var stopX = headX + stOff;
        ctx.fillStyle = trip.diZonaPeron ? 'rgba(52,211,153,0.28)' : 'rgba(251,191,36,0.22)';
        ctx.fillRect(stopX - 94, railY - 78, 188, 78);
        ctx.strokeStyle = trip.diZonaPeron ? '#34d399' : '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(stopX, railY - 78); ctx.lineTo(stopX, railY + 4); ctx.stroke();
        ctx.fillStyle = trip.diZonaPeron ? '#6ee7b7' : '#fde68a';
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('▼ TITIK HENTI PERON ▼', stopX, railY - 64);
      }
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 12.5px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(stLabel, sx + 260, railY - 102);
      ctx.textAlign = 'left';
    }

    // Gerbang perbatasan negara (jika rute lintas negara & mendekati batas)
    if (trip.rute.lintasNegara) {
      var bKm = km * trip.rute.batasFraksi;
      var diffKm = bKm - d;
      if (Math.abs(diffKm) < 1.8) {
        var bx = W * 0.55 + diffKm * 560;
        ctx.fillStyle = 'rgba(245,158,11,0.9)';
        ctx.fillRect(bx - 6, railY - 118, 12, 118);
        ctx.fillStyle = 'rgba(15,23,42,0.92)';
        ctx.fillRect(bx - 118, railY - 138, 236, 26);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx - 118, railY - 138, 236, 26);
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 11.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🛂 PERBATASAN · ' + trip.rute.ke.bendera + ' ' + trip.rute.ke.namaNeg.toUpperCase(), bx, railY - 121);
        ctx.textAlign = 'left';
      }
    }
  }

  function drawTrain(railY, S, armada, elev, nowSec, inTunnel) {
    var trip = S.trip;
    var vKmh = trip ? trip.vKmh : 0;
    var regen = trip && trip.regenAktif;
    var night = elev < -2 || inTunnel;
    var isMaglev = armada.tipe === 'maglev';
    var levGap = isMaglev ? (4.5 + (vKmh > 12 ? 3.5 : 0) + Math.sin(nowSec * 9) * 0.8) : 3.5;

    var baseY = railY - levGap;
    var headX = W * 0.64;
    var totalLen = Math.min(W * 0.58, 380);
    var carH = 38;
    var tailX = headX - totalLen;

    // Garis kecepatan aerodinamis > 220 km/jam
    if (vKmh > 220) {
      var streakA = Math.min(0.65, (vKmh - 220) / 380);
      ctx.strokeStyle = 'rgba(186,230,253,' + streakA.toFixed(2) + ')';
      ctx.lineWidth = 1.6;
      for (var si = 0; si < 9; si++) {
        var sy = baseY - carH - 12 + si * 7;
        var sl = 45 + (vKmh / 620) * 120;
        var sx = ((nowSec * vKmh * 5 + si * 190) % (W + 200)) - 100;
        ctx.beginPath(); ctx.moveTo(W - sx, sy); ctx.lineTo(W - sx - sl, sy); ctx.stroke();
      }
    }

    // Visual khusus HSR (roda bogie di rel + pantograf menyentuh kawat catenary) vs Maglev (pendar medan magnet)
    if (!isMaglev) {
      // Roda bogie menempel rel baja
      ctx.fillStyle = '#0f172a';
      for (var bgi = 0; bgi < 4; bgi++) {
        var bgx = tailX + 34 + bgi * ((totalLen - 85) / 3);
        ctx.fillRect(bgx - 14, railY - 5, 28, 5);
        ctx.fillStyle = '#334155';
        ctx.beginPath(); ctx.arc(bgx - 8, railY - 2, 3, 0, Math.PI * 2); ctx.arc(bgx + 8, railY - 2, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0f172a';
      }
      // Pantograf atap menyentuh kawat 25 kV AC
      var ptx = tailX + totalLen * 0.42;
      var wireY = railY - 68;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ptx - 10, baseY - carH);
      ctx.lineTo(ptx + 6, (baseY - carH + wireY) * 0.5);
      ctx.lineTo(ptx - 4, wireY + 2);
      ctx.moveTo(ptx - 12, wireY + 2);
      ctx.lineTo(ptx + 4, wireY + 2);
      ctx.stroke();
      if (regen) {
        ctx.fillStyle = 'rgba(251,191,36,0.75)';
        ctx.beginPath(); ctx.arc(ptx - 4, wireY + 2, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // Cahaya levitasi magnetik di bawah kereta Maglev
      var glowCol = regen ? 'rgba(251,191,36,0.72)' : 'rgba(34,211,238,0.75)';
      var lg = ctx.createLinearGradient(tailX, baseY - 2, tailX, baseY + 14);
      lg.addColorStop(0, glowCol);
      lg.addColorStop(1, 'rgba(34,211,238,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(tailX + 10, baseY - 2, totalLen - 22, 16);
    }

    // Badan kereta (3 segmen sambungan + hidung aerodinamis panjang)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tailX, baseY - carH + 6);
    ctx.lineTo(headX - 88, baseY - carH);
    // Hidung peluru aerodinamis
    ctx.quadraticCurveTo(headX - 24, baseY - carH + 2, headX + 26, baseY - 8);
    ctx.quadraticCurveTo(headX + 28, baseY, headX + 12, baseY);
    ctx.lineTo(tailX + 4, baseY);
    ctx.quadraticCurveTo(tailX, baseY, tailX, baseY - 5);
    ctx.closePath();

    ctx.fillStyle = armada.warnaUtama || '#f1f5f9';
    ctx.fill();

    // Garis aksen livery
    ctx.save();
    ctx.clip();
    ctx.fillStyle = armada.warnaGaris || '#0284c7';
    ctx.fillRect(tailX, baseY - 17, totalLen + 40, 6.5);
    ctx.fillStyle = 'rgba(15,23,42,0.82)';
    ctx.fillRect(tailX, baseY - 7, totalLen + 40, 7);

    // Sambungan antar gerbong
    ctx.fillStyle = 'rgba(15,23,42,0.55)';
    for (var gi = 1; gi <= 2; gi++) {
      var gx = tailX + (totalLen - 78) * (gi / 3);
      ctx.fillRect(gx, baseY - carH, 4, carH);
    }

    // Kaca kokpit depan
    ctx.fillStyle = '#0c1f36';
    ctx.beginPath();
    ctx.moveTo(headX - 66, baseY - carH + 3);
    ctx.lineTo(headX - 26, baseY - carH + 8);
    ctx.lineTo(headX - 18, baseY - 21);
    ctx.lineTo(headX - 66, baseY - 21);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(125,211,252,0.35)';
    ctx.fillRect(headX - 60, baseY - carH + 6, 26, 3);

    // Jendela penumpang (menyala hangat saat malam)
    for (var wx = tailX + 14; wx < headX - 88; wx += 22) {
      ctx.fillStyle = night ? '#fde68a' : '#0f2847';
      ctx.fillRect(wx, baseY - 30, 14, 9);
    }
    ctx.restore();

    // Outline halus
    ctx.strokeStyle = 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Lampu sorot depan LED (kerucut panjang saat malam/kabut/hujan)
    ctx.fillStyle = '#ecfeff';
    ctx.beginPath(); ctx.arc(headX + 12, baseY - 11, 3.2, 0, Math.PI * 2); ctx.fill();
    if (night || vKmh > 10) {
      var beamLen = night ? 250 : 120;
      var beamA = night ? 0.30 : 0.12;
      var bg = ctx.createLinearGradient(headX + 12, baseY - 11, headX + beamLen, baseY - 11);
      bg.addColorStop(0, 'rgba(224,242,254,' + beamA + ')');
      bg.addColorStop(1, 'rgba(224,242,254,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(headX + 12, baseY - 14);
      ctx.lineTo(headX + beamLen, baseY - 46);
      ctx.lineTo(headX + beamLen, baseY + 18);
      ctx.lineTo(headX + 12, baseY - 8);
      ctx.closePath();
      ctx.fill();
    }

    // Label kode seri di lambung kereta
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
    ctx.fillText(armada.kode, tailX + 14, baseY - 19);
    ctx.restore();
  }

  function drawWeatherFX(cuaca, nowSec, vKmh) {
    if (cuaca.jenis === 'hujan' || cuaca.jenis === 'badai') {
      var count = cuaca.jenis === 'badai' ? 105 : 60;
      var slant = Math.min(28, 8 + vKmh / 24);
      ctx.strokeStyle = 'rgba(200,230,255,0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var i = 0; i < count; i++) {
        var p = partikel[i];
        var rx = ((p.x * W - nowSec * 420 * p.s) % W + W) % W;
        var ry = ((p.y * H + nowSec * 680 * p.s) % H);
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - slant, ry + 18);
      }
      ctx.stroke();
      if (cuaca.jenis === 'badai' && Math.sin(nowSec * 3.7) > 0.985) {
        ctx.fillStyle = 'rgba(240,249,255,0.22)';
        ctx.fillRect(0, 0, W, H);
      }
    } else if (cuaca.jenis === 'salju') {
      ctx.fillStyle = 'rgba(248,250,252,0.78)';
      for (var j = 0; j < 75; j++) {
        var s = partikel[j];
        var sx = ((s.x * W - nowSec * (80 + vKmh * 0.45) * s.s) % W + W) % W;
        var sy = ((s.y * H + nowSec * 65 * s.s) % H);
        ctx.beginPath(); ctx.arc(sx, sy, 1.5 + s.s * 1.4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (cuaca.jenis === 'kabut') {
      var fg = ctx.createLinearGradient(0, H * 0.35, 0, H);
      fg.addColorStop(0, 'rgba(203,213,225,0)');
      fg.addColorStop(0.55, 'rgba(203,213,225,0.28)');
      fg.addColorStop(1, 'rgba(203,213,225,0.42)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, H * 0.35, W, H * 0.65);
    }
  }

  function render(S, cuaca, mat, dtReal) {
    if (!ctx) return;
    var vKmh = S && S.trip && S.trip.aktif ? S.trip.vKmh : 0;
    var arah = (S && S.trip && S.trip.arah === -1) ? -1 : 1;
    scrollKm += (vKmh / 3600) * dtReal * 2.2 * arah;
    if (!S || !S.trip) scrollKm += dtReal * 0.015;

    var nowSec = performance.now() / 1000;
    var medan = (S && S.trip && S.trip.rute.medan) || (S && S.posisi && S.posisi.medan) || 'kota';
    var armada = g.MAG_ARMADA.cari(S ? S.armadaAktif : 'hsr_e250');
    var inTunnel = !!(S && S.trip && S.trip.segmenAktif && S.trip.segmenAktif.terowongan);
    var railY = hitungRailY();

    drawSky(mat, cuaca, nowSec);
    if (!inTunnel) drawTerrain(medan, cuaca, mat.elevasi, railY);
    drawViaduct(mat.elevasi, armada.tipe === 'maglev', inTunnel, railY);
    if (S && S.trip && !inTunnel) drawStationAndBorder(railY, S.trip);
    drawTrain(railY, S || {}, armada, mat.elevasi, nowSec, inTunnel);
    if (!inTunnel) drawWeatherFX(cuaca, nowSec, vKmh);
  }

  g.MAG_ADEGAN = { init: init, resize: resize, render: render };
})(typeof window !== 'undefined' ? window : globalThis);
