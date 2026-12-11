/*
  Reportes descargables del Visor SIG:
  - Reporte completo en Word (.docx): resumen, mapa, ranking, gráficos, acciones y metodología.
  - Ficha de un municipio en Word (.docx).
  - Datos en Excel (.xlsx): prioridades, focos por año, serie del departamento y metodología.
  Las librerías (docx y ExcelJS) están en vendor/reportes y se cargan solo al descargar.
*/
(function () {
  'use strict';
  var V = window.VISOR;
  if (!V) return;
  var D = V.datos, ANIOS = D.anios, ULTIMO = ANIOS[ANIOS.length - 1];
  var fmt = new Intl.NumberFormat('es-BO'), fmt1 = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function n0(x) { return fmt.format(Math.round(x)); }
  function n1(x) { return fmt1.format(x); }
  function hex(c) { return c.replace('#', '').toUpperCase(); }
  function hoyLargo() { return new Intl.DateTimeFormat('es-BO', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()); }
  function hoyISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function archivo(base, ext) { return base.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + hoyISO() + '.' + ext; }
  function textoPeriodo() { return V.estado.periodo === 'promedio' ? 'promedio anual ' + ANIOS[0] + '–' + ULTIMO : 'año ' + V.estado.periodo; }
  function textoPesos() { var p = V.estado.pesos, t = V.totalPesos(); return 'Fuego ' + Math.round(100 * p.fuego / t) + '%, Personas ' + Math.round(100 * p.personas / t) + '%, Vivienda ' + Math.round(100 * p.vivienda / t) + '%'; }
  function ordenados() { return V.municipios.slice().sort(function (a, b) { return a.puesto - b.puesto; }); }
  function porNivel(id) { return ordenados().filter(function (r) { return r.nivel.id === id; }); }

  /* ---------- Carga perezosa de librerías ---------- */
  var cargas = {};
  function cargar(src, global) {
    if (window[global]) return Promise.resolve(window[global]);
    if (cargas[src]) return cargas[src];
    cargas[src] = new Promise(function (ok, mal) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { window[global] ? ok(window[global]) : mal(new Error('La librería ' + global + ' no se inicializó.')); };
      s.onerror = function () { delete cargas[src]; mal(new Error('No se pudo cargar ' + src + '. Verifica que la carpeta vendor/reportes esté completa.')); };
      document.head.appendChild(s);
    });
    return cargas[src];
  }
  function descargar(blob, nombre) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = nombre; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
  }
  function ocupado(boton, on) {
    if (!boton) return;
    if (on) { boton.dataset.texto = boton.innerHTML; boton.disabled = true; boton.innerHTML = 'Preparando…'; }
    else if (boton.dataset.texto) { boton.disabled = false; boton.innerHTML = boton.dataset.texto; }
  }
  function ejecutar(boton, tarea) {
    var b = boton && boton.closest('.menu') ? document.getElementById('btn-descargar') : boton;
    ocupado(b, true);
    V.avisar('Preparando el archivo…', 20000);
    return tarea().then(function (nombre) { V.avisar('Listo: se descargó ' + nombre, 5000); })
      .catch(function (e) { console.error(e); V.avisar('No se pudo generar el archivo: ' + e.message, 8000); })
      .then(function () { ocupado(b, false); });
  }
  function lienzoAPng(c) {
    return new Promise(function (ok) { c.toBlob(function (b) { b.arrayBuffer().then(function (ab) { ok(new Uint8Array(ab)); }); }, 'image/png'); });
  }

  /* ---------- Imágenes: mapa y gráfico de barras ---------- */
  function imagenMapa(destacar) {
    var g = D.limite.features[0].geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    var minx = 180, maxx = -180, miny = 90, maxy = -90;
    polys.forEach(function (p) { p[0].forEach(function (c) { minx = Math.min(minx, c[0]); maxx = Math.max(maxx, c[0]); miny = Math.min(miny, c[1]); maxy = Math.max(maxy, c[1]); }); });
    var cosLat = Math.cos(((miny + maxy) / 2) * Math.PI / 180);
    var W = 1600, margen = 40, k = (W - 2 * margen) / ((maxx - minx) * cosLat);
    var H = Math.round((maxy - miny) * k + 2 * margen);
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H);
    function px(lon, lat) { return [margen + (lon - minx) * cosLat * k, margen + (maxy - lat) * k]; }
    function trazar(geom) {
      var ps = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
      x.beginPath();
      ps.forEach(function (p) { p.forEach(function (anillo) { anillo.forEach(function (pt, i) { var q = px(pt[0], pt[1]); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); x.closePath(); }); });
    }
    var centros = {};
    D.municipios.features.forEach(function (f) {
      var r = V.porId[f.properties.id];
      trazar(f.geometry);
      x.fillStyle = r.nivel.color; x.fill('evenodd');
      x.strokeStyle = '#FFFFFF'; x.lineWidth = 2; x.stroke();
      // centro aproximado: promedio de vértices del anillo más grande
      var ps = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates, mejor = ps[0][0];
      ps.forEach(function (p) { if (p[0].length > mejor.length) mejor = p[0]; });
      var sx = 0, sy = 0; mejor.forEach(function (pt) { sx += pt[0]; sy += pt[1]; });
      centros[r.id] = px(sx / mejor.length, sy / mejor.length);
    });
    trazar(g); x.strokeStyle = '#16232C'; x.lineWidth = 4; x.stroke();
    // Marcas con el puesto de los municipios destacados
    (destacar || []).forEach(function (r) {
      var q = centros[r.id]; if (!q) return;
      x.beginPath(); x.arc(q[0], q[1], 22, 0, 2 * Math.PI); x.fillStyle = '#16232C'; x.fill();
      x.lineWidth = 3; x.strokeStyle = '#FFFFFF'; x.stroke();
      x.fillStyle = '#FFFFFF'; x.font = 'bold 24px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(r.puesto), q[0], q[1] + 1);
    });
    // Leyenda
    var lx = margen + 10, ly = H - margen - 190;
    x.fillStyle = 'rgba(255,255,255,0.94)'; x.fillRect(lx - 10, ly - 46, 300, 236);
    x.fillStyle = '#16232C'; x.font = 'bold 28px Arial, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.fillText('Prioridad', lx, ly - 8);
    V.NIVELES.forEach(function (n, i) {
      var yy = ly + 12 + i * 42;
      x.fillStyle = n.color; x.fillRect(lx, yy, 44, 28); x.strokeStyle = 'rgba(22,35,44,0.2)'; x.lineWidth = 1; x.strokeRect(lx, yy, 44, 28);
      x.fillStyle = '#16232C'; x.font = '24px Arial, sans-serif'; x.fillText(n.nombre + ' (' + n.rango + ')', lx + 58, yy + 22);
    });
    // Norte
    var nx = W - margen - 30, ny = margen + 20;
    x.fillStyle = '#16232C'; x.beginPath(); x.moveTo(nx, ny); x.lineTo(nx - 16, ny + 44); x.lineTo(nx, ny + 34); x.lineTo(nx + 16, ny + 44); x.closePath(); x.fill();
    x.font = 'bold 26px Arial, sans-serif'; x.textAlign = 'center'; x.fillText('N', nx, ny + 76);
    return lienzoAPng(c).then(function (data) { return { data: data, w: W, h: H }; });
  }

  function imagenBarras(datos, op) {
    var W = 1400, H = 520, izq = 30, der = 30, arriba = 60, abajo = 60;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H);
    var max = Math.max.apply(null, datos.map(function (d) { return d.y; })) || 1, paso = (W - izq - der) / datos.length, ancho = paso * 0.68;
    x.strokeStyle = '#C9D2D6'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, H - abajo); x.lineTo(W, H - abajo); x.stroke();
    var iMax = datos.reduce(function (m, d, i) { return d.y > datos[m].y ? i : m; }, 0);
    datos.forEach(function (d, i) {
      var h = (H - arriba - abajo) * d.y / max, bx = izq + i * paso + (paso - ancho) / 2, by = H - abajo - h;
      x.fillStyle = op.resaltar != null && op.resaltar !== d.x ? 'rgba(210,85,46,0.4)' : op.color;
      var r = Math.min(8, ancho / 2, h);
      x.beginPath(); x.moveTo(bx, H - abajo); x.lineTo(bx, by + r); x.quadraticCurveTo(bx, by, bx + r, by); x.lineTo(bx + ancho - r, by); x.quadraticCurveTo(bx + ancho, by, bx + ancho, by + r); x.lineTo(bx + ancho, H - abajo); x.closePath(); x.fill();
      x.fillStyle = '#56646D'; x.font = '26px Arial, sans-serif'; x.textAlign = 'center';
      x.fillText(op.etiqueta(d.x), bx + ancho / 2, H - abajo + 36);
      if (i === iMax || op.resaltar === d.x || op.todos) { x.fillStyle = '#16232C'; x.font = 'bold 26px Arial, sans-serif'; x.fillText(n0(d.y), bx + ancho / 2, by - 12); }
    });
    return lienzoAPng(c).then(function (data) { return { data: data, w: W, h: H }; });
  }

  /* ---------- Piezas de Word ---------- */
  function piezasWord(docx) {
    var P = docx.Paragraph, T = docx.TextRun;
    var BORDE = { style: docx.BorderStyle.SINGLE, size: 4, color: 'D3DADD' };
    function parrafo(texto, op) {
      op = op || {};
      var runs = Array.isArray(texto) ? texto : [new T({ text: texto, bold: op.negrita, color: op.color, size: op.tam, italics: op.cursiva })];
      return new P({ children: runs, spacing: { after: op.despues != null ? op.despues : 120, line: 276 }, alignment: op.alinear, heading: op.titulo, bullet: op.vineta ? { level: 0 } : undefined, keepNext: op.unir });
    }
    function negrita(t) { return new T({ text: t, bold: true }); }
    function normal(t) { return new T({ text: t }); }
    function celda(texto, op) {
      op = op || {};
      return new docx.TableCell({
        children: [new P({ alignment: op.alinear || docx.AlignmentType.LEFT, spacing: { after: 0 }, children: [new T({ text: String(texto), bold: op.negrita, color: op.color || '16232C', size: op.tam || 19 })] })],
        shading: op.fondo ? { type: docx.ShadingType.CLEAR, color: 'auto', fill: op.fondo } : undefined,
        width: op.ancho ? { size: op.ancho, type: docx.WidthType.DXA } : undefined
      });
    }
    function tabla(cabeceras, filas, anchos, op) {
      op = op || {};
      var cab = new docx.TableRow({ tableHeader: true, children: cabeceras.map(function (t, i) { return celda(t, { negrita: true, color: 'FFFFFF', fondo: '16232C', ancho: anchos[i], alinear: i >= (op.numDesde || 99) ? docx.AlignmentType.RIGHT : docx.AlignmentType.LEFT }); }) });
      var cuerpo = filas.map(function (f, j) {
        return new docx.TableRow({ cantSplit: true, children: f.map(function (v, i) {
          var o = typeof v === 'object' && v !== null && !Array.isArray(v) ? v : { t: v };
          return celda(o.t, { ancho: anchos[i], fondo: o.fondo || (j % 2 ? 'F3F6F7' : undefined), color: o.color, negrita: o.negrita, alinear: i >= (op.numDesde || 99) ? docx.AlignmentType.RIGHT : docx.AlignmentType.LEFT });
        }) });
      });
      return new docx.Table({ rows: [cab].concat(cuerpo), columnWidths: anchos, width: { size: anchos.reduce(function (a, b) { return a + b; }, 0), type: docx.WidthType.DXA },
        borders: { top: BORDE, bottom: BORDE, left: BORDE, right: BORDE, insideHorizontal: BORDE, insideVertical: BORDE },
        margins: { top: 50, bottom: 50, left: 90, right: 90 } });
    }
    function imagen(img, anchoPx) {
      return new P({ alignment: docx.AlignmentType.CENTER, spacing: { after: 80 }, children: [new docx.ImageRun({ type: 'png', data: img.data, transformation: { width: anchoPx, height: Math.round(anchoPx * img.h / img.w) } })] });
    }
    function leyendaFigura(t) { return parrafo([new T({ text: t, italics: true, color: '56646D', size: 18 })], { despues: 200, alinear: docx.AlignmentType.CENTER }); }
    function h1(t) { return new P({ heading: docx.HeadingLevel.HEADING_1, children: [new T(t)], keepNext: true }); }
    function h2(t) { return new P({ heading: docx.HeadingLevel.HEADING_2, children: [new T(t)], keepNext: true }); }
    function nivelCelda(r) { return { t: r.nivel.nombre, fondo: hex(r.nivel.color), color: r.nivel.id === 'maxima' ? 'FFFFFF' : '16232C', negrita: true }; }
    function documento(hijos, tituloPie) {
      return new docx.Document({
        creator: 'Visor Web SIG de Riesgo por Incendios', title: tituloPie, description: 'Reporte generado con el Visor SIG de riesgo por incendios de Santa Cruz',
        styles: {
          default: { document: { run: { font: 'Calibri', size: 21, color: '16232C' } } },
          paragraphStyles: [
            { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { font: 'Calibri Light', size: 52, bold: true, color: '16232C' }, paragraph: { spacing: { after: 120 } } },
            { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Calibri', size: 30, bold: true, color: 'A3232E' }, paragraph: { spacing: { before: 360, after: 140 } } },
            { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Calibri', size: 24, bold: true, color: '16232C' }, paragraph: { spacing: { before: 240, after: 100 } } }
          ]
        },
        sections: [{
          properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1134, bottom: 1134, left: 1247, right: 1247 } } },
          footers: { default: new docx.Footer({ children: [new P({ alignment: docx.AlignmentType.RIGHT, children: [
            new T({ text: tituloPie + '   |   Página ', size: 16, color: '7A878F' }), new T({ children: [docx.PageNumber.CURRENT], size: 16, color: '7A878F' }),
            new T({ text: ' de ', size: 16, color: '7A878F' }), new T({ children: [docx.PageNumber.TOTAL_PAGES], size: 16, color: '7A878F' })] })] }) },
          children: hijos
        }]
      });
    }
    return { P: P, T: T, parrafo: parrafo, negrita: negrita, normal: normal, tabla: tabla, imagen: imagen, leyendaFigura: leyendaFigura, h1: h1, h2: h2, nivelCelda: nivelCelda, documento: documento };
  }

  function fuentesWord(w) {
    return [
      w.parrafo([w.negrita('Focos de calor: '), w.normal('NASA FIRMS, sensor MODIS Colección 6.1, archivos anuales de Bolivia ' + ANIOS[0] + '–' + ULTIMO + '. Solo detecciones de vegetación con confianza de 30% o más, dentro del departamento. https://firms.modaps.eosdis.nasa.gov/country/')], { vineta: true }),
      w.parrafo([w.negrita('Población: '), w.normal('INE, Censo de Población y Vivienda 2024, tabulados por municipio (población 2012 y 2024). https://cpv2024.ine.gob.bo/')], { vineta: true }),
      w.parrafo([w.negrita('Vivienda y pobreza: '), w.normal('INE, Censo 2024, componentes del índice de Necesidades Básicas Insatisfechas (NBI) por municipio.')], { vineta: true }),
      w.parrafo([w.negrita('Límites municipales: '), w.normal('geoBoundaries, Bolivia ADM3 (límites aproximados). https://www.geoboundaries.org/')], { vineta: true })
    ];
  }

  /* ---------- Reporte completo en Word ---------- */
  function reporteWord(boton) {
    return ejecutar(boton, function () {
      return Promise.all([cargar('vendor/reportes/docx.min.js', 'docx'), imagenMapa(porNivel('maxima')),
        imagenBarras(D.serie.map(function (a) { return { x: a.anio, y: a.focos }; }), { color: '#D2552E', etiqueta: function (x) { return String(x); }, resaltar: V.estado.periodo === 'promedio' ? null : +V.estado.periodo })
      ]).then(function (res) {
        var docx = res[0], mapaImg = res[1], barrasImg = res[2], w = piezasWord(docx);
        var lista = ordenados(), max = porNivel('maxima'), alta = porNivel('alta');
        var poblTotal = lista.reduce(function (s, r) { return s + r.pob2024; }, 0);
        var pobCrit = max.concat(alta).reduce(function (s, r) { return s + r.pob2024; }, 0);
        var serie = D.serie, pico = serie.reduce(function (m, a) { return a.focos > m.focos ? a : m; }, serie[0]);
        var focosPer = V.estado.periodo === 'promedio' ? serie.reduce(function (s, a) { return s + a.focos; }, 0) / serie.length : serie.filter(function (a) { return a.anio === +V.estado.periodo; })[0].focos;
        var dm = V.datosMeses();
        var hijos = [];
        hijos.push(new w.P({ heading: docx.HeadingLevel.TITLE, children: [new w.T('Reporte de priorización de emergencias por incendios')] }));
        hijos.push(w.parrafo('Departamento de Santa Cruz, Bolivia. 56 municipios.', { tam: 26, color: '56646D', despues: 200 }));
        hijos.push(w.tabla(['Dato', 'Valor'], [
          ['Fecha del reporte', hoyLargo()],
          ['Periodo de focos de calor', textoPeriodo()],
          ['Pesos del índice de prioridad', textoPesos()],
          ['Herramienta', 'Visor Web SIG de Riesgo por Incendios y Vulnerabilidad Habitacional']
        ], [3200, 6546]));

        hijos.push(w.h1('1. Resumen'));
        hijos.push(w.parrafo([w.negrita(max.length + ' municipios tienen prioridad máxima: '), w.normal(max.map(function (r) { return r.nombre; }).join(', ') + '. '),
          w.normal('Junto con los ' + alta.length + ' municipios de prioridad alta, suman ' + n0(pobCrit) + ' habitantes (' + n1(100 * pobCrit / poblTotal) + '% de la población del departamento).')]));
        hijos.push(w.parrafo('En Santa Cruz se detectaron ' + n0(focosPer) + ' focos de calor ' + (V.estado.periodo === 'promedio' ? 'por año en promedio entre ' + ANIOS[0] + ' y ' + ULTIMO : 'en ' + V.estado.periodo) + '. ' +
          pico.anio + ' fue el peor año de la serie, con ' + n0(pico.focos) + ' focos. De julio a octubre se concentra el ' + dm.pctTemporada + '% de los focos, con ' + V.MESES_LARGO[dm.mesPico] + ' como mes más crítico: es la ventana para tener brigadas, alertas y planes de evacuación listos.'));
        hijos.push(w.h2('Municipios por nivel de prioridad'));
        hijos.push(w.tabla(['Nivel', 'Municipios', 'Habitantes', '% de la población'], V.NIVELES.map(function (n) {
          var g = porNivel(n.id), pob = g.reduce(function (s, r) { return s + r.pob2024; }, 0);
          return [{ t: n.nombre + ' (' + n.rango + ')', fondo: hex(n.color), color: n.id === 'maxima' ? 'FFFFFF' : '16232C', negrita: true }, String(g.length), n0(pob), n1(100 * pob / poblTotal) + '%'];
        }), [3300, 1900, 2300, 2246], { numDesde: 1 }));

        hijos.push(w.h1('2. Mapa de prioridad'));
        hijos.push(w.imagen(mapaImg, 600));
        hijos.push(w.leyendaFigura('Figura 1. Nivel de prioridad por municipio (' + textoPeriodo() + '). Los números marcan el puesto de los municipios en prioridad máxima.'));

        hijos.push(w.h1('3. Municipios que requieren atención primero'));
        max.concat(alta).forEach(function (r) {
          hijos.push(w.parrafo([w.negrita(r.puesto + '. ' + r.nombre + ' (provincia ' + r.provincia + '): '), w.normal('prioridad ' + r.nivel.nombre.toLowerCase() + ', ' + Math.round(r.indice) + ' puntos. '),
            w.normal(n0(V.focosDe(r)) + ' focos de calor ' + (V.estado.periodo === 'promedio' ? 'al año' : 'en ' + V.estado.periodo) + ', ' + n0(r.pob2024) + ' habitantes y ' + n1(r.mat_inad_pct) + '% de la población en vivienda precaria. ' + V.textoPorque(r).split('. ').slice(1).join('. '))], { vineta: true }));
        });

        hijos.push(w.h1('4. Ranking de los 56 municipios'));
        hijos.push(w.parrafo('Focos de calor: ' + textoPeriodo() + '. Vivienda precaria: % de personas en vivienda con techo, paredes o piso inadecuados (Censo 2024).', { tam: 18, color: '56646D' }));
        hijos.push(w.tabla(['N°', 'Municipio', 'Provincia', 'Puntaje', 'Nivel', 'Focos', 'Habitantes', 'Vivienda precaria'], lista.map(function (r) {
          return [String(r.puesto), r.nombre, r.provincia, String(Math.round(r.indice)), w.nivelCelda(r), n0(V.focosDe(r)), n0(r.pob2024), n1(r.mat_inad_pct) + '%'];
        }), [520, 2150, 1550, 900, 1050, 1150, 1250, 1176], { numDesde: 5 }));

        hijos.push(w.h1('5. ¿Cuándo ocurre el fuego?'));
        hijos.push(w.imagen(barrasImg, 600));
        hijos.push(w.leyendaFigura('Figura 2. Focos de calor por año en el departamento de Santa Cruz (MODIS, NASA FIRMS).'));
        hijos.push(w.parrafo('Por mes (' + (dm.sel ? 'año ' + dm.sel : 'suma ' + ANIOS[0] + '–' + ULTIMO) + '): ' + dm.meses.map(function (v, i) { return V.MESES_LARGO[i] + ' ' + n0(v); }).join(', ') + '.', { tam: 19 }));

        hijos.push(w.h1('6. Acciones sugeridas por nivel'));
        V.NIVELES.forEach(function (n) {
          hijos.push(w.h2('Prioridad ' + n.nombre.toLowerCase() + ' (' + porNivel(n.id).length + ' municipios)'));
          n.acciones.forEach(function (a) { hijos.push(w.parrafo(a, { vineta: true, despues: 60 })); });
        });
        hijos.push(w.parrafo('Son sugerencias orientativas; cada municipio debe ajustarlas a su plan de emergencias y a las alertas oficiales del SENAMHI y Defensa Civil.', { cursiva: true, color: '56646D', tam: 19 }));

        hijos.push(w.h1('7. Metodología'));
        hijos.push(w.parrafo('El índice de prioridad (0 a 100) suma tres factores normalizados entre 0 y 1, multiplicados por sus pesos (' + textoPesos() + '):'));
        hijos.push(w.parrafo([w.negrita('Fuego: '), w.normal('70% cantidad de focos de calor del periodo (escala logarítmica, relativa al municipio con más focos) + 30% porcentaje del territorio con fuego en 3 o más de los últimos 10 años (celdas de ~1 km).')], { vineta: true }));
        hijos.push(w.parrafo([w.negrita('Personas: '), w.normal('población 2024 en escala logarítmica, entre el municipio menos y el más poblado.')], { vineta: true }));
        hijos.push(w.parrafo([w.negrita('Vivienda: '), w.normal('porcentaje de personas en vivienda con materiales inadecuados (NBI), entre el mínimo y el máximo del departamento.')], { vineta: true }));
        hijos.push(w.parrafo('Niveles: Máxima 55 a 100, Alta 45 a 54, Media 30 a 44 y Baja 0 a 29 puntos.'));
        hijos.push(w.h1('8. Fuentes'));
        fuentesWord(w).forEach(function (p) { hijos.push(p); });
        hijos.push(w.h1('9. Límites del análisis'));
        ['Un foco de calor no siempre es un incendio: puede ser una quema agrícola o un chaqueo. El índice mide presión de fuego, no incendios confirmados.',
          'La frecuencia de quema se estima con la repetición de focos de calor; conviene contrastarla con áreas quemadas (MODIS MCD64A1) en ArcMap.',
          'Los límites municipales de geoBoundaries son aproximados.',
          'El índice orienta la planificación; no reemplaza las alertas oficiales ni el monitoreo diario de incendios activos.'
        ].forEach(function (t) { hijos.push(w.parrafo(t, { vineta: true, despues: 60 })); });

        var doc = w.documento(hijos, 'Priorización de emergencias por incendios, Santa Cruz');
        var nombre = archivo('Reporte_incendios_Santa_Cruz', 'docx');
        return docx.Packer.toBlob(doc).then(function (blob) { descargar(blob, nombre); return nombre; });
      });
    });
  }

  /* ---------- Ficha de un municipio en Word ---------- */
  function fichaWord(r, boton) {
    return ejecutar(boton, function () {
      return Promise.all([cargar('vendor/reportes/docx.min.js', 'docx'),
        imagenBarras(ANIOS.map(function (a) { return { x: a, y: r['focos_' + a] }; }), { color: '#D2552E', etiqueta: function (x) { return String(x); }, resaltar: V.estado.periodo === 'promedio' ? null : +V.estado.periodo, todos: true })
      ]).then(function (res) {
        var docx = res[0], barras = res[1], w = piezasWord(docx);
        var crec = 100 * (r.pob2024 - r.pob2012) / r.pob2012, pico = V.picoDe(r);
        var hijos = [];
        hijos.push(new w.P({ heading: docx.HeadingLevel.TITLE, children: [new w.T(r.nombre)] }));
        hijos.push(w.parrafo('Ficha municipal de riesgo por incendios. Provincia ' + r.provincia + ', Santa Cruz, Bolivia.', { tam: 24, color: '56646D', despues: 200 }));
        hijos.push(w.tabla(['Prioridad', 'Puntaje', 'Puesto', 'Periodo de focos'], [[w.nivelCelda(r), Math.round(r.indice) + ' de 100', r.puesto + ' de 56', textoPeriodo()]], [2400, 2200, 2200, 2946]));
        hijos.push(w.parrafo(''));
        hijos.push(w.parrafo(V.textoPorque(r)));
        hijos.push(w.h1('Por qué tiene esta prioridad'));
        hijos.push(w.tabla(['Factor', 'Dato principal', 'Aporte al puntaje'], [
          [{ t: 'Fuego', fondo: 'FBEDE6', negrita: true }, n0(V.focosDe(r)) + ' focos de calor ' + (V.estado.periodo === 'promedio' ? 'al año' : 'en ' + V.estado.periodo) + '; fuego repetido en el ' + n1(r.rec_area_pct) + '% del territorio', Math.round(r.aporte.fuego) + ' puntos'],
          [{ t: 'Personas', fondo: 'E7F0F7', negrita: true }, n0(r.pob2024) + ' habitantes (Censo 2024)', Math.round(r.aporte.personas) + ' puntos'],
          [{ t: 'Vivienda', fondo: 'F5EFE2', negrita: true }, n1(r.mat_inad_pct) + '% de la población en vivienda precaria (' + n0(r.mat_inad_n) + ' personas)', Math.round(r.aporte.vivienda) + ' puntos']
        ], [1700, 5946, 2100], { numDesde: 2 }));
        hijos.push(w.h1('Acciones sugeridas'));
        r.nivel.acciones.forEach(function (a) { hijos.push(w.parrafo(a, { vineta: true, despues: 60 })); });
        hijos.push(w.parrafo('Sugerencias orientativas según el nivel de prioridad; deben ajustarse al plan de emergencias del municipio.', { cursiva: true, color: '56646D', tam: 19 }));
        hijos.push(w.h1('Fuego'));
        hijos.push(w.imagen(barras, 600));
        hijos.push(w.leyendaFigura('Focos de calor por año en ' + r.nombre + ' (MODIS, NASA FIRMS). Su peor año fue ' + pico + '.'));
        hijos.push(w.tabla(['Indicador', 'Valor'], [
          ['Focos de calor, promedio anual ' + ANIOS[0] + '–' + ULTIMO, n0(r.focos_promedio)],
          ['Focos de calor en ' + pico + ' (peor año)', n0(r['focos_' + pico])],
          ['Territorio con fuego en 3 o más años (2015–2024)', n1(r.rec_area_pct) + '%'],
          ['Territorio con algún foco en 10 años', n1(r.quema_area_pct) + '%']
        ], [6400, 3346], { numDesde: 1 }));
        hijos.push(w.h1('Personas y vivienda'));
        hijos.push(w.tabla(['Indicador', 'Valor'], [
          ['Habitantes, Censo 2024', n0(r.pob2024)],
          ['Habitantes, Censo 2012', n0(r.pob2012)],
          ['Cambio de población 2012–2024', (crec >= 0 ? '+' : '−') + n1(Math.abs(crec)) + '%'],
          ['Habitantes por km²', n1(r.densidad)],
          ['Superficie del municipio (km², aprox.)', n0(r.area_km2)],
          ['Personas en vivienda con materiales inadecuados', n1(r.mat_inad_pct) + '% (' + n0(r.mat_inad_n) + ')'],
          ['Lo mismo en el Censo 2012', n1(r.mat_inad_pct_2012) + '%'],
          ['Sin agua y saneamiento adecuados', n1(r.agua_san_pct) + '%'],
          ['Población en situación de pobreza (NBI)', n1(r.pobres_pct) + '%']
        ], [6400, 3346], { numDesde: 1 }));
        hijos.push(w.parrafo(''));
        hijos.push(w.parrafo('En ' + r.nombre + ', ' + V.unoDeCada(r.mat_inad_pct) + ' vive en una vivienda frágil ante el fuego y el humo.', { despues: 200 }));
        hijos.push(w.h1('Fuentes'));
        fuentesWord(w).forEach(function (p) { hijos.push(p); });
        hijos.push(w.parrafo('Generado el ' + hoyLargo() + ' con el Visor Web SIG de Riesgo por Incendios. Pesos del índice: ' + textoPesos() + '.', { cursiva: true, color: '56646D', tam: 18 }));
        var doc = w.documento(hijos, 'Ficha de ' + r.nombre);
        var nombre = archivo('Ficha_' + r.nombre, 'docx');
        return docx.Packer.toBlob(doc).then(function (blob) { descargar(blob, nombre); return nombre; });
      });
    });
  }

  /* ---------- Datos en Excel ---------- */
  function datosExcel(boton) {
    return ejecutar(boton, function () {
      return cargar('vendor/reportes/exceljs.min.js', 'ExcelJS').then(function (ExcelJS) {
        var wb = new ExcelJS.Workbook();
        wb.creator = 'Visor Web SIG de Riesgo por Incendios'; wb.created = new Date();
        var TINTA = 'FF16232C', BLANCO = 'FFFFFFFF', GRIS = 'FFF3F6F7';
        function cabecera(fila) {
          fila.eachCell(function (c) { c.font = { bold: true, color: { argb: BLANCO } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TINTA } }; c.alignment = { vertical: 'middle', wrapText: true }; });
          fila.height = 32;
        }
        function nivelCelda(c, r) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + hex(r.nivel.color) } };
          c.font = { bold: true, color: { argb: r.nivel.id === 'maxima' ? BLANCO : TINTA } };
        }
        var lista = ordenados();

        // Hoja Resumen
        var hr = wb.addWorksheet('Resumen', { views: [{ showGridLines: false }], properties: { tabColor: { argb: 'FFA3232E' } } });
        hr.columns = [{ width: 34 }, { width: 22 }, { width: 18 }, { width: 18 }, { width: 22 }];
        hr.addRow(['Priorización de emergencias por incendios, Santa Cruz']).font = { bold: true, size: 16, color: { argb: TINTA } };
        hr.addRow(['Generado el ' + hoyLargo() + ' con el Visor Web SIG de Riesgo por Incendios']).font = { italic: true, color: { argb: 'FF56646D' } };
        hr.addRow([]);
        [['Periodo de focos de calor', textoPeriodo()], ['Pesos del índice', textoPesos()], ['Municipios analizados', 56]].forEach(function (f) { var row = hr.addRow(f); row.getCell(1).font = { bold: true }; });
        hr.addRow([]);
        var cabN = hr.addRow(['Nivel de prioridad', 'Municipios', 'Habitantes', '% población']); cabecera(cabN);
        var pobTotal = lista.reduce(function (s, r) { return s + r.pob2024; }, 0);
        V.NIVELES.forEach(function (n) {
          var g = porNivel(n.id), pob = g.reduce(function (s, r) { return s + r.pob2024; }, 0);
          var row = hr.addRow([n.nombre + ' (' + n.rango + ')', g.length, pob, pob / pobTotal]);
          nivelCelda(row.getCell(1), { nivel: n }); row.getCell(3).numFmt = '#,##0'; row.getCell(4).numFmt = '0.0%';
        });
        hr.addRow([]);
        var cabT = hr.addRow(['Municipios en prioridad máxima', 'Provincia', 'Puntaje', 'Focos', 'Habitantes']); cabecera(cabT);
        porNivel('maxima').forEach(function (r) {
          var row = hr.addRow([r.puesto + '. ' + r.nombre, r.provincia, Math.round(r.indice), Math.round(V.focosDe(r)), r.pob2024]);
          row.getCell(4).numFmt = '#,##0'; row.getCell(5).numFmt = '#,##0';
        });

        // Hoja Prioridades
        var hp = wb.addWorksheet('Prioridades', { views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }] });
        var cols = [
          ['Puesto', 'puesto', 8, '0'], ['Municipio', 'nombre', 28], ['Provincia', 'provincia', 20], ['Puntaje (0-100)', 'puntaje', 11, '0.0'], ['Nivel', 'nivel', 10],
          ['Aporte fuego', 'af', 10, '0.0'], ['Aporte personas', 'ap', 10, '0.0'], ['Aporte vivienda', 'av', 10, '0.0'],
          ['Focos de calor (' + textoPeriodo() + ')', 'focos', 14, '#,##0'], ['Focos promedio ' + ANIOS[0] + '-' + ULTIMO, 'fprom', 13, '#,##0'],
          ['% territorio con fuego recurrente (3+ años)', 'rec', 14, '0.0'], ['% territorio con algún foco (10 años)', 'quema', 14, '0.0'],
          ['Habitantes 2024', 'pob', 13, '#,##0'], ['Habitantes 2012', 'pob12', 13, '#,##0'], ['Cambio población %', 'crec', 11, '0.0'], ['Habitantes por km²', 'dens', 11, '0.0'],
          ['% en vivienda precaria', 'viv', 12, '0.0'], ['Personas en vivienda precaria', 'vivn', 13, '#,##0'], ['% vivienda precaria 2012', 'viv12', 12, '0.0'],
          ['% sin agua y saneamiento', 'agua', 12, '0.0'], ['% pobreza NBI', 'pobre', 11, '0.0'], ['Superficie km²', 'area', 12, '#,##0']
        ];
        hp.columns = cols.map(function (c) { return { header: c[0], key: c[1], width: c[2], style: c[3] ? { numFmt: c[3] } : {} }; });
        cabecera(hp.getRow(1)); hp.getRow(1).height = 48;
        lista.forEach(function (r) {
          var row = hp.addRow({ puesto: r.puesto, nombre: r.nombre, provincia: r.provincia, puntaje: Math.round(r.indice * 10) / 10, nivel: r.nivel.nombre,
            af: r.aporte.fuego, ap: r.aporte.personas, av: r.aporte.vivienda, focos: Math.round(V.focosDe(r)), fprom: Math.round(r.focos_promedio),
            rec: r.rec_area_pct, quema: r.quema_area_pct, pob: r.pob2024, pob12: r.pob2012, crec: 100 * (r.pob2024 - r.pob2012) / r.pob2012, dens: r.densidad,
            viv: r.mat_inad_pct, vivn: r.mat_inad_n, viv12: r.mat_inad_pct_2012, agua: r.agua_san_pct, pobre: r.pobres_pct, area: r.area_km2 });
          nivelCelda(row.getCell('nivel'), r);
        });
        hp.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
        hp.addConditionalFormatting({ ref: 'D2:D57', rules: [{ type: 'dataBar', minLength: 0, maxLength: 100, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 100 }], color: { argb: 'FFDC7134' } }] });

        // Hoja Focos por año
        var hf = wb.addWorksheet('Focos por año', { views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }] });
        hf.columns = [{ header: 'Municipio', key: 'm', width: 28 }, { header: 'Provincia', key: 'p', width: 20 }]
          .concat(ANIOS.map(function (a) { return { header: String(a), key: 'a' + a, width: 9, style: { numFmt: '#,##0' } }; }))
          .concat([{ header: 'Total ' + ANIOS[0] + '-' + ULTIMO, key: 'tot', width: 13, style: { numFmt: '#,##0' } }, { header: 'Promedio anual', key: 'prom', width: 12, style: { numFmt: '#,##0' } }]);
        cabecera(hf.getRow(1));
        lista.slice().sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); }).forEach(function (r) {
          var o = { m: r.nombre, p: r.provincia }, t = 0;
          ANIOS.forEach(function (a) { o['a' + a] = r['focos_' + a]; t += r['focos_' + a]; });
          o.tot = t; o.prom = Math.round(t / ANIOS.length); hf.addRow(o);
        });
        var tot = { m: 'Total Santa Cruz' }, tt = 0;
        ANIOS.forEach(function (a) { var s = lista.reduce(function (x, r) { return x + r['focos_' + a]; }, 0); tot['a' + a] = s; tt += s; });
        tot.tot = tt; tot.prom = Math.round(tt / ANIOS.length);
        var filaTot = hf.addRow(tot); filaTot.font = { bold: true }; filaTot.eachCell(function (c) { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRIS } }; });
        var ultimaCol = String.fromCharCode(66 + ANIOS.length);
        hf.addConditionalFormatting({ ref: 'C2:' + ultimaCol + '57', rules: [{ type: 'colorScale', cfvo: [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }], color: [{ argb: 'FFFFFFFF' }, { argb: 'FFF6B25A' }, { argb: 'FFA3232E' }] }] });

        // Hoja Departamento
        var hd = wb.addWorksheet('Departamento');
        var mesesCorto = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        hd.columns = [{ header: 'Año', key: 'a', width: 8 }, { header: 'Focos en Santa Cruz', key: 's', width: 14, style: { numFmt: '#,##0' } }, { header: 'Focos en Bolivia', key: 'b', width: 14, style: { numFmt: '#,##0' } }, { header: '% de Bolivia', key: 'p', width: 11, style: { numFmt: '0.0%' } }]
          .concat(mesesCorto.map(function (m, i) { return { header: m, key: 'm' + i, width: 8, style: { numFmt: '#,##0' } }; }));
        cabecera(hd.getRow(1));
        D.serie.forEach(function (a) { var o = { a: a.anio, s: a.focos, b: a.focos_bolivia, p: a.focos / a.focos_bolivia }; a.meses.forEach(function (v, i) { o['m' + i] = v; }); hd.addRow(o); });
        hd.addRow([]);
        hd.addRow(['Nota: focos MODIS (NASA FIRMS) de vegetación con confianza de 30% o más. "Focos en Bolivia" incluye todas las detecciones del archivo nacional.']).font = { italic: true, color: { argb: 'FF56646D' } };

        // Hoja Metodología
        var hm = wb.addWorksheet('Metodología y fuentes', { views: [{ showGridLines: false }] });
        hm.columns = [{ width: 30 }, { width: 110 }];
        [['Índice de prioridad', 'Puntaje de 0 a 100 = pesos × (Fuego + Personas + Vivienda), cada factor normalizado entre 0 y 1. Pesos usados: ' + textoPesos() + '.'],
          ['Fuego', '70% focos de calor del periodo (escala logarítmica, relativa al máximo) + 30% % del territorio con fuego en 3 o más de 10 años (celdas de ~1 km).'],
          ['Personas', 'Población 2024 en escala logarítmica, entre el municipio menos y el más poblado.'],
          ['Vivienda', '% de personas en vivienda con materiales inadecuados (techo, paredes o piso), componente del NBI del Censo 2024.'],
          ['Niveles', 'Máxima 55 a 100, Alta 45 a 54, Media 30 a 44, Baja 0 a 29.'],
          ['Focos de calor', 'NASA FIRMS, MODIS Colección 6.1, archivos anuales de Bolivia ' + ANIOS[0] + '–' + ULTIMO + '. https://firms.modaps.eosdis.nasa.gov/country/'],
          ['Población', 'INE, Censo de Población y Vivienda 2024, tabulados por municipio. https://cpv2024.ine.gob.bo/'],
          ['Vivienda y pobreza', 'INE, Censo 2024, componentes del índice NBI por municipio.'],
          ['Límites municipales', 'geoBoundaries, Bolivia ADM3 (aproximados). https://www.geoboundaries.org/'],
          ['Límites del análisis', 'Un foco de calor no siempre es un incendio. La frecuencia de quema se estima con focos y conviene validarla con áreas quemadas (MCD64A1) en ArcMap. El índice orienta la planificación y no reemplaza alertas oficiales.']
        ].forEach(function (f) { var row = hm.addRow(f); row.getCell(1).font = { bold: true }; row.getCell(2).alignment = { wrapText: true, vertical: 'top' }; row.getCell(1).alignment = { vertical: 'top' }; });

        var nombre = archivo('Datos_incendios_Santa_Cruz', 'xlsx');
        return wb.xlsx.writeBuffer().then(function (buf) {
          descargar(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nombre);
          return nombre;
        });
      });
    });
  }

  window.REPORTES = { word: reporteWord, excel: datosExcel, ficha: fichaWord, imagenMapa: imagenMapa };
})();
