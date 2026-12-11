/*
  Visor de riesgo por incendios · Santa Cruz
  Lee window.VISOR_DATOS (data/datos.js) y arma el mapa, el índice de prioridad,
  la lista de municipios, las fichas y los gráficos. Los reportes (Word y Excel) están en js/reportes.js.
*/
(function () {
  'use strict';

  var D = window.VISOR_DATOS;
  if (!D || !window.L) {
    var aviso = document.createElement('p');
    aviso.className = 'error-datos';
    aviso.textContent = !window.L
      ? 'No se pudo cargar la librería del mapa (vendor/leaflet). Verifica que la carpeta del proyecto esté completa.'
      : 'No se encontró el archivo de datos (data/datos.js). Ejecuta "python scripts/generar_datos.py" para crearlo.';
    document.body.appendChild(aviso);
    return;
  }

  /* ================= Configuración ================= */

  var ANIOS = D.anios;
  var ULTIMO = ANIOS[ANIOS.length - 1];
  var PESOS_INICIALES = { fuego: 45, personas: 25, vivienda: 30 };
  var COLORES = { fuego: '#D2552E', personas: '#2F74A8', vivienda: '#B08A3E', tinta: '#16232C' };
  var reducirMovimiento = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var NIVELES = [
    { id: 'maxima', nombre: 'Máxima', min: 55, rango: '55 a 100', color: '#A3232E', texto: '#FFFFFF',
      desc: 'Fuego intenso y recurrente, mucha población expuesta y viviendas frágiles.',
      acciones: [
        'Ubicar brigadas, agua y equipos en el municipio antes de julio, cuando empieza la temporada fuerte.',
        'Activar la alerta temprana comunitaria y revisar a diario los focos de calor de julio a octubre.',
        'Definir rutas de evacuación y albergues, empezando por los barrios y comunidades con viviendas precarias.',
        'Preparar atención de salud por humo para niños, adultos mayores y personas con enfermedades respiratorias.'
      ] },
    { id: 'alta', nombre: 'Alta', min: 45, rango: '45 a 54', color: '#DC7134', texto: '#16232C',
      desc: 'Al menos dos de los tres factores son altos.',
      acciones: [
        'Actualizar el plan de contingencia municipal contra incendios antes de la temporada seca.',
        'Capacitar y equipar a bomberos voluntarios y guardaparques locales.',
        'Controlar las quemas y chaqueos con autorización y calendario.',
        'Revisar los focos de calor varias veces por semana entre julio y octubre.'
      ] },
    { id: 'media', nombre: 'Media', min: 30, rango: '30 a 44', color: '#EFB65A', texto: '#16232C',
      desc: 'Riesgo moderado en comparación con el resto del departamento.',
      acciones: [
        'Hacer campañas de prevención de quemas con productores y comunidades.',
        'Coordinar apoyo con los municipios vecinos de prioridad alta o máxima.',
        'Monitorear los focos de calor cada semana durante la temporada seca.'
      ] },
    { id: 'baja', nombre: 'Baja', min: -1, rango: '0 a 29', color: '#E9E1CC', texto: '#16232C',
      desc: 'Poco fuego o poca exposición en comparación con el resto del departamento.',
      acciones: [
        'Mantener la prevención y la vigilancia de quemas.',
        'Ofrecer apoyo con personal o equipos a los municipios vecinos de mayor prioridad.'
      ] }
  ];

  var MODOS = {
    prioridad: { etiqueta: 'Prioridad', icono: null },
    fuego: { etiqueta: 'Fuego', icono: 'fuego', cortes: [50, 250, 1000, 5000], colores: ['#FBE3A1', '#F6B25A', '#E7773A', '#C2412C', '#7E1526'] },
    personas: { etiqueta: 'Personas', icono: 'personas', cortes: [5000, 15000, 50000, 150000], colores: ['#DDE8F1', '#A9C7E0', '#6C9FC8', '#2F74A8', '#123F66'] },
    vivienda: { etiqueta: 'Vivienda', icono: 'vivienda', cortes: [10, 20, 30, 45], colores: ['#F3EAD6', '#E2CB98', '#C9A35E', '#A07A35', '#6B4E1E'] }
  };
  var RAMPA_FOCOS = { cortes: [10, 50, 150, 400], colores: ['#FBE3A1', '#F6B25A', '#E7773A', '#C2412C', '#7E1526'] };
  var RAMPA_FRECUENCIA = { cortes: [3, 5, 7, 9], colores: ['#E3D3C3', '#C59C7D', '#93604A', '#5E3029', '#2C1413'] };
  var GRADIENTE_CALOR = { 0.15: '#FCE7A2', 0.4: '#F6B25A', 0.6: '#E7773A', 0.8: '#C2412C', 1.0: '#6E0F22' };

  var estado = {
    periodo: 'promedio', modo: 'prioridad', pesos: Object.assign({}, PESOS_INICIALES),
    seleccion: null, filtroNivel: null, busqueda: '', orden: 'prioridad',
    capas: { municipios: true, calor: false, focos: false, frecuencia: false },
    base: 'mapa', paso: 0
  };

  /* ================= Utilidades ================= */

  var $ = function (sel) { return document.querySelector(sel); };
  var fmt = new Intl.NumberFormat('es-BO');
  var fmt1 = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function n0(x) { return fmt.format(Math.round(x)); }
  function n1(x) { return fmt1.format(x); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sinTildes(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function claseDe(valor, cortes) { for (var i = 0; i < cortes.length; i++) { if (valor < cortes[i]) return i; } return cortes.length; }
  function nivelDe(indice) {
    if (!isFinite(indice)) indice = 0;
    for (var i = 0; i < NIVELES.length; i++) { if (indice >= NIVELES[i].min) return NIVELES[i]; }
    return NIVELES[NIVELES.length - 1];
  }
  function guardar(clave, valor) { try { localStorage.setItem(clave, valor); } catch (e) { /* sin almacenamiento */ } }
  function leer(clave) { try { return localStorage.getItem(clave); } catch (e) { return null; } }
  function icono(nombre, clase) { return '<svg class="' + (clase || '') + '" aria-hidden="true"><use href="#i-' + nombre + '"/></svg>'; }
  function etiquetaPeriodo(corta) {
    if (estado.periodo === 'promedio') return corta ? 'al año (prom. ' + ANIOS[0] + '–' + ULTIMO + ')' : 'promedio anual ' + ANIOS[0] + '–' + ULTIMO;
    return 'en ' + estado.periodo;
  }
  function unoDeCada(pct) {
    if (pct >= 45) return 'casi 1 de cada 2 personas';
    if (pct >= 30) return 'cerca de 1 de cada 3 personas';
    if (pct >= 22) return 'cerca de 1 de cada 4 personas';
    if (pct >= 17) return 'cerca de 1 de cada 5 personas';
    if (pct >= 9) return 'cerca de 1 de cada 10 personas';
    return 'menos de 1 de cada 10 personas';
  }
  function abreviar(v) { return v >= 10000 ? n0(v / 1000) + ' mil' : n0(v); }
  function avisar(texto, ms) {
    var t = $('#toast'); t.textContent = texto; t.hidden = false;
    clearTimeout(avisar._t); avisar._t = setTimeout(function () { t.hidden = true; }, ms || 3500);
  }

  /* ================= Datos e índice ================= */

  var municipios = D.indicadores.map(function (r) {
    var suma = 0;
    ANIOS.forEach(function (a) { suma += r['focos_' + a]; });
    r.focos_promedio = suma / ANIOS.length;
    r.busca = sinTildes(r.nombre + ' ' + r.provincia + ' ' + r.ine_nombre);
    return r;
  });
  var porId = {};
  municipios.forEach(function (r) { porId[r.id] = r; });
  function focosDe(r) { return estado.periodo === 'promedio' ? r.focos_promedio : r['focos_' + estado.periodo]; }

  var logPob = municipios.map(function (r) { return Math.log10(r.pob2024); });
  var POB_MIN = Math.min.apply(null, logPob), POB_MAX = Math.max.apply(null, logPob);
  var VIV = municipios.map(function (r) { return r.mat_inad_pct; });
  var VIV_MIN = Math.min.apply(null, VIV), VIV_MAX = Math.max.apply(null, VIV);
  var REC_MAX = Math.max.apply(null, municipios.map(function (r) { return r.rec_area_pct; }));
  municipios.forEach(function (r) {
    r.nPersonas = (Math.log10(r.pob2024) - POB_MIN) / (POB_MAX - POB_MIN);
    r.nVivienda = (r.mat_inad_pct - VIV_MIN) / (VIV_MAX - VIV_MIN);
  });

  function totalPesos() { return estado.pesos.fuego + estado.pesos.personas + estado.pesos.vivienda; }
  function calcular() {
    if (totalPesos() <= 0) estado.pesos = Object.assign({}, PESOS_INICIALES);
    var maxF = Math.max.apply(null, municipios.map(focosDe));
    var p = estado.pesos, total = totalPesos();
    municipios.forEach(function (r) {
      var f1 = maxF > 0 ? Math.log1p(focosDe(r)) / Math.log1p(maxF) : 0;
      r.nFuego = 0.7 * f1 + 0.3 * (r.rec_area_pct / REC_MAX);
      r.aporte = {
        fuego: 100 * p.fuego * r.nFuego / total,
        personas: 100 * p.personas * r.nPersonas / total,
        vivienda: 100 * p.vivienda * r.nVivienda / total
      };
      r.indice = r.aporte.fuego + r.aporte.personas + r.aporte.vivienda;
      r.nivel = nivelDe(r.indice);
    });
    municipios.slice().sort(function (a, b) { return b.indice - a.indice; }).forEach(function (r, i) { r.puesto = i + 1; });
  }
  calcular();

  /* ================= Mapa ================= */

  var mapa = L.map('mapa', { zoomControl: false, minZoom: 5, maxZoom: 13, zoomSnap: 0.25, wheelPxPerZoomLevel: 90 });
  mapa.attributionControl.setPrefix(false);
  L.control.scale({ position: 'bottomright', imperial: false }).addTo(mapa);
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);

  mapa.createPane('etiquetas'); mapa.getPane('etiquetas').style.zIndex = 445; mapa.getPane('etiquetas').style.pointerEvents = 'none';
  mapa.createPane('mascara'); mapa.getPane('mascara').style.zIndex = 350;
  mapa.createPane('grilla'); mapa.getPane('grilla').style.zIndex = 420;
  mapa.getPane('grilla').style.pointerEvents = 'none'; // las capas de grilla no deben bloquear los clics sobre los municipios
  mapa.createPane('bordes'); mapa.getPane('bordes').style.zIndex = 430; mapa.getPane('bordes').style.pointerEvents = 'none';

  var ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  var ATRIB_ESRI = 'Mapa base © <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a> y colaboradores, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  var bases = {
    mapa: [
      L.tileLayer(ESRI + 'Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, attribution: ATRIB_ESRI }),
      L.tileLayer(ESRI + 'Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, pane: 'etiquetas' })
    ],
    satelite: [
      L.tileLayer(ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Imagen © Esri, Maxar, Earthstar Geographics' }),
      L.tileLayer(ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, pane: 'etiquetas' })
    ],
    relieve: [
      L.tileLayer(ESRI + 'World_Topo_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: ATRIB_ESRI })
    ]
  };
  function ponerBase(nombre) {
    Object.keys(bases).forEach(function (k) {
      bases[k].forEach(function (capa) { if (k === nombre) { if (!mapa.hasLayer(capa)) capa.addTo(mapa); } else if (mapa.hasLayer(capa)) mapa.removeLayer(capa); });
    });
  }
  ponerBase('mapa');

  (function () {
    var g = D.limite.features[0].geometry;
    var polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    var anillos = [[[-89, -179], [-89, 179], [89, 179], [89, -179]]];
    polys.forEach(function (p) { anillos.push(p[0].map(function (c) { return [c[1], c[0]]; })); });
    L.polygon(anillos, { pane: 'mascara', stroke: false, fillColor: '#E6EBEC', fillOpacity: 0.55, interactive: false }).addTo(mapa);
    L.geoJSON(D.limite, { pane: 'bordes', interactive: false, style: { color: '#16232C', weight: 1.8, fill: false, opacity: 0.9 } }).addTo(mapa);
  })();

  var esClicMapa = false;
  var capaMunicipios = L.geoJSON(D.municipios, {
    style: estiloMunicipio,
    onEachFeature: function (f, capa) {
      var r = porId[f.properties.id];
      r.capa = capa;
      capa.on({
        mouseover: function () { resaltar(r.id, true); },
        mouseout: function () { resaltar(r.id, false); },
        click: function (e) { esClicMapa = true; seleccionar(r.id, { abrirFicha: true, latlng: e.latlng, mover: false }); }
      });
      capa.bindTooltip(function () { return '<strong>' + esc(r.nombre) + '</strong><small>Prioridad ' + r.nivel.nombre.toLowerCase() + ', puesto ' + r.puesto + ' de 56</small>'; },
        { sticky: true, className: 'etq', direction: 'top', offset: [0, -8], opacity: 1 });
    }
  }).addTo(mapa);

  var limites = capaMunicipios.getBounds();
  // Debe coincidir con la consulta de la hoja inferior en css/visor.css
  var MQ_HOJA = window.matchMedia ? window.matchMedia('(max-width: 860px) and (orientation: portrait), (max-width: 860px) and (min-height: 501px)') : { matches: window.innerWidth <= 860 };
  function esMovil() { return MQ_HOJA.matches; }
  function esBaja() { return window.innerHeight <= 500; }
  function margenesMapa() {
    // Espacio que ocupan la barra y el panel flotantes, para que el mapa no quede tapado.
    var panel = document.getElementById('panel'), barra = document.querySelector('.barra');
    var arriba = barra.getBoundingClientRect().bottom + 16;
    if (esMovil()) return { paddingTopLeft: [16, arriba + 60], paddingBottomRight: [16, panel.getBoundingClientRect().height + 24] };
    var izq = document.body.classList.contains('panel-oculto') ? 24 : panel.getBoundingClientRect().right + 24;
    return { paddingTopLeft: [izq, arriba + (esBaja() ? 44 : 70)], paddingBottomRight: [esBaja() ? 56 : 70, esBaja() ? 12 : 24] };
  }
  mapa.fitBounds(limites, margenesMapa());
  mapa.setMaxBounds(limites.pad(2)); // margen amplio: con 0.8 el límite empujaba el mapa debajo del panel en pantallas de 1280–1366 px

  var ControlTodo = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd: function () {
      var b = L.DomUtil.create('button', 'control-todo');
      b.type = 'button'; b.title = 'Ver todo el departamento'; b.setAttribute('aria-label', 'Ver todo el departamento');
      b.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      L.DomEvent.disableClickPropagation(b);
      L.DomEvent.on(b, 'click', function () { mapa.closePopup(); mapa.flyToBounds(limites, Object.assign(margenesMapa(), { duration: reducirMovimiento ? 0 : 0.6 })); });
      return b;
    }
  });
  new ControlTodo().addTo(mapa);

  function otraCapa() { return estado.capas.calor || estado.capas.focos || estado.capas.frecuencia; }
  function colorMunicipio(r) {
    if (estado.modo === 'prioridad') return r.nivel.color;
    var m = MODOS[estado.modo];
    var v = estado.modo === 'fuego' ? focosDe(r) : estado.modo === 'personas' ? r.pob2024 : r.mat_inad_pct;
    return m.colores[claseDe(v, m.cortes)];
  }
  function estiloMunicipio(f) {
    var r = porId[f.properties.id], sel = estado.seleccion === r.id, otra = otraCapa(), sat = estado.base === 'satelite';
    return {
      fillColor: colorMunicipio(r),
      fillOpacity: (!estado.capas.municipios || otra) ? 0 : (sat ? 0.66 : 0.82),
      color: sel ? COLORES.tinta : (otra ? (sat ? '#FFFFFF' : '#41525D') : '#FFFFFF'),
      weight: sel ? 3 : (otra ? 0.8 : 1.1),
      opacity: estado.capas.municipios || sel ? 1 : 0
    };
  }
  function repintar() {
    capaMunicipios.setStyle(estiloMunicipio);
    if (estado.seleccion && porId[estado.seleccion].capa) porId[estado.seleccion].capa.bringToFront();
  }

  /* ---- Capas de grilla (celdas de 0,05°) ---- */
  var grilla = D.grilla; // [lon, lat, focos 2015-2024, años con fuego, id municipio]
  var MAX_CELDA = Math.max.apply(null, grilla.map(function (c) { return c[2]; }));
  var lienzo = L.canvas({ pane: 'grilla', padding: 0.3 });
  var capas = { calor: null, focos: null, frecuencia: null };

  function radioCalor() {
    var px = 0.05 * 256 * Math.pow(2, mapa.getZoom()) / 360;
    var r = Math.max(9, Math.min(60, px * 1.25));
    return { radius: r, blur: r * 1.15 };
  }
  function puntosCalor() {
    return grilla.map(function (c) {
      var r = porId[c[4]];
      return [c[1], c[0], (Math.log1p(c[2]) / Math.log1p(MAX_CELDA)) * (0.3 + 0.7 * r.nPersonas)];
    });
  }
  function crearCalor() {
    return L.heatLayer(puntosCalor(), Object.assign({ pane: 'grilla', maxZoom: 8, max: 1.1, minOpacity: 0.1, gradient: GRADIENTE_CALOR }, radioCalor()));
  }
  mapa.on('zoomend', function () { if (capas.calor && mapa.hasLayer(capas.calor)) capas.calor.setOptions(radioCalor()); });
  function crearFocos() {
    var g = L.layerGroup();
    grilla.forEach(function (c) {
      if (c[2] < 1) return;
      L.circleMarker([c[1], c[0]], { renderer: lienzo, radius: 1.6 + 7 * Math.sqrt(c[2] / MAX_CELDA), stroke: false, fillOpacity: 0.82,
        fillColor: RAMPA_FOCOS.colores[claseDe(c[2], RAMPA_FOCOS.cortes)], interactive: false }).addTo(g);
    });
    return g;
  }
  function crearFrecuencia() {
    var g = L.layerGroup(), d = 0.025;
    grilla.forEach(function (c) {
      L.rectangle([[c[1] - d, c[0] - d], [c[1] + d, c[0] + d]], { renderer: lienzo, stroke: false, fillOpacity: 0.78,
        fillColor: RAMPA_FRECUENCIA.colores[claseDe(c[3], RAMPA_FRECUENCIA.cortes)], interactive: false }).addTo(g);
    });
    return g;
  }
  function actualizarCapas() {
    ['frecuencia', 'focos', 'calor'].forEach(function (k) {
      if (estado.capas[k]) {
        if (!capas[k]) capas[k] = k === 'calor' ? crearCalor() : k === 'focos' ? crearFocos() : crearFrecuencia();
        if (!mapa.hasLayer(capas[k])) capas[k].addTo(mapa);
      } else if (capas[k] && mapa.hasLayer(capas[k])) mapa.removeLayer(capas[k]);
    });
    if (capas.calor && estado.capas.calor) capas.calor.setLatLngs(puntosCalor());
    repintar(); pintarLeyenda(); pintarVerComo();
  }

  /* ---- Selección ---- */
  var popup = L.popup({ className: 'popup', maxWidth: 310, minWidth: 290, autoPanPaddingTopLeft: [20, 120], autoPanPaddingBottomRight: [20, 40] });

  function resaltar(id, on) {
    var r = porId[id];
    if (!r || !r.capa) return;
    if (on) { r.capa.setStyle({ weight: 2.5, color: COLORES.tinta }); r.capa.bringToFront(); }
    else { r.capa.setStyle(estiloMunicipio(r.capa.feature)); if (estado.seleccion && porId[estado.seleccion].capa) porId[estado.seleccion].capa.bringToFront(); }
    document.querySelectorAll('.fila[data-id="' + id + '"], .top-fila[data-id="' + id + '"]').forEach(function (fila) { fila.classList.toggle('activa', on); });
  }
  function dentro(r, ll) {
    var g = r.capa.feature.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates, x = ll.lng, y = ll.lat, ins = false;
    polys.forEach(function (p) { p.forEach(function (a) { for (var i = 0, j = a.length - 1; i < a.length; j = i++) { if (((a[i][1] > y) !== (a[j][1] > y)) && (x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0])) ins = !ins; } }); });
    return ins;
  }
  function centroVisual(r) {
    var centro = r.capa.getBounds().getCenter(), mejor = null, dMin = Infinity;
    if (dentro(r, centro)) return centro;
    grilla.forEach(function (c) {
      if (c[4] !== r.id) return;
      var d = Math.pow(c[1] - centro.lat, 2) + Math.pow(c[0] - centro.lng, 2);
      if (d < dMin) { dMin = d; mejor = c; }
    });
    return mejor ? L.latLng(mejor[1], mejor[0]) : centro;
  }
  function seleccionar(id, op) {
    op = op || {};
    estado.seleccion = id;
    var r = porId[id];
    repintar();
    document.querySelectorAll('.fila, .top-fila').forEach(function (f) { f.classList.toggle('seleccionada', f.dataset.id === id); });
    if (op.mover !== false) mapa.flyToBounds(r.capa.getBounds(), Object.assign(margenesMapa(), { maxZoom: 9, duration: reducirMovimiento ? 0 : 0.7 }));
    var m = margenesMapa(); popup.options.autoPanPaddingTopLeft = m.paddingTopLeft; popup.options.autoPanPaddingBottomRight = m.paddingBottomRight;
    // En pantallas bajas la ficha ya está a la vista en el panel lateral: el pop-up solo taparía el mapa.
    if (esBaja() && op.abrirFicha) mapa.closePopup();
    else popup.setLatLng(op.latlng || centroVisual(r)).setContent(contenidoPopup(r)).openOn(mapa);
    if (op.abrirFicha) abrirFicha(id);
  }
  function sello(r) {
    return '<div class="sello" style="background:' + r.nivel.color + ';color:' + r.nivel.texto + '"><b>' + Math.round(r.indice) + '</b><span>' + r.nivel.nombre + '</span></div>';
  }
  function contenidoPopup(r) {
    return '<div class="pop"><div class="pop-cabeza"><div><h3>' + esc(r.nombre) + '</h3><p>Provincia ' + esc(r.provincia) + ', puesto ' + r.puesto + ' de 56</p></div>' + sello(r) + '</div>' +
      '<dl>' +
      '<div>' + icono('fuego') + '<dt>Focos de calor ' + etiquetaPeriodo(true) + '</dt><dd>' + n0(focosDe(r)) + '</dd></div>' +
      '<div>' + icono('personas') + '<dt>Habitantes (Censo 2024)</dt><dd>' + n0(r.pob2024) + '</dd></div>' +
      '<div>' + icono('vivienda') + '<dt>Vive en vivienda precaria</dt><dd>' + n1(r.mat_inad_pct) + '%</dd></div>' +
      '</dl><button type="button" class="boton" data-ficha="' + r.id + '">Ver ficha completa</button></div>';
  }
  mapa.getContainer().addEventListener('click', function (e) {
    var b = e.target.closest('[data-ficha]');
    if (b) abrirFicha(b.getAttribute('data-ficha'), true);
  });
  // Colores de los íconos dentro del pop-up
  var estiloPop = document.createElement('style');
  estiloPop.textContent = '.pop svg{color:' + COLORES.fuego + '}.pop dl div:nth-child(2) svg{color:' + COLORES.personas + '}.pop dl div:nth-child(3) svg{color:' + COLORES.vivienda + '}';
  document.head.appendChild(estiloPop);

  /* ================= Recorrido en 5 pasos ================= */
  // Cada paso enseña un solo dato en el mapa; el paso 4 los suma y el 5 lleva los resultados a un reporte.

  var PASOS = [
    { id: 'fuego', corto: 'Fuego', nombre: 'El fuego', modo: 'fuego', color: '#C9472A', desc: 'Dónde y en qué meses se quema.',
      vistas: [['municipios', 'Total por municipio'], ['focos', 'Cada foco'], ['frecuencia', 'Años con fuego']] },
    { id: 'personas', corto: 'Personas', nombre: 'Las personas', modo: 'personas', color: COLORES.personas, desc: 'Cuánta gente vive en cada municipio.',
      vistas: [['municipios', 'Habitantes por municipio'], ['calor', 'Fuego y personas juntos']] },
    { id: 'vivienda', corto: 'Vivienda', nombre: 'La vivienda', modo: 'vivienda', color: '#8C6A2A', desc: 'Qué tan frágiles son sus casas.' },
    { id: 'prioridad', corto: 'Prioridad', nombre: 'La prioridad', modo: 'prioridad', color: '#A3232E', desc: 'Los tres datos juntos en un puntaje de 0 a 100.' },
    { id: 'reporte', corto: 'Reporte', nombre: 'El reporte', modo: 'prioridad', color: COLORES.tinta, desc: 'Descárgalo en Word o Excel, con una ficha por municipio.' }
  ];

  function pintarRecorrido() {
    $('#recorrido').innerHTML = PASOS.map(function (p, i) {
      var n = i + 1, clase = n < estado.paso ? 'hecho' : n === estado.paso ? 'actual' : '';
      return '<li class="' + clase + '" style="--c:' + p.color + '"><button type="button" data-paso="' + n + '"' + (n === estado.paso ? ' aria-current="step"' : '') +
        ' aria-label="Paso ' + n + ' de 5: ' + p.nombre + '"><span class="circulo">' + n + '</span><span class="nombre">' + p.corto + '</span></button></li>';
    }).join('');
  }
  $('#recorrido').addEventListener('click', function (e) {
    var b = e.target.closest('[data-paso]'); if (b) irAPaso(+b.dataset.paso, { foco: true });
  });

  function irAPaso(n, op) {
    op = op || {};
    n = Math.max(1, Math.min(PASOS.length, n || 1));
    var cambia = n !== estado.paso;
    estado.paso = n; guardar('visor-paso', String(n));
    $('#ficha').hidden = true;
    for (var i = 1; i <= PASOS.length; i++) $('#paso-' + i).hidden = i !== n;
    if (cambia || op.forzarMapa) ponerVista('municipios');
    pintarRecorrido(); pintarPaso(); pintarNav();
    $('#cuerpo').scrollTop = 0;
    if (document.body.classList.contains('panel-oculto') && op.foco) mostrarPanel(true);
    if (op.foco) $('#paso-' + n + '-t').focus({ preventScroll: true });
  }

  /* ---- Cómo se ve el dato en el mapa (dentro de cada paso) ---- */
  function vistaActual() { return estado.capas.calor ? 'calor' : estado.capas.focos ? 'focos' : estado.capas.frecuencia ? 'frecuencia' : 'municipios'; }
  function ponerVista(v) {
    estado.modo = PASOS[estado.paso - 1].modo;
    estado.capas.municipios = true;
    estado.capas.calor = v === 'calor'; estado.capas.focos = v === 'focos'; estado.capas.frecuencia = v === 'frecuencia';
    pintarCapas(); actualizarCapas();
  }
  function pintarVerComo() {
    var v = vistaActual();
    document.querySelectorAll('.ver-como').forEach(function (c) {
      var p = PASOS[+c.dataset.paso - 1];
      c.innerHTML = '<span class="ver-como-t">Ver en el mapa</span><div class="segmentado" role="group" aria-label="Ver en el mapa">' +
        p.vistas.map(function (x) { return '<button type="button" data-vista="' + x[0] + '" aria-pressed="' + (v === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
    });
  }

  /* ---- Piezas comunes de los pasos ---- */
  function cifra(valor, texto) { return '<div><dt>' + texto + '</dt><dd>' + valor + '</dd></div>'; }
  function millones(v) { return v >= 1e6 ? n1(v / 1e6) + ' millones' : n0(v); }
  function millonesCifra(v) { return v >= 1e6 ? n1(v / 1e6) + '<small> millones</small>' : n0(v); }
  function listaTop(sel, lista, valor, texto, color) {
    var max = valor(lista[0]) || 1;
    $(sel).innerHTML = lista.map(function (r) {
      return '<li><button type="button" class="top-fila' + (estado.seleccion === r.id ? ' seleccionada' : '') + '" data-id="' + r.id + '">' +
        '<span class="top-nombre">' + esc(r.nombre) + '</span><span class="top-valor">' + texto(r) + '</span>' +
        '<span class="top-barra" aria-hidden="true"><i style="width:' + Math.max(2, 100 * valor(r) / max) + '%;background:' + color + '"></i></span></button></li>';
    }).join('');
  }
  function focosDepartamento() {
    return estado.periodo === 'promedio'
      ? D.serie.reduce(function (s, a) { return s + a.focos; }, 0) / D.serie.length
      : D.serie.filter(function (a) { return a.anio === +estado.periodo; })[0].focos;
  }
  function porFocos() { return municipios.slice().sort(function (a, b) { return focosDe(b) - focosDe(a); }); }

  function pintarPaso() { [pintarPaso1, pintarPaso2, pintarPaso3, pintarPaso4, pintarPaso5][estado.paso - 1](); pintarVerComo(); }

  function pintarPaso1() {
    var orden = porFocos(), total = municipios.reduce(function (s, r) { return s + focosDe(r); }, 0);
    var diez = orden.slice(0, 10).reduce(function (s, r) { return s + focosDe(r); }, 0), dm = datosMeses();
    $('#cifras-1').innerHTML =
      cifra(n0(focosDepartamento()), 'focos de calor ' + (estado.periodo === 'promedio' ? 'al año (promedio ' + ANIOS[0] + '–' + ULTIMO + ')' : 'en ' + estado.periodo)) +
      cifra(dm.pctTemporada + '%', 'aparece entre julio y octubre') +
      cifra(Math.round(100 * diez / (total || 1)) + '%', 'está en solo 10 de los 56 municipios');
    pintarContexto();
    $('#top-1-t').textContent = 'Los 5 municipios con más focos ' + (estado.periodo === 'promedio' ? 'al año' : 'en ' + estado.periodo);
    listaTop('#top-1', orden.slice(0, 5), focosDe, function (r) { return n0(focosDe(r)) + ' focos'; }, COLORES.fuego);
    $('#puente-1').innerHTML = '<strong>Ya sabes dónde y cuándo se quema.</strong> Pero el fuego por sí solo no dice a quién pone en riesgo: el paso 2 muestra cuánta gente vive en cada municipio.';
  }

  function pintarPaso2() {
    var pob = municipios.reduce(function (s, r) { return s + r.pob2024; }, 0);
    var orden = municipios.slice().sort(function (a, b) { return b.pob2024 - a.pob2024; });
    var capital = orden[0], menor = orden[orden.length - 1];
    var enFuego = porFocos().slice(0, 10).reduce(function (s, r) { return s + r.pob2024; }, 0);
    $('#cifras-2').innerHTML =
      cifra(millonesCifra(pob), 'habitantes en el departamento (Censo 2024)') +
      cifra(Math.round(100 * capital.pob2024 / pob) + '%', 'vive en el municipio de ' + esc(capital.nombre)) +
      cifra(n0(enFuego), 'viven en los 10 municipios con más fuego');
    listaTop('#top-2', orden.slice(0, 5), function (r) { return r.pob2024; }, function (r) { return n0(r.pob2024) + ' hab.'; }, COLORES.personas);
    $('#nota-log').textContent = capital.nombre + ' tiene ' + millones(capital.pob2024) + ' de habitantes y ' + menor.nombre + ' unos ' + n0(menor.pob2024) +
      '. Para que la capital no opaque al resto, el puntaje compara la población en escala logarítmica: cada vez que la población se multiplica por 10, suma lo mismo.';
    $('#puente-2').innerHTML = '<strong>El fuego y la gente no siempre están en el mismo lugar:</strong> solo el ' + Math.round(100 * enFuego / pob) +
      '% de la población vive en los 10 municipios con más fuego. Además de cuántos son, importa qué tan protegidos están en sus casas: eso es el paso 3.';
  }

  function pintarPaso3() {
    var n = 0, ref = 0;
    municipios.forEach(function (r) { n += r.mat_inad_n; ref += r.pob_ref_nbi; });
    var orden = municipios.slice().sort(function (a, b) { return b.mat_inad_pct - a.mat_inad_pct; });
    var tercio = municipios.filter(function (r) { return r.mat_inad_pct >= 100 / 3; }).length;
    $('#cifras-3').innerHTML =
      cifra(n1(100 * n / ref) + '%', 'de la población del departamento vive en vivienda precaria') +
      cifra(n0(n), 'personas en esa situación') +
      cifra(String(tercio), 'municipios donde le pasa a 1 de cada 3 personas o más');
    listaTop('#top-3', orden.slice(0, 5), function (r) { return r.mat_inad_pct; }, function (r) { return n1(r.mat_inad_pct) + '%'; }, COLORES.vivienda);
    $('#puente-3').innerHTML = '<strong>Ya tienes las tres piezas:</strong> fuego, personas y vivienda. El paso 4 las suma en un solo puntaje para ordenar los 56 municipios de más a menos urgente.';
  }

  function htmlFormula() {
    var p = estado.pesos, t = totalPesos();
    function f(k, n, titulo, sub) { return '<div class="factor ' + k + '"><span class="f-num">' + n + '</span>' + icono(k) + '<b>' + titulo + '</b><span>' + sub + '</span><em>' + Math.round(100 * p[k] / t) + '%</em></div>'; }
    return f('fuego', 1, 'Fuego', 'focos y quema repetida') + '<span class="operador">+</span>' +
      f('personas', 2, 'Personas', 'habitantes 2024') + '<span class="operador">+</span>' +
      f('vivienda', 3, 'Vivienda', 'casas precarias') + '<span class="operador">=</span>' +
      '<div class="factor resultado"><b>Prioridad</b><span>de 0 a 100</span><span class="mini-niveles">' +
      NIVELES.slice().reverse().map(function (n) { return '<i style="background:' + n.color + '"></i>'; }).join('') + '</span></div>';
  }
  function pintarPaso4() {
    $('#formula').innerHTML = htmlFormula();
    var max = municipios.filter(function (r) { return r.nivel.id === 'maxima'; }).sort(function (a, b) { return a.puesto - b.puesto; });
    var altas = municipios.filter(function (r) { return r.nivel.id === 'alta'; });
    var personas = max.concat(altas).reduce(function (s, r) { return s + r.pob2024; }, 0);
    $('#alerta').innerHTML = '<p><strong>' + max.length + ' municipios necesitan atención máxima.</strong> Junto con los ' + altas.length + ' de prioridad alta suman ' + n0(personas) + ' habitantes. Toca uno para ver su ficha:</p>' +
      '<div class="alerta-chips">' + max.map(function (r) { return '<button type="button" data-id="' + r.id + '">' + esc(r.nombre) + '</button>'; }).join('') + '</div>';
    pintarChips(); pintarRanking();
  }

  function pintarPaso5() {
    var sel = $('#elegir-mun'), actual = sel.value || estado.seleccion || null;
    var lista = municipios.slice().sort(function (a, b) { return a.puesto - b.puesto; });
    if (!actual) actual = lista[0].id;
    sel.innerHTML = lista.map(function (r) { return '<option value="' + r.id + '"' + (r.id === actual ? ' selected' : '') + '>' + r.puesto + '. ' + esc(r.nombre) + ' (prioridad ' + r.nivel.nombre.toLowerCase() + ')</option>'; }).join('');
    elegirFicha();
    var abiertos = {};
    document.querySelectorAll('.nivel-acc').forEach(function (d) { abiertos[d.dataset.nivel] = d.open; });
    $('#niveles').innerHTML = NIVELES.map(function (n, i) {
      var cuenta = municipios.filter(function (r) { return r.nivel.id === n.id; }).length;
      var abierto = n.id in abiertos ? abiertos[n.id] : i === 0;
      return '<details class="nivel-acc" data-nivel="' + n.id + '"' + (abierto ? ' open' : '') + '><summary><i style="background:' + n.color + '"></i><strong>' + n.nombre + '</strong><span>' + n.rango + ' puntos, ' + cuenta + ' municipios</span></summary>' +
        '<p>' + esc(n.desc) + '</p><ul>' + n.acciones.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></details>';
    }).join('');
  }
  function elegirFicha() { $('#btn-bajar-ficha').dataset.id = $('#elegir-mun').value; }
  $('#elegir-mun').addEventListener('change', elegirFicha);
  $('#btn-bajar-ficha').dataset.exportar = 'ficha';
  $('#btn-ver-ficha').addEventListener('click', function () { seleccionar($('#elegir-mun').value, { abrirFicha: true }); });

  /* ---- Barra inferior: anterior / siguiente ---- */
  function pintarNav() {
    var h, n = estado.paso;
    if (!$('#ficha').hidden && estado.seleccion) {
      var r = porId[estado.seleccion], sig = municipios.filter(function (m) { return m.puesto === r.puesto + 1; })[0];
      h = '<button type="button" class="nav-ant" data-nav="volver">' + icono('ant', 'ico') + 'Volver al paso ' + n + '</button>' +
        (sig ? '<button type="button" class="boton nav-sig" data-nav="municipio" data-id="' + sig.id + '"><span>Siguiente municipio<small>Puesto ' + sig.puesto + ': ' + esc(sig.nombre) + '</small></span>' + icono('sig', 'ico') + '</button>' : '');
    } else {
      h = (n > 1 ? '<button type="button" class="nav-ant" data-nav="ant">' + icono('ant', 'ico') + 'Anterior</button>' : '<span></span>') +
        (n < PASOS.length
          ? '<button type="button" class="boton nav-sig" data-nav="sig"><span>Siguiente<small>Paso ' + (n + 1) + ': ' + PASOS[n].nombre + '</small></span>' + icono('sig', 'ico') + '</button>'
          : '<button type="button" class="boton-sec nav-sig" data-nav="inicio">Volver al paso 1</button>');
    }
    $('#navegar').innerHTML = h;
  }
  $('#navegar').addEventListener('click', function (e) {
    var b = e.target.closest('[data-nav]'); if (!b) return;
    var a = b.dataset.nav;
    if (a === 'sig') irAPaso(estado.paso + 1, { foco: true });
    else if (a === 'ant') irAPaso(estado.paso - 1, { foco: true });
    else if (a === 'inicio') irAPaso(1, { foco: true });
    else if (a === 'volver') cerrarFicha();
    else if (a === 'municipio') seleccionar(b.dataset.id, { abrirFicha: true });
  });

  /* ---- Clics dentro de los pasos ---- */
  var panelEl = $('#panel');
  panelEl.addEventListener('click', function (e) {
    var v = e.target.closest('[data-vista]');
    if (v) { ponerVista(v.dataset.vista); return; }
    var t = e.target.closest('.top-fila');
    if (t) seleccionar(t.dataset.id, { abrirFicha: true });
  });
  panelEl.addEventListener('mouseover', function (e) { var t = e.target.closest('.top-fila'); if (t) resaltar(t.dataset.id, true); });
  panelEl.addEventListener('mouseout', function (e) { var t = e.target.closest('.top-fila'); if (t && !t.contains(e.relatedTarget)) resaltar(t.dataset.id, false); });
  $('#alerta').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-id]'); if (b) seleccionar(b.dataset.id, { abrirFicha: true });
  });

  /* ================= Panel: ranking ================= */

  function barraComponentes(r) {
    var a = r.aporte;
    return '<span style="width:' + a.fuego + '%;background:' + COLORES.fuego + '"></span><span style="width:' + a.personas + '%;background:' + COLORES.personas + '"></span><span style="width:' + a.vivienda + '%;background:' + COLORES.vivienda + '"></span>';
  }
  function ordenados() {
    var lista = municipios.slice();
    lista.sort({
      prioridad: function (a, b) { return b.indice - a.indice; },
      fuego: function (a, b) { return focosDe(b) - focosDe(a); },
      personas: function (a, b) { return b.pob2024 - a.pob2024; },
      vivienda: function (a, b) { return b.mat_inad_pct - a.mat_inad_pct; },
      nombre: function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); }
    }[estado.orden]);
    var q = sinTildes(estado.busqueda.trim());
    return lista.filter(function (r) { return (!estado.filtroNivel || r.nivel.id === estado.filtroNivel) && (!q || r.busca.indexOf(q) !== -1); });
  }
  function pintarRanking() {
    var lista = ordenados();
    $('#ranking').innerHTML = lista.map(function (r) {
      var o = estado.orden;
      return '<li><button type="button" class="fila' + (estado.seleccion === r.id ? ' seleccionada' : '') + '" data-id="' + r.id + '" aria-label="' + esc(r.nombre) + ', prioridad ' + r.nivel.nombre + ', ' + Math.round(r.indice) + ' puntos">' +
        '<span class="fila-puesto">' + r.puesto + '</span>' +
        '<span class="fila-cuerpo"><span class="fila-nombre"><strong>' + esc(r.nombre) + '</strong><span class="fila-prov">' + esc(r.provincia) + '</span></span>' +
        '<span class="fila-datos">' +
        '<span class="d-fuego' + (o === 'fuego' ? ' destacado' : '') + '" title="Focos de calor ' + etiquetaPeriodo(true) + '">' + icono('fuego') + abreviar(focosDe(r)) + ' focos</span>' +
        '<span class="d-personas' + (o === 'personas' ? ' destacado' : '') + '" title="Habitantes, Censo 2024">' + icono('personas') + abreviar(r.pob2024) + ' hab.</span>' +
        '<span class="d-vivienda' + (o === 'vivienda' ? ' destacado' : '') + '" title="Personas en vivienda con materiales inadecuados">' + icono('vivienda') + Math.round(r.mat_inad_pct) + '% precaria</span>' +
        '</span></span>' +
        '<span class="puntaje" style="background:' + r.nivel.color + ';color:' + r.nivel.texto + '"><b>' + Math.round(r.indice) + '</b><span>' + r.nivel.nombre + '</span></span>' +
        '</button></li>';
    }).join('');
    $('#vacio').hidden = lista.length > 0;
  }
  var rk = $('#ranking');
  rk.addEventListener('click', function (e) { var f = e.target.closest('.fila'); if (f) seleccionar(f.dataset.id, { abrirFicha: true }); });
  rk.addEventListener('mouseover', function (e) { var f = e.target.closest('.fila'); if (f) resaltar(f.dataset.id, true); });
  rk.addEventListener('mouseout', function (e) { var f = e.target.closest('.fila'); if (f && !f.contains(e.relatedTarget)) resaltar(f.dataset.id, false); });
  rk.addEventListener('focusin', function (e) { var f = e.target.closest('.fila'); if (f) resaltar(f.dataset.id, true); });
  rk.addEventListener('focusout', function (e) { var f = e.target.closest('.fila'); if (f) resaltar(f.dataset.id, false); });

  function pintarChips() {
    $('#chips-clase').innerHTML = NIVELES.map(function (n) {
      var cuenta = municipios.filter(function (r) { return r.nivel.id === n.id; }).length;
      return '<button type="button" class="chip" data-nivel="' + n.id + '" aria-pressed="' + (estado.filtroNivel === n.id) + '"><i style="background:' + n.color + '"></i>' + n.nombre + ' <span class="n">' + cuenta + '</span></button>';
    }).join('');
  }
  $('#chips-clase').addEventListener('click', function (e) {
    var c = e.target.closest('.chip'); if (!c) return;
    estado.filtroNivel = estado.filtroNivel === c.dataset.nivel ? null : c.dataset.nivel;
    pintarChips(); pintarRanking();
  });
  $('#buscar').addEventListener('input', function (e) { estado.busqueda = e.target.value; pintarRanking(); });
  $('#ordenar').addEventListener('change', function (e) { estado.orden = e.target.value; pintarRanking(); });

  /* ================= Ficha ================= */

  function abrirFicha(id, desdePopup) {
    var r = porId[id];
    if (!r) return;
    if (estado.seleccion !== id) { estado.seleccion = id; repintar(); }
    for (var i = 1; i <= PASOS.length; i++) $('#paso-' + i).hidden = true;
    var f = $('#ficha');
    f.hidden = false;
    pintarFicha(r); pintarNav();
    if (esMovil() && (desdePopup || !esClicMapa)) hoja(true);
    $('#cuerpo').scrollTop = 0;
    if (document.body.classList.contains('panel-oculto')) mostrarPanel(true);
    esClicMapa = false;
    f.querySelector('.ficha-volver').focus({ preventScroll: true });
  }
  function pintarFicha(r) {
    var f = $('#ficha');
    f.innerHTML = htmlFicha(r);
    graficoBarras(f.querySelector('.graf-mun'), ANIOS.map(function (a) { return { x: a, y: r['focos_' + a] }; }), {
      color: COLORES.fuego, resaltar: estado.periodo === 'promedio' ? null : +estado.periodo, alto: 120,
      etiquetaX: function (x) { return "'" + String(x).slice(2); }, unidad: 'focos de calor'
    });
  }
  function cerrarFicha() {
    $('#ficha').hidden = true;
    var vista = $('#paso-' + estado.paso);
    vista.hidden = false;
    pintarPaso(); pintarNav();
    var fila = vista.querySelector('[data-id="' + estado.seleccion + '"]');
    if (fila) { fila.focus({ preventScroll: true }); fila.scrollIntoView({ block: 'center' }); }
    else $('#paso-' + estado.paso + '-t').focus({ preventScroll: true });
  }
  function picoDe(r) { return ANIOS.reduce(function (m, a) { return r['focos_' + a] > r['focos_' + m] ? a : m; }, ANIOS[0]); }
  function factoresOrdenados(r) {
    return [
      { k: 'fuego', n: 'el fuego', v: r.aporte.fuego },
      { k: 'personas', n: 'la cantidad de personas', v: r.aporte.personas },
      { k: 'vivienda', n: 'la vivienda precaria', v: r.aporte.vivienda }
    ].sort(function (a, b) { return b.v - a.v; });
  }
  function textoPorque(r) {
    var fs = factoresOrdenados(r);
    return r.nivel.desc + ' Lo que más pesa en su puntaje es ' + fs[0].n + ', seguido de ' + fs[1].n + '.';
  }
  function htmlFicha(r) {
    var crecimiento = 100 * (r.pob2024 - r.pob2012) / r.pob2012;
    var cambioViv = r.mat_inad_pct - r.mat_inad_pct_2012;
    var pico = picoDe(r);
    var anioRef = estado.periodo === 'promedio' ? pico : +estado.periodo;
    return '' +
      '<div class="ficha-arriba"><button type="button" class="ficha-volver"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Volver al paso ' + estado.paso + '</button>' +
      '<button type="button" class="boton-sec" data-exportar="ficha" data-id="' + r.id + '"><svg class="ico-app" aria-hidden="true"><use href="#i-word"/></svg>Descargar ficha</button></div>' +
      '<div class="ficha-cabeza"><div><h2>' + esc(r.nombre) + '</h2><p>Provincia ' + esc(r.provincia) + '. Puesto ' + r.puesto + ' de 56 en prioridad.</p></div>' + sello(r) + '</div>' +
      '<p class="resumen-ficha">' + esc(textoPorque(r)) + '</p>' +
      '<div class="tres">' +
      '<div class="tres-item fuego">' + icono('fuego') + '<div><strong>' + n0(focosDe(r)) + ' focos de calor ' + etiquetaPeriodo(true) + '</strong><small>Fuego repetido en el ' + n1(r.rec_area_pct) + '% de su territorio (3 o más años de 10)</small></div><div class="pts">' + Math.round(r.aporte.fuego) + '<small><br>puntos</small></div></div>' +
      '<div class="tres-item personas">' + icono('personas') + '<div><strong>' + n0(r.pob2024) + ' habitantes</strong><small>' + (crecimiento >= 0 ? 'Creció ' : 'Bajó ') + n1(Math.abs(crecimiento)) + '% desde el Censo 2012</small></div><div class="pts">' + Math.round(r.aporte.personas) + '<small><br>puntos</small></div></div>' +
      '<div class="tres-item vivienda">' + icono('vivienda') + '<div><strong>' + n1(r.mat_inad_pct) + '% en vivienda precaria</strong><small>' + n0(r.mat_inad_n) + ' personas con techo, paredes o piso inadecuados</small></div><div class="pts">' + Math.round(r.aporte.vivienda) + '<small><br>puntos</small></div></div>' +
      '<div class="tres-total" style="background:' + r.nivel.color + ';color:' + r.nivel.texto + '"><span>= Prioridad ' + r.nivel.nombre.toLowerCase() + '</span><b>' + Math.round(r.indice) + ' puntos</b></div>' +
      '</div>' +
      '<div class="acciones"><h3>Acciones sugeridas</h3><ul>' + r.nivel.acciones.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul><p>Sugerencias orientativas según el nivel de prioridad; cada municipio debe ajustarlas a su plan de emergencias.</p></div>' +
      '<div class="seccion-ficha"><h3><span class="f-num" style="background:' + COLORES.fuego + '">1</span>Fuego</h3>' +
      '<dl class="datos">' +
      '<div><dt>focos de calor ' + etiquetaPeriodo(true) + '</dt><dd>' + n0(focosDe(r)) + '</dd></div>' +
      '<div><dt>superficie con focos en ' + anioRef + ' (km², aprox.)</dt><dd>' + n0(r['km2q_' + anioRef]) + '</dd></div>' +
      '<div><dt>del territorio con fuego en 3 o más años (2015–2024)</dt><dd>' + n1(r.rec_area_pct) + '%</dd></div>' +
      '<div><dt>del territorio con algún foco en 10 años</dt><dd>' + n1(r.quema_area_pct) + '%</dd></div>' +
      '</dl><p class="frase">Su peor año fue ' + pico + ', con ' + n0(r['focos_' + pico]) + ' focos de calor.</p>' +
      '<div class="grafico graf-mun" aria-label="Focos de calor por año"></div></div>' +
      '<div class="seccion-ficha"><h3><span class="f-num" style="background:' + COLORES.personas + '">2</span>Personas</h3><dl class="datos">' +
      '<div><dt>habitantes (Censo 2024)</dt><dd>' + n0(r.pob2024) + '</dd></div>' +
      '<div><dt>habitantes en el Censo 2012</dt><dd>' + n0(r.pob2012) + '</dd></div>' +
      '<div><dt>habitantes por km²</dt><dd>' + (r.densidad < 10 ? n1(r.densidad) : n0(r.densidad)) + '</dd></div>' +
      '<div><dt>superficie del municipio (km²)</dt><dd>' + n0(r.area_km2) + '</dd></div>' +
      '</dl></div>' +
      '<div class="seccion-ficha"><h3><span class="f-num" style="background:' + COLORES.vivienda + '">3</span>Vivienda</h3><dl class="datos">' +
      '<div><dt>vive en vivienda con techo, paredes o piso inadecuados</dt><dd>' + n1(r.mat_inad_pct) + '%</dd></div>' +
      '<div><dt>personas en esa situación</dt><dd>' + n0(r.mat_inad_n) + '</dd></div>' +
      '<div><dt>sin agua y saneamiento adecuados</dt><dd>' + n1(r.agua_san_pct) + '%</dd></div>' +
      '<div><dt>en situación de pobreza (NBI)</dt><dd>' + n1(r.pobres_pct) + '%</dd></div>' +
      '</dl><p class="frase">En ' + esc(r.nombre) + ', ' + unoDeCada(r.mat_inad_pct) + ' vive en una vivienda frágil ante el fuego y el humo. En 2012 era el ' + n1(r.mat_inad_pct_2012) + '% (' + (cambioViv <= 0 ? 'mejoró ' : 'empeoró ') + n1(Math.abs(cambioViv)) + ' puntos).</p></div>';
  }
  $('#ficha').addEventListener('click', function (e) { if (e.target.closest('.ficha-volver')) cerrarFicha(); });

  /* ================= Gráficos SVG ================= */

  function graficoBarras(cont, datos, op) {
    var ancho = 360, alto = op.alto || 150, arriba = 18, abajo = 20, izq = 4, der = 4;
    var max = Math.max.apply(null, datos.map(function (d) { return d.y; })) || 1;
    var paso = (ancho - izq - der) / datos.length, barra = Math.max(4, paso - 6);
    var y = function (v) { return arriba + (alto - arriba - abajo) * (1 - v / max); };
    var iMax = datos.reduce(function (m, d, i) { return d.y > datos[m].y ? i : m; }, 0);
    var svg = '<svg viewBox="0 0 ' + ancho + ' ' + alto + '" role="img" aria-label="' + esc(op.unidad) + '"><line x1="0" x2="' + ancho + '" y1="' + (alto - abajo) + '" y2="' + (alto - abajo) + '" stroke="#C9D2D6" stroke-width="1"/>';
    datos.forEach(function (d, i) {
      var x = izq + i * paso + (paso - barra) / 2, yy = y(d.y), h = Math.max(0, alto - abajo - yy);
      var activo = op.resaltar == null || op.resaltar === d.x, r = Math.min(4, barra / 2, h);
      svg += '<path d="M' + x + ',' + (alto - abajo) + 'V' + (yy + r) + 'q0,-' + r + ' ' + r + ',-' + r + 'H' + (x + barra - r) + 'q' + r + ',0 ' + r + ',' + r + 'V' + (alto - abajo) + 'Z" fill="' + op.color + '" opacity="' + (activo ? 1 : 0.35) + '"/>';
      svg += '<text class="eje" x="' + (x + barra / 2) + '" y="' + (alto - 5) + '" text-anchor="middle">' + op.etiquetaX(d.x) + '</text>';
      if (i === iMax || (op.resaltar === d.x && i !== iMax)) svg += '<text class="valor" x="' + (x + barra / 2) + '" y="' + (yy - 5) + '" text-anchor="middle">' + abreviar(d.y) + '</text>';
      svg += '<rect class="golpe" data-i="' + i + '" x="' + (izq + i * paso) + '" y="0" width="' + paso + '" height="' + alto + '"/>';
    });
    cont.innerHTML = svg + '</svg><div class="tip" hidden></div>';
    var tip = cont.querySelector('.tip'), s = cont.querySelector('svg');
    s.addEventListener('mousemove', function (e) {
      var g = e.target.closest('.golpe'); if (!g) { tip.hidden = true; return; }
      var d = datos[+g.dataset.i], k = s.getBoundingClientRect().width / ancho;
      tip.hidden = false;
      tip.innerHTML = '<b>' + n0(d.y) + '</b> ' + esc(op.unidad) + ' en ' + (op.nombreX ? op.nombreX(d.x) : d.x);
      tip.style.left = ((izq + (+g.dataset.i + 0.5) * paso) * k) + 'px';
      tip.style.top = (y(d.y) * k) + 'px';
    });
    s.addEventListener('mouseleave', function () { tip.hidden = true; });
  }
  var MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  var MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function datosMeses() {
    var sel = estado.periodo === 'promedio' ? null : +estado.periodo, meses = new Array(12).fill(0);
    D.serie.forEach(function (a) { if (!sel || a.anio === sel) a.meses.forEach(function (v, i) { meses[i] += v; }); });
    var total = meses.reduce(function (s, v) { return s + v; }, 0);
    return { meses: meses, sel: sel, pctTemporada: Math.round(100 * (meses[6] + meses[7] + meses[8] + meses[9]) / total), mesPico: meses.indexOf(Math.max.apply(null, meses)) };
  }
  function pintarContexto() {
    var serie = D.serie;
    var pico = serie.reduce(function (m, a) { return a.focos > m.focos ? a : m; }, serie[0]);
    var prom = serie.reduce(function (s, a) { return s + a.focos; }, 0) / serie.length;
    var dm = datosMeses();
    $('#nota-anual').textContent = 'Detecciones MODIS dentro del departamento. ' + pico.anio + ' fue el peor año de la serie, con ' + n0(pico.focos) + ' focos: ' + n1(pico.focos / prom) + ' veces el promedio.';
    graficoBarras($('#graf-anual'), serie.map(function (a) { return { x: a.anio, y: a.focos }; }), { color: COLORES.fuego, resaltar: dm.sel, alto: 160, etiquetaX: function (x) { return "'" + String(x).slice(2); }, unidad: 'focos de calor' });
    $('#nota-meses').textContent = (dm.sel ? 'En ' + dm.sel + ', ' : 'Sumando ' + ANIOS[0] + '–' + ULTIMO + ', ') + 'de julio a octubre se concentra el ' + dm.pctTemporada + '% de los focos; ' + MESES_LARGO[dm.mesPico] + ' es el mes más crítico. Es la ventana para tener brigadas y alertas listas.';
    graficoBarras($('#graf-meses'), dm.meses.map(function (v, i) { return { x: i, y: v }; }), { color: '#C2412C', resaltar: null, alto: 150, etiquetaX: function (i) { return MESES[i]; }, nombreX: function (i) { return MESES_LARGO[i]; }, unidad: 'focos de calor' });
  }

  /* ================= Leyenda y controles ================= */

  function pct(v) { return v + '%'; }
  function listaRampa(rampa, formato) {
    var c = rampa.cortes, items = [];
    for (var i = 0; i <= c.length; i++) {
      var t;
      if (i === 0) t = 'Menos de ' + formato(c[0]);
      else if (i === c.length) t = formato(c[c.length - 1]) + ' o más';
      else t = formato === pct ? formato(c[i - 1]) + ' a ' + formato(c[i]) : formato(c[i - 1]) + ' a ' + formato(c[i] - 1);
      items.push('<li><i style="background:' + rampa.colores[i] + '"></i><span>' + t + '</span></li>');
    }
    return '<ul>' + items.reverse().join('') + '</ul>';
  }
  function numPaso(n) { return '<span class="num-paso" style="background:' + PASOS[n - 1].color + '">' + n + '</span>'; }
  function pintarLeyenda() {
    var h = '';
    if (estado.capas.municipios && !otraCapa()) {
      h += '<div class="grupo">';
      if (estado.modo === 'prioridad') {
        h += '<h4>' + numPaso(4) + 'Prioridad de atención</h4><p>Puntaje de 0 a 100 que junta fuego, personas y vivienda.</p><ul>' +
          NIVELES.map(function (n) { return '<li><i style="background:' + n.color + '"></i><span>' + n.nombre + ' <em>' + n.rango + '</em></span></li>'; }).join('') + '</ul>';
      } else if (estado.modo === 'fuego') {
        h += '<h4>' + numPaso(1) + 'Focos de calor</h4><p>' + (estado.periodo === 'promedio' ? 'Promedio por año, ' + ANIOS[0] + '–' + ULTIMO : 'Total en ' + estado.periodo) + '.</p>' + listaRampa(MODOS.fuego, n0);
      } else if (estado.modo === 'personas') {
        h += '<h4>' + numPaso(2) + 'Habitantes</h4><p>Población según el Censo 2024.</p>' + listaRampa(MODOS.personas, n0);
      } else {
        h += '<h4>' + numPaso(3) + 'Vivienda precaria</h4><p>% de personas en viviendas con materiales inadecuados (Censo 2024).</p>' + listaRampa(MODOS.vivienda, pct);
      }
      h += '</div>';
    }
    if (estado.capas.calor) h += '<div class="grupo"><h4>' + numPaso(2) + 'Fuego y personas juntos</h4><p>Focos 2015–2024 ponderados por la población del municipio.</p><div class="rampa" style="background:linear-gradient(90deg,#FCE7A2,#F6B25A,#E7773A,#C2412C,#6E0F22)"></div><div class="rampa-et"><span>Menor</span><span>Mayor exposición</span></div></div>';
    if (estado.capas.focos) {
      var et = ['1 a 9', '10 a 49', '50 a 149', '150 a 399', '400 o más'];
      h += '<div class="grupo"><h4>' + numPaso(1) + 'Cada foco de calor, 2015–2024</h4><p>Total en celdas de unos 5 km.</p><ul>' + [4, 3, 2, 1, 0].map(function (j) {
        var t = 7 + j * 2.2;
        return '<li><i class="punto" style="background:' + RAMPA_FOCOS.colores[j] + ';width:' + t + 'px;height:' + t + 'px"></i><span>' + et[j] + '</span></li>';
      }).join('') + '</ul></div>';
    }
    if (estado.capas.frecuencia) h += '<div class="grupo"><h4>' + numPaso(1) + 'Años con fuego</h4><p>Años con fuego entre 2015 y 2024, en celdas de unos 5 km.</p><ul>' +
      ['9 o 10 años', '7 u 8 años', '5 o 6 años', '3 o 4 años', '1 o 2 años'].map(function (t, i) { return '<li><i style="background:' + RAMPA_FRECUENCIA.colores[4 - i] + '"></i><span>' + t + '</span></li>'; }).join('') + '</ul></div>';
    if (!h) h = '<p class="nota">Activa una capa para ver su leyenda.</p>';
    else if (otraCapa() && estado.capas.municipios) h = '<p class="nota nota-contorno">Los municipios se muestran solo con su contorno mientras ves otra capa.</p>' + h;
    var abierta = $('#leyenda').dataset.abierta !== 'false';
    $('#leyenda').innerHTML = '<button type="button" class="leyenda-boton" aria-expanded="' + abierta + '">Leyenda</button><div class="leyenda-cuerpo"' + (abierta ? '' : ' hidden') + '>' + h + '</div>';
  }
  $('#leyenda').addEventListener('click', function (e) {
    var b = e.target.closest('.leyenda-boton'); if (!b) return;
    var abierta = b.getAttribute('aria-expanded') === 'true';
    this.dataset.abierta = String(!abierta); b.setAttribute('aria-expanded', String(!abierta));
    this.querySelector('.leyenda-cuerpo').hidden = abierta;
  });
  if (esMovil() || esBaja()) $('#leyenda').dataset.abierta = 'false';

  var CAPAS_INFO = [
    { k: 'municipios', t: 'Municipios', d: 'Pintados según el paso del recorrido.' },
    { k: 'calor', t: 'Fuego y personas juntos', d: 'Mapa de calor: dónde se cruzan el fuego y la población.' },
    { k: 'focos', t: 'Cada foco de calor', d: 'Detecciones satelitales acumuladas 2015–2024.' },
    { k: 'frecuencia', t: 'Años con fuego', d: 'Cuántos años se repitió el fuego en cada zona.' }
  ];
  function pintarCapas() {
    $('#capas-lista').innerHTML = CAPAS_INFO.map(function (c) {
      return '<label class="capa"><input type="checkbox" data-capa="' + c.k + '"' + (estado.capas[c.k] ? ' checked' : '') + '><span>' + c.t + '<small>' + c.d + '</small></span></label>';
    }).join('') + '<p class="capas-sub">Fondo del mapa</p><div class="capas-base" role="group" aria-label="Fondo del mapa">' +
      [['mapa', 'Mapa'], ['satelite', 'Satélite'], ['relieve', 'Relieve']].map(function (b) {
        return '<button type="button" data-base="' + b[0] + '" aria-pressed="' + (estado.base === b[0]) + '">' + b[1] + '</button>';
      }).join('') + '</div>';
  }
  $('#capas-lista').addEventListener('change', function (e) {
    var k = e.target.dataset.capa; if (!k) return;
    estado.capas[k] = e.target.checked; actualizarCapas();
  });
  $('#capas-lista').addEventListener('click', function (e) {
    var b = e.target.closest('[data-base]'); if (!b) return;
    estado.base = b.dataset.base; ponerBase(estado.base); pintarCapas(); repintar();
  });
  $('#capas-boton').addEventListener('click', function () {
    var abierto = this.getAttribute('aria-expanded') === 'true';
    this.setAttribute('aria-expanded', String(!abierto)); $('#capas-lista').hidden = abierto;
  });
  // Cerrado al inicio: el recorrido ya decide qué muestra el mapa; aquí quedan las opciones avanzadas.
  $('#capas-boton').setAttribute('aria-expanded', 'false'); $('#capas-lista').hidden = true;

  /* ================= Periodo y pesos ================= */

  $('#periodo').innerHTML = '<option value="promedio">promedio ' + ANIOS[0] + '–' + ULTIMO + '</option>' +
    ANIOS.slice().reverse().map(function (a) { return '<option value="' + a + '">año ' + a + '</option>'; }).join('');
  $('#periodo').addEventListener('change', function (e) { estado.periodo = e.target.value; todo(); });

  function pintarPesos() {
    var et = { fuego: 'Fuego', personas: 'Personas', vivienda: 'Vivienda' }, t = totalPesos() || 1;
    $('#pesos').innerHTML = Object.keys(et).map(function (k) {
      return '<label class="peso"><span><svg aria-hidden="true" style="color:' + COLORES[k] + '"><use href="#i-' + k + '"/></svg>' + et[k] + '</span>' +
        '<input type="range" min="0" max="100" step="5" value="' + estado.pesos[k] + '" data-peso="' + k + '" aria-label="Peso de ' + et[k] + '">' +
        '<output>' + Math.round(100 * estado.pesos[k] / t) + '%</output></label>';
    }).join('');
  }
  $('#pesos').addEventListener('input', function (e) {
    var k = e.target.dataset.peso; if (!k) return;
    var anterior = estado.pesos[k];
    estado.pesos[k] = +e.target.value;
    if (totalPesos() <= 0) { estado.pesos[k] = anterior || 5; e.target.value = estado.pesos[k]; avisar('Al menos un factor debe tener peso; si todos valen cero no hay forma de priorizar.'); }
    var t = totalPesos();
    document.querySelectorAll('.peso').forEach(function (l) { var i = l.querySelector('input'); l.querySelector('output').textContent = Math.round(100 * estado.pesos[i.dataset.peso] / t) + '%'; });
    todo();
  });
  $('#btn-pesos').addEventListener('click', function () { estado.pesos = Object.assign({}, PESOS_INICIALES); pintarPesos(); todo(); });
  /* ================= Panel flotante: ocultar / mostrar y hoja móvil ================= */

  function mostrarPanel(v) {
    document.body.classList.toggle('panel-oculto', !v);
    $('#btn-mostrar-panel').hidden = v;
    (v ? $('#btn-plegar') : $('#btn-mostrar-panel')).focus({ preventScroll: true });
  }
  $('#btn-plegar').addEventListener('click', function () { mostrarPanel(false); });
  $('#btn-mostrar-panel').addEventListener('click', function () { mostrarPanel(true); });
  function hoja(abierta) {
    document.body.classList.toggle('hoja-abierta', abierta);
    $('#asa').setAttribute('aria-expanded', String(abierta));
    $('#asa .asa-texto').textContent = abierta ? 'Ver el mapa' : 'Abrir el recorrido';
    if (!abierta) $('#cuerpo').scrollTop = 0;
  }
  $('#asa').addEventListener('click', function () { hoja(!document.body.classList.contains('hoja-abierta')); });

  /* ================= Portada, menú de descarga y teclado ================= */

  $('#portada-pasos').innerHTML = PASOS.map(function (p, i) {
    return '<li style="--c:' + p.color + '"><span class="circulo">' + (i + 1) + '</span><div><strong>' + p.nombre + '.</strong> ' + p.desc + '</div></li>';
  }).join('');
  function abrirGuia() { $('#guia').hidden = false; $('#guia-cerrar').focus(); }
  function cerrarGuia() { $('#guia').hidden = true; guardar('visor-guia-vista', '3'); }
  $('#btn-guia').addEventListener('click', abrirGuia);
  $('#guia-cerrar').addEventListener('click', function () { cerrarGuia(); irAPaso(1, { foco: true }); });
  $('#guia-directo').addEventListener('click', function () { cerrarGuia(); irAPaso(4, { foco: true }); });
  $('#guia').addEventListener('click', function (e) { if (e.target === this) cerrarGuia(); });

  var btnDesc = $('#btn-descargar'), menu = $('#menu-descarga');
  function menuAbierto(v) { menu.hidden = !v; btnDesc.setAttribute('aria-expanded', String(v)); if (v) menu.querySelector('button').focus(); }
  btnDesc.addEventListener('click', function (e) { e.stopPropagation(); menuAbierto(menu.hidden); });
  document.addEventListener('click', function (e) {
    if (!menu.hidden && !e.target.closest('.menu-descarga')) menuAbierto(false);
    var b = e.target.closest('[data-exportar]');
    if (!b) return;
    menuAbierto(false);
    if (!$('#guia').hidden) cerrarGuia();
    if (!window.REPORTES) { avisar('No se encontró el módulo de reportes (js/reportes.js).'); return; }
    var tipo = b.dataset.exportar;
    if (tipo === 'ficha') window.REPORTES.ficha(porId[b.dataset.id], b); else window.REPORTES[tipo](b);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!menu.hidden) { menuAbierto(false); btnDesc.focus(); }
    else if (!$('#guia').hidden) cerrarGuia();
    else if (!$('#ficha').hidden) cerrarFicha();
    else mapa.closePopup();
  });

  /* ================= Render general ================= */

  function todo() {
    calcular();
    repintar(); pintarLeyenda();
    if (!$('#ficha').hidden && estado.seleccion) { var s = $('#cuerpo').scrollTop; pintarFicha(porId[estado.seleccion]); pintarNav(); $('#cuerpo').scrollTop = s; }
    else pintarPaso();
    if (capas.calor && estado.capas.calor) capas.calor.setLatLngs(puntosCalor());
    if (mapa.hasLayer(popup) && estado.seleccion) popup.setContent(contenidoPopup(porId[estado.seleccion]));
  }

  pintarCapas(); pintarPesos();
  irAPaso(+leer('visor-paso') || 1, { forzarMapa: true });
  todo();
  if (leer('visor-guia-vista') !== '3') abrirGuia();

  /* API para js/reportes.js y para pruebas */
  window.VISOR = {
    estado: estado, mapa: mapa, municipios: municipios, porId: porId, datos: D, NIVELES: NIVELES, COLORES: COLORES, MODOS: MODOS,
    focosDe: focosDe, etiquetaPeriodo: etiquetaPeriodo, textoPorque: textoPorque, picoDe: picoDe, datosMeses: datosMeses, unoDeCada: unoDeCada,
    totalPesos: totalPesos, colorMunicipio: colorMunicipio, avisar: avisar, seleccionar: seleccionar, actualizarCapas: actualizarCapas, todo: todo, irAPaso: irAPaso, PASOS: PASOS,
    MESES_LARGO: MESES_LARGO
  };
})();
