# Visor Web SIG de Riesgo por Incendios y Vulnerabilidad Habitacional

**Priorización de emergencias municipales en Santa Cruz, Bolivia**

Equipo: Camilo Lopez Barrientos, Yohan Camaly Grajeda y Elmer Joel Flores Villaroel.

## Qué es y para qué sirve

Cada temporada seca, Santa Cruz concentra la mayor parte de los focos de calor de Bolivia. Las brigadas, los aviones cisterna y la ayuda humanitaria no alcanzan para todos los municipios a la vez, así que alguien tiene que decidir por dónde empezar.

Este visor ayuda a tomar esa decisión. Cruza cuatro datos para los 56 municipios del departamento:

1. **Cuánto fuego hay:** focos de calor detectados por satélite (NASA FIRMS, 2015–2025).
2. **Si el fuego se repite:** qué parte del territorio tuvo fuego en 3 o más de los últimos 10 años.
3. **Cuántas personas viven allí:** población del Censo 2024.
4. **Qué tan frágiles son sus viviendas:** porcentaje de personas en viviendas con techo, paredes o piso inadecuados (componente del NBI, Censo 2024).

El resultado es un **índice de prioridad de 0 a 100** y una lista ordenada de municipios que pueden usar las Unidades de Gestión de Riesgos (UGR) municipales, el COED departamental, Defensa Civil y los bomberos forestales para planificar dónde preparar brigadas, alertas tempranas y planes de evacuación antes de que empiece la temporada de incendios.

## Cómo abrirlo

- **Con la carpeta `ejecutar` (Windows, recomendado):**
  - `ejecutar/iniciar_visor.bat` inicia el visor en `http://localhost:8765` y lo abre en el navegador. Usa Python 3 si está instalado; si no lo encuentra, abre `index.html` directamente.
  - `ejecutar/detener_visor.bat` detiene el visor.
- **Sin servidor:** también puedes abrir `index.html` con doble clic (Chrome, Edge o Firefox); no hace falta instalar nada. Con internet se ve el mapa de fondo (Esri: gris claro, satélite o relieve); sin internet igual se ven los municipios, las capas, la lista y se pueden descargar los reportes.
- **En la web:** el visor se publica con GitHub Pages desde la rama `main` (carpeta raíz) en **https://clopez4954-maker.github.io/Proyecto_SIG/**. Cada vez que se sube un cambio a `main`, la página se actualiza sola en uno o dos minutos. El archivo `.nojekyll` le indica a GitHub que publique los archivos tal cual.
- **Funciona en cualquier pantalla:** computadora, tableta y celular, en vertical u horizontal. En el celular en vertical el recorrido es una hoja que se desliza desde abajo; acostado, un panel lateral compacto.

## Cómo se recorre: cinco pasos

El panel de la izquierda guía de los datos a la decisión, un paso a la vez. Arriba se ve en qué paso estás; abajo, el botón **Siguiente** dice cuál viene. En cada paso el mapa cambia para mostrar un solo dato, y la leyenda lleva el mismo número del paso.

1. **El fuego:** dónde y en qué meses se quema. Cifras del departamento, focos por año y por mes, y los 5 municipios con más focos. El mapa se puede ver como total por municipio, como cada foco o como años con fuego.
2. **Las personas:** cuánta gente vive en cada municipio (Censo 2024). Incluye la vista *Fuego y personas juntos* (mapa de calor).
3. **La vivienda:** qué tan frágiles son las casas (materiales inadecuados, NBI 2024).
4. **La prioridad:** los tres datos sumados en un puntaje de 0 a 100. Aquí están la fórmula, el ajuste de pesos, los municipios de prioridad máxima y la lista completa con búsqueda, filtros y orden.
5. **El reporte:** descargas en Word y Excel, la ficha de cualquier municipio, qué hacer según el nivel y cómo se hizo el análisis (cálculo, fuentes y límites).

El visor recuerda en qué paso te quedaste. El botón **¿Cómo funciona?** vuelve a mostrar la presentación.

