(function () {
  'use strict';
  var tip = document.createElement('div');
  tip.className = 'chart-tooltip';
  tip.setAttribute('role', 'status');
  tip.setAttribute('aria-live', 'polite');
  tip.hidden = true;
  document.body.appendChild(tip);

  function place(clientX, clientY) {
    var pad = 12;
    var left = clientX + pad;
    var top = clientY + pad;
    tip.style.left = '0px';
    tip.style.top = '0px';
    var rect = tip.getBoundingClientRect();
    if (left + rect.width > window.innerWidth - 8) left = clientX - rect.width - pad;
    if (top + rect.height > window.innerHeight - 8) top = clientY - rect.height - pad;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = Math.max(8, top) + 'px';
  }
  function show(text, clientX, clientY) {
    tip.textContent = text;
    tip.hidden = false;
    place(clientX, clientY);
  }
  function hide() { tip.hidden = true; }
  function formatValue(value) {
    if (value === null || value === undefined) return '—';
    return Number(value).toFixed(1);
  }
  function svgPoint(svg, clientX, clientY) {
    var pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    var ctm = svg.getScreenCTM();
    return ctm ? pt.matrixTransform(ctm.inverse()) : pt;
  }
  function screenPoint(svg, x, y) {
    var pt = svg.createSVGPoint();
    pt.x = x;
    pt.y = y;
    var ctm = svg.getScreenCTM();
    if (!ctm) return { x: x, y: y };
    var out = pt.matrixTransform(ctm);
    return { x: out.x, y: out.y };
  }

  document.querySelectorAll('[data-tip]').forEach(function (el) {
    function showEl(event) {
      var box = el.getBoundingClientRect();
      var x = event && event.clientX ? event.clientX : box.left + box.width / 2;
      var y = event && event.clientY ? event.clientY : box.top + box.height / 2;
      show(el.getAttribute('data-tip'), x, y);
    }
    el.addEventListener('pointerenter', showEl);
    el.addEventListener('pointermove', showEl);
    el.addEventListener('pointerleave', hide);
    el.addEventListener('focus', showEl);
    el.addEventListener('blur', hide);
  });

  document.querySelectorAll('.chart-wrap[data-chart]').forEach(function (wrap) {
    var svg = wrap.querySelector('svg.chart');
    if (!svg) return;
    var data;
    try { data = JSON.parse(wrap.getAttribute('data-chart')); } catch (err) { return; }
    if (!data || !data.labels || !data.series || !data.labels.length) return;
    var count = data.labels.length;
    var plot = data.plot || [44, 908];
    var current = -1;

    function lastDataIndex() {
      for (var i = count - 1; i >= 0; i--) {
        for (var s = 0; s < data.series.length; s++) {
          var values = data.series[s].values || [];
          if (values[i] !== null && values[i] !== undefined) return i;
        }
      }
      return 0;
    }
    function lineFor(index) {
      var lines = [data.labels[index]];
      data.series.forEach(function (series) {
        var value = (series.values || [])[index];
        var text = series.name + ': ' + formatValue(value) + ' µg/m³';
        var low = (series.low || [])[index];
        var high = (series.high || [])[index];
        if (low !== null && low !== undefined && high !== null && high !== undefined) {
          text += ' (' + formatValue(low) + '–' + formatValue(high) + ')';
        }
        lines.push(text);
      });
      return lines.join('\n');
    }
    function showIndex(index, clientX, clientY) {
      index = Math.max(0, Math.min(count - 1, index));
      current = index;
      show(lineFor(index), clientX, clientY);
    }
    function indexFromClientX(clientX) {
      var pt = svgPoint(svg, clientX, 0);
      var index = Math.round((pt.x - plot[0]) / (plot[1] - plot[0]) * (count - 1));
      return Math.max(0, Math.min(count - 1, index));
    }
    function keyboardPoint() {
      var x = plot[0] + (plot[1] - plot[0]) * (current / Math.max(count - 1, 1));
      return screenPoint(svg, x, 20);
    }
    svg.addEventListener('pointermove', function (event) {
      showIndex(indexFromClientX(event.clientX), event.clientX, event.clientY);
    });
    svg.addEventListener('pointerleave', hide);
    wrap.setAttribute('tabindex', '0');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', (wrap.getAttribute('aria-label') || 'Chart') +
      '; use left and right arrow keys to read values');
    wrap.addEventListener('focus', function () {
      if (current < 0) current = lastDataIndex();
      var p = keyboardPoint();
      show(lineFor(current), p.x, p.y);
    });
    wrap.addEventListener('blur', hide);
    wrap.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { hide(); return; }
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(event.key) === -1) return;
      event.preventDefault();
      if (current < 0) current = lastDataIndex();
      if (event.key === 'ArrowRight') current += 1;
      if (event.key === 'ArrowLeft') current -= 1;
      if (event.key === 'Home') current = 0;
      if (event.key === 'End') current = count - 1;
      current = Math.max(0, Math.min(count - 1, current));
      var p = keyboardPoint();
      show(lineFor(current), p.x, p.y);
    });
  });

  document.querySelectorAll('svg[data-tooltip="scatter"]').forEach(function (svg) {
    var axis = parseFloat(svg.getAttribute('data-axis-max') || '20');
    var plot = (svg.getAttribute('data-plot') || '52,14,502,464').split(',').map(Number);
    svg.addEventListener('pointermove', function (event) {
      var target = event.target.closest
        ? event.target.closest('circle.scatter-point, circle.scatter-episode') : null;
      if (!target) { hide(); return; }
      var cx = parseFloat(target.getAttribute('cx'));
      var cy = parseFloat(target.getAttribute('cy'));
      var garden = (cx - plot[0]) / (plot[2] - plot[0]) * axis;
      var roof = (plot[3] - cy) / (plot[3] - plot[1]) * axis;
      var text = 'Garden ' + garden.toFixed(1) + ' · Roof ' + roof.toFixed(1) + ' µg/m³';
      if (target.classList.contains('scatter-episode')) text += ' (episode)';
      show(text, event.clientX, event.clientY);
    });
    svg.addEventListener('pointerleave', hide);
  });

  document.querySelectorAll('svg[data-heatmap]').forEach(function (svg) {
    var data;
    try { data = JSON.parse(svg.getAttribute('data-heatmap')); } catch (err) { return; }
    if (!data || !data.dates || !data.values) return;
    var plot = data.plot;
    var rows = data.values.length;
    var cols = rows ? data.values[0].length : 0;
    if (!rows || !cols) return;
    var row = rows - 1;
    var col = 0;
    function cellText(r, c) {
      var value = data.values[r][c];
      var stamp = data.dates[r] + ' ' + String(c).padStart(2, '0') + ':00';
      return stamp + ': ' + (value === null || value === undefined
        ? 'insufficient data' : formatValue(value) + ' µg/m³');
    }
    function showCell(r, c, clientX, clientY) {
      var x = plot[0] + (c + 0.5) * (plot[2] - plot[0]) / cols;
      var y = plot[1] + (r + 0.5) * (plot[3] - plot[1]) / rows;
      var p = screenPoint(svg, x, y);
      show(cellText(r, c), clientX !== undefined ? clientX : p.x,
        clientY !== undefined ? clientY : p.y);
    }
    svg.addEventListener('pointermove', function (event) {
      var pt = svgPoint(svg, event.clientX, event.clientY);
      if (pt.x < plot[0] || pt.x > plot[2] || pt.y < plot[1] || pt.y > plot[3]) {
        hide();
        return;
      }
      col = Math.min(cols - 1, Math.max(0,
        Math.floor((pt.x - plot[0]) / ((plot[2] - plot[0]) / cols))));
      row = Math.min(rows - 1, Math.max(0,
        Math.floor((pt.y - plot[1]) / ((plot[3] - plot[1]) / rows))));
      showCell(row, col, event.clientX, event.clientY);
    });
    svg.addEventListener('pointerleave', hide);
    svg.setAttribute('tabindex', '0');
    svg.setAttribute('aria-label', (svg.getAttribute('aria-label') || 'Heatmap') +
      '; use arrow keys to read cells');
    svg.addEventListener('focus', function () { showCell(row, col); });
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', function (event) {
      var moved = true;
      if (event.key === 'ArrowLeft') col = Math.max(0, col - 1);
      else if (event.key === 'ArrowRight') col = Math.min(cols - 1, col + 1);
      else if (event.key === 'ArrowUp') row = Math.max(0, row - 1);
      else if (event.key === 'ArrowDown') row = Math.min(rows - 1, row + 1);
      else if (event.key === 'Escape') { hide(); return; }
      else moved = false;
      if (moved) {
        event.preventDefault();
        showCell(row, col);
      }
    });
  });
})();
