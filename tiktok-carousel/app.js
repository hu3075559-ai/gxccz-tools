(function () {
  'use strict';

  var W = 1080, H = 1920;
  var PW = 360, PH = 640; // preview canvas size (sharp on retina at thumbnail width)

  var STYLES = {
    dark: {
      bg: '#0d1016', bg2: '#161b24', text: '#f2f4f8', muted: '#9aa3b2',
      accent: '#f0b429', card: '#1d2432'
    },
    light: {
      bg: '#faf7f0', bg2: '#ffffff', text: '#1a1d23', muted: '#6b7280',
      accent: '#b7791f', card: '#f0ead9'
    },
    gradient: {
      bg: '#1a0b2e', bg2: '#2d1b4e', text: '#ffffff', muted: '#d9c8f5',
      accent: '#f0b429', card: '#3b2370', gradient: true
    },
    minimal: {
      bg: '#ffffff', bg2: '#f7f8fa', text: '#111827', muted: '#6b7280',
      accent: '#5b8def', card: '#eef2f9'
    }
  };

  var input = document.getElementById('input');
  var previewEl = document.getElementById('preview');
  var counterEl = document.getElementById('counter');
  var editorCounterEl = document.getElementById('editorCounter');
  var dlTopBtn = document.getElementById('dlTop');
  var ctaToggle = document.getElementById('ctaToggle');
  var ctaText = document.getElementById('ctaText');
  var downloadAllBtn = document.getElementById('downloadAll');
  var clearBtn = document.getElementById('clearBtn');
  var presetsEl = document.getElementById('presets');

  var currentStyle = 'dark';
  var slides = []; // {kind:'title'|'body'|'cta', text:String, index:Number}

  function getLines() {
    return input.value.split('\n').map(function (l) { return l.trim(); })
      .filter(function (l) { return l.length > 0; });
  }

  function buildSlides() {
    var lines = getLines();
    slides = [];
    if (lines.length === 0) return;
    slides.push({ kind: 'title', text: lines[0] });
    for (var i = 1; i < lines.length; i++) {
      slides.push({ kind: 'body', text: lines[i], num: i });
    }
    if (ctaToggle.checked && ctaText.value.trim()) {
      slides.push({ kind: 'cta', text: ctaText.value.trim() });
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth) {
    var words = text.split(/\s+/);
    var lines = [];
    var line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  // Fit text: shrink font until wrapped lines fit the box.
  function fitLines(ctx, text, maxWidth, maxHeight, startSize, minSize, weight, lineHeight) {
    var size = startSize;
    while (size > minSize) {
      ctx.font = weight + ' ' + size + 'px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      var lines = wrapText(ctx, text, maxWidth);
      if (lines.length * size * lineHeight <= maxHeight) return { lines: lines, size: size };
      size -= 6;
    }
    ctx.font = weight + ' ' + size + 'px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    return { lines: wrapText(ctx, text, maxWidth), size: size };
  }

  function drawSlide(ctx, slide, total, scale) {
    var s = STYLES[currentStyle];
    var w = W * scale, h = H * scale;
    ctx.save();
    ctx.scale(scale, scale);

    // Background
    if (s.gradient) {
      var g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#2b1055');
      g.addColorStop(0.55, '#7597de');
      g.addColorStop(1, '#e64980');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, 0, W, H);
    }

    var pad = 90;
    var accent = s.accent;

    // Top brand mark
    ctx.fillStyle = s.muted;
    ctx.font = '600 30px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TIKTOK CAROUSEL', pad, 130);

    // Slide number indicator (not on title slide)
    if (slide.kind !== 'title') {
      ctx.textAlign = 'right';
      ctx.fillStyle = s.muted;
      ctx.font = '600 30px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      var idx = slide.kind === 'cta' ? total : (slide.num + 1);
      ctx.fillText(idx + ' / ' + total, W - pad, 130);
      ctx.textAlign = 'left';
    }

    if (slide.kind === 'title') {
      // Accent bar
      ctx.fillStyle = accent;
      roundRect(ctx, pad, 700, 120, 14, 7);
      ctx.fill();
      // Title text, auto-shrinking
      var t = fitLines(ctx, slide.text, W - pad * 2, 620, 150, 64, '800', 1.18);
      ctx.fillStyle = s.text;
      var y = 800;
      t.lines.forEach(function (ln) {
        ctx.fillText(ln, pad, y);
        y += t.size * 1.18;
      });
      // Sub-line
      ctx.fillStyle = s.muted;
      ctx.font = '400 38px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      ctx.fillText('Swipe to read →', pad, y + 90);
    } else if (slide.kind === 'cta') {
      // Card
      ctx.fillStyle = s.card;
      roundRect(ctx, pad, 640, W - pad * 2, 640, 40);
      ctx.fill();
      // Accent circle with arrow
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(W / 2, 780, 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = s.bg;
      ctx.font = '800 64px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♥', W / 2, 802);
      ctx.textAlign = 'left';
      var c = fitLines(ctx, slide.text, W - pad * 2 - 120, 340, 84, 44, '800', 1.25);
      ctx.fillStyle = s.text;
      var cy = 960;
      c.lines.forEach(function (ln) {
        var lw = ctx.measureText(ln).width;
        ctx.fillText(ln, (W - lw) / 2, cy);
        cy += c.size * 1.25;
      });
      ctx.fillStyle = s.muted;
      ctx.font = '400 34px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Thanks for swiping!', W / 2, 1180);
      ctx.textAlign = 'left';
    } else {
      // Body slide: big number + text
      ctx.fillStyle = accent;
      ctx.font = '800 200px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      ctx.fillText(String(slide.num).padStart(2, '0'), pad, 430);
      var b = fitLines(ctx, slide.text, W - pad * 2, 900, 96, 48, '700', 1.3);
      ctx.fillStyle = s.text;
      var by = 640;
      b.lines.forEach(function (ln) {
        ctx.fillText(ln, pad, by);
        by += b.size * 1.3;
      });
      // Bottom accent line
      ctx.fillStyle = accent;
      roundRect(ctx, pad, H - 220, 120, 12, 6);
      ctx.fill();
    }

    // Bottom progress dots
    var dotR = 10, gap = 34;
    var totalW = total * dotR * 2 + (total - 1) * (gap - dotR * 2);
    var startX = (W - totalW) / 2;
    var myIdx = slide.kind === 'title' ? 0 : (slide.kind === 'cta' ? total - 1 : slide.num);
    for (var d = 0; d < total; d++) {
      ctx.beginPath();
      ctx.arc(startX + d * gap + dotR, H - 130, dotR, 0, Math.PI * 2);
      ctx.fillStyle = d === myIdx ? accent : s.muted;
      ctx.fill();
    }

    ctx.restore();
  }

  function setCounts(html, total) {
    counterEl.innerHTML = html;
    if (editorCounterEl) {
      editorCounterEl.innerHTML = total
        ? '<b>' + total + '</b> slide' + (total === 1 ? '' : 's') + ' ready to download'
        : 'Nothing to export yet.';
    }
  }

  function renderPreview() {
    buildSlides();
    previewEl.innerHTML = '';
    var total = slides.length;
    if (total === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Type something on the left and your slides will appear here.';
      previewEl.appendChild(empty);
      setCounts('No slides yet', 0);
      return;
    }
    setCounts('<b>' + total + '</b> slide' + (total === 1 ? '' : 's') +
      ' &middot; 1080 &times; 1920 px', total);
    slides.forEach(function (slide, i) {
      var card = document.createElement('div');
      card.className = 'slide-card';
      var canvas = document.createElement('canvas');
      canvas.width = PW;
      canvas.height = PH;
      drawSlide(canvas.getContext('2d'), slide, total, PW / W);
      card.appendChild(canvas);

      var meta = document.createElement('div');
      meta.className = 'slide-meta';
      var label = document.createElement('span');
      label.className = 'num';
      label.textContent = slide.kind === 'title' ? 'Title slide'
        : slide.kind === 'cta' ? 'Closing slide'
        : 'Slide ' + (slide.num + 1);
      meta.appendChild(label);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost';
      btn.setAttribute('aria-label', 'Download ' + label.textContent + ' as PNG');
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 4v10m0 0 4.5-4.5M12 14 7.5 9.5M5 19h14"/></svg><span>PNG</span>';
      btn.addEventListener('click', function () { downloadSlide(i); });
      meta.appendChild(btn);

      card.appendChild(meta);
      previewEl.appendChild(card);
    });

    // Closing tile: keeps the last grid row from ending in a hole and puts the
    // bulk export next to the slides it exports.
    var tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'allext';
    tile.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M12 3v11m0 0 4.5-4.5M12 14 7.5 9.5"/><path d="M4 16v2.5A2.5 2.5 0 0 0 6.5 21h11A2.5 2.5 0 0 0 20 18.5V16"/></svg>' +
      '<span><b>Download all</b>' + total + ' slide' + (total === 1 ? '' : 's') + ' as a ZIP</span>';
    tile.addEventListener('click', downloadAll);
    previewEl.appendChild(tile);
  }

  function fullCanvas(i) {
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    drawSlide(canvas.getContext('2d'), slides[i], slides.length, 1);
    return canvas;
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }

  function downloadSlide(i) {
    var canvas = fullCanvas(i);
    canvas.toBlob(function (blob) {
      if (blob) downloadBlob(blob, 'tiktok-carousel-slide-' + (i + 1) + '.png');
    }, 'image/png');
  }

  function downloadAll() {
    if (slides.length === 0 || downloadAllBtn.disabled) return;
    if (typeof JSZip === 'undefined') {
      alert('Zip library failed to load. Please download slides one by one.');
      return;
    }
    downloadAllBtn.disabled = true;
    downloadAllBtn.textContent = 'Preparing zip…';
    var zip = new JSZip();
    var pending = slides.length;
    slides.forEach(function (slide, i) {
      var canvas = fullCanvas(i);
      canvas.toBlob(function (blob) {
        zip.file('tiktok-carousel-slide-' + (i + 1) + '.png', blob);
        pending -= 1;
        if (pending === 0) {
          zip.generateAsync({ type: 'blob' }).then(function (content) {
            downloadBlob(content, 'tiktok-carousel-slides.zip');
            downloadAllBtn.disabled = false;
            downloadAllBtn.textContent = 'Download all (.zip)';
          });
        }
      }, 'image/png');
    });
  }

  var debounce;
  function scheduleRender() {
    clearTimeout(debounce);
    debounce = setTimeout(renderPreview, 250);
  }

  input.addEventListener('input', scheduleRender);
  ctaToggle.addEventListener('change', function () {
    ctaText.disabled = !ctaToggle.checked;
    renderPreview();
  });
  ctaText.addEventListener('input', scheduleRender);
  downloadAllBtn.addEventListener('click', downloadAll);
  if (dlTopBtn) dlTopBtn.addEventListener('click', downloadAll);
  clearBtn.addEventListener('click', function () {
    input.value = '';
    renderPreview();
    input.focus();
  });
  presetsEl.addEventListener('click', function (e) {
    var btn = e.target.closest('.preset');
    if (!btn) return;
    currentStyle = btn.getAttribute('data-style');
    presetsEl.querySelectorAll('.preset').forEach(function (p) {
      p.classList.toggle('active', p === btn);
    });
    renderPreview();
  });

  ctaText.disabled = !ctaToggle.checked;
  renderPreview();
})();
