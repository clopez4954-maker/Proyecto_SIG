"""
Genera data/datos.js a partir de las capas del proyecto.

El visor lee un solo archivo JavaScript (data/datos.js) para que funcione
abriendo index.html con doble clic, sin servidor. Las capas "fuente" son
los GeoJSON y CSV de la carpeta data/. Si el equipo corrige o valida
alguna capa en ArcMap, exporta de nuevo el GeoJSON/CSV con las mismas
columnas y ejecuta:

    python scripts/generar_datos.py

Solo usa la biblioteca estándar de Python 3 (no hace falta instalar nada).
"""
import csv
import json
import os
from datetime import date

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(RAIZ, "data")

ANIOS = list(range(2015, 2026))
ENTEROS = {"pob2012", "pob2024", "mat_inad_n", "pob_ref_nbi"} | {f"focos_{a}" for a in ANIOS}


def leer_csv(nombre):
    with open(os.path.join(DATA, nombre), encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def numero(campo, valor):
    if campo in ("id", "nombre", "provincia", "ine_nombre"):
        return valor
    if valor in ("", None):
        return None
    return int(float(valor)) if campo in ENTEROS else float(valor)


def principal():
    with open(os.path.join(DATA, "municipios_scz.geojson"), encoding="utf-8") as fh:
        municipios = json.load(fh)
    with open(os.path.join(DATA, "limite_departamental.geojson"), encoding="utf-8") as fh:
        limite = json.load(fh)

    indicadores = [{k: numero(k, v) for k, v in fila.items()} for fila in leer_csv("indicadores_municipales.csv")]
    ids = {f["properties"]["id"] for f in municipios["features"]}
    faltan = [i["nombre"] for i in indicadores if i["id"] not in ids]
    if faltan:
        raise SystemExit(f"Estos municipios del CSV no están en el GeoJSON: {faltan}")

    grilla = [
        [float(f["lon"]), float(f["lat"]), int(f["focos_2015_2024"]), int(f["anios_con_fuego"]), f["municipio_id"]]
        for f in leer_csv("focos_calor_grilla.csv")
    ]
    serie = []
    for f in leer_csv("serie_departamental.csv"):
        serie.append({
            "anio": int(f["anio"]),
            "focos": int(f["focos_scz"]),
            "focos_bolivia": int(f["focos_bolivia"]),
            "meses": [int(f[f"mes_{m:02d}"]) for m in range(1, 13)],
        })

    datos = {
        "generado": date.today().isoformat(),
        "anios": ANIOS,
        "municipios": municipios,
        "limite": limite,
        "indicadores": indicadores,
        "grilla": grilla,
        "serie": serie,
    }
    salida = os.path.join(DATA, "datos.js")
    with open(salida, "w", encoding="utf-8") as fh:
        fh.write("/* Archivo generado por scripts/generar_datos.py. No editar a mano: edita los CSV/GeoJSON y vuelve a generarlo. */\n")
        fh.write("window.VISOR_DATOS = ")
        json.dump(datos, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")
    print(f"Listo: {salida} ({os.path.getsize(salida) / 1024:.0f} KB, {len(indicadores)} municipios, {len(grilla)} celdas)")


if __name__ == "__main__":
    principal()