## Qué más se puede hacer en el visor

- **Navegar el mapa:** acercar, alejar y desplazarse; el botón de las cuatro esquinas vuelve a mostrar todo el departamento.
- **Ocultar el panel** con el botón ‹ para ver el mapa completo, y volver a abrirlo con *Mostrar el recorrido*. En el celular, el panel es una hoja que se desliza desde abajo.
- **Ver la ficha de cada municipio** al tocarlo en el mapa o en cualquier lista: puntaje y de dónde sale, acciones sugeridas, focos por año, población, crecimiento desde 2012, vivienda precaria, agua y saneamiento, y pobreza. Desde la ficha, *Siguiente municipio* recorre los municipios en orden de prioridad.
- **Capas y fondo** (arriba a la derecha): encender capas a mano y cambiar el fondo a mapa, satélite o relieve.
- **Cambiar el periodo** de los focos de calor: promedio 2015–2025 o un año específico. Todo el recorrido se actualiza.

## Reportes descargables

El botón **Descargar reporte** (arriba a la derecha) y el paso 5 del recorrido generan los archivos en el propio navegador, sin internet:

- **Reporte en Word (.docx):** datos del reporte, resumen, tabla por nivel de prioridad, mapa de prioridad, municipios que requieren atención primero, ranking de los 56 municipios, gráfico de focos por año, acciones sugeridas, metodología, fuentes y límites.
- **Datos en Excel (.xlsx):** hojas *Resumen*, *Prioridades* (los 56 municipios con todos los indicadores, filtros y colores por nivel), *Focos por año*, *Departamento* (serie anual y mensual) y *Metodología y fuentes*.
- **Ficha en Word (.docx):** desde la ficha de cada municipio (botón *Descargar ficha*) o desde el paso 5, se genera un documento con su prioridad, por qué la tiene, acciones sugeridas, gráfico de focos por año, población y vivienda.

Los reportes usan el periodo de focos de calor y los pesos que estén elegidos en el visor en ese momento.

## Cómo se calcula el índice de prioridad

Para cada municipio se calculan tres componentes entre 0 y 1:

| Componente | Cálculo |
|---|---|
| Fuego | 70% × focos del periodo (escala logarítmica, relativo al municipio con más focos) + 30% × porcentaje del territorio con fuego recurrente (relativo al máximo) |
| Personas | población 2024 en escala logarítmica, entre el municipio menos y el más poblado |
| Vivienda | % de personas en vivienda con materiales inadecuados, entre el mínimo y el máximo del departamento |

**Índice = 100 × (45% Fuego + 25% Personas + 30% Vivienda)**

Niveles: **Máxima** de 55 a 100 · **Alta** de 45 a 54 · **Media** de 30 a 44 · **Baja** de 0 a 29.

El **mapa de calor del riesgo** usa la cuadrícula de focos 2015–2024 (celdas de 0,05°, unos 5 km) y pondera cada celda por la población de su municipio: `log(1 + focos) × (0,3 + 0,7 × Personas)`.

La **frecuencia de quema** es el número de años, entre 2015 y 2024, en que cada celda tuvo al menos un foco de calor.

## Datos y fuentes

| Archivo | Contenido | Fuente |
|---|---|---|
| `data/municipios_scz.geojson` | 56 límites municipales (simplificados) | geoBoundaries, Bolivia ADM3 |
| `data/limite_departamental.geojson` | Contorno del departamento | Derivado de lo anterior |
| `data/indicadores_municipales.csv` | Indicadores por municipio | Ver columnas abajo |
| `data/focos_calor_grilla.csv` | Focos 2015–2024 por celda de 0,05° | NASA FIRMS, MODIS C6.1 |
| `data/serie_departamental.csv` | Focos por año y por mes en Santa Cruz | NASA FIRMS, MODIS C6.1 |
| `data/datos.js` | Todo lo anterior empaquetado para el visor | Generado por `scripts/generar_datos.py` |

- **Focos de calor:** NASA FIRMS, archivo anual por país (Bolivia), sensor MODIS Colección 6.1, años 2015 a 2025. Se usaron solo detecciones de vegetación (`type = 0`) con confianza de 30% o más, dentro del departamento. https://firms.modaps.eosdis.nasa.gov/country/
- **Población:** INE, Censo de Población y Vivienda 2024, tabulados por municipio (Cuadro 1: población 2001, 2012 y 2024). La suma de los 56 municipios da 3.122.605 habitantes, igual que el total oficial del departamento. https://cpv2024.ine.gob.bo/
- **Vivienda y pobreza:** INE, Censo 2024, tabulados de Pobreza (componentes del índice NBI por municipio, 2012 y 2024).
- **Límites municipales:** geoBoundaries (gbOpen, BOL ADM3). https://www.geoboundaries.org/

### Columnas de `indicadores_municipales.csv`

| Columna | Significado |
|---|---|
| `id`, `nombre`, `provincia`, `ine_nombre` | Identificador del polígono, nombre para mostrar, provincia y nombre en las tablas del INE |
| `area_km2`, `densidad` | Superficie calculada del polígono y habitantes por km² |
| `pob2012`, `pob2024` | Población de los censos 2012 y 2024 |
| `mat_inad_pct`, `mat_inad_pct_2012`, `mat_inad_n` | % y número de personas en vivienda con materiales inadecuados (NBI) |
| `espacios_pct`, `agua_san_pct`, `energia_pct` | Otros componentes del NBI de vivienda y servicios (%) |
| `pobres_pct`, `pob_ref_nbi` | % de población pobre por NBI y población de referencia |
| `rec_area_pct` | % del territorio con fuego en 3 o más años entre 2015 y 2024 (celdas de ~1 km) |
| `quema_area_pct` | % del territorio con al menos un foco entre 2015 y 2024 |
| `focos_AAAA` | Focos de calor en el año AAAA (2015 a 2025) |
| `km2q_AAAA` | Superficie aproximada (km²) de celdas de ~1 km con focos en el año AAAA |

## Cómo actualizar los datos

1. Edita o reemplaza los archivos de `data/` (por ejemplo, después de validar las capas en ArcMap). Mantén los mismos nombres de columnas y el campo `id` que une el GeoJSON con el CSV.
2. En una terminal, dentro de la carpeta del proyecto, ejecuta:

   ```
   python scripts/generar_datos.py
   ```

3. Abre de nuevo `index.html`. El script solo usa Python 3 estándar.

## Estructura del proyecto

```
index.html                 Página del visor
ejecutar/                  iniciar_visor.bat y detener_visor.bat
css/visor.css              Estilos
js/visor.js                Lógica del mapa, el índice, la lista y las fichas
js/reportes.js             Reportes en Word y Excel
data/                      Capas GeoJSON/CSV y datos.js generado
scripts/generar_datos.py   Regenera data/datos.js a partir de las capas
vendor/                    Leaflet 1.9.4, Leaflet.heat, docx y ExcelJS, y fuentes (copias locales)
img/icono.svg              Ícono de la página
```

## Límites del análisis

- Un foco de calor no siempre es un incendio: puede ser una quema agrícola o un chaqueo. El visor mide presión de fuego, no incendios confirmados.
- La frecuencia de quema se estima con la repetición de focos de calor. Para un análisis oficial conviene contrastarla con áreas quemadas (MODIS MCD64A1) en ArcMap.
- Los límites de geoBoundaries son aproximados y pueden diferir de los límites oficiales del Viceministerio de Autonomías.
- El índice orienta la planificación; no reemplaza las alertas oficiales del SENAMHI, Defensa Civil ni el monitoreo diario de incendios activos.

## Licencias de terceros

Leaflet (BSD-2), Leaflet.heat (MIT), docx (MIT), ExcelJS (MIT), Barlow (OFL) y Public Sans (OFL); ver `vendor/`. Mapas base © Esri y colaboradores, con datos de © OpenStreetMap.
