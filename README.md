# Francotirador: Galdakao

Shooter 3D low-poly por niveles: eres un francotirador a sueldo que vuelve al negocio por una deuda con Beto,
en un mundo abierto que reproduce Galdakao (Bizkaia), con un imperio de casas, coches y negocios tapadera.
Hecho para **Safari de iPad, en horizontal y táctil**.

**▶ Jugar:** https://xabier2910.github.io/Franco/

Consejo en iPad: en Safari, *Compartir → Añadir a pantalla de inicio* para jugarlo a pantalla completa.

## Cómo se juega (v0.1)

| Acción | iPad | Ordenador |
|---|---|---|
| Moverse | Pon el dedo en la mitad izquierda: aparece el joystick | WASD / flechas |
| Mirar | Arrastra en la mitad derecha | Arrastrar con el ratón |
| Correr | Mantén **CORRER** | Mayúsculas |
| Saltar | **SALTAR** | Espacio |
| Pausa / guardar | **❚❚** | Esc |

- **Autoguardado** cada minuto de juego, al pausar y al salir de Safari. 3 ranuras con copia de seguridad.
- **Exportar** una partida: *Partidas guardadas → Exportar → Guardar en Archivos*. **Importar**: el mismo menú.
- **Prueba de rendimiento**: muestra fps, calidad automática, *draw calls* y triángulos.

## Desarrollo

```bash
npm install
npm run dev      # servidor local
npm test         # Vitest
npm run build    # comprobación de tipos + build de producción en dist/
```

Cada push a `main` pasa los tests, construye y despliega en GitHub Pages (`.github/workflows/deploy.yml`).
La versión visible en el menú sale de `package.json`.

Arquitectura, fuentes de datos y fases: **[PLAN.md](PLAN.md)**.

## Regenerar el mapa

```bash
# 1) Datos de OpenStreetMap (API oficial, por recuadros) → tools/cache/
NODE_USE_ENV_PROXY=1 npx tsx tools/fetch-osm.ts -2.8440 43.2290 -2.8360 43.2332 elexalde
# 2) Zona del mundo → public/world/elexalde.json
npx tsx tools/build-chunk.ts elexalde public/world/elexalde.json -300 -210 300 210
# 3) Terreno real (8×8 km, paso 20 m) → public/world/terrain.bin/.json
npx tsx tools/fetch-terrain.ts 4000 20 public/world/terrain
```

Si la descarga automática falla, deja un `.osm` exportado a mano en `tools/input/` con el mismo prefijo.
Prueba de estilo: `/estilo.html`.

## Licencias

- Código: MIT.
- Arte 3D: original, generado por código. Ningún asset de otros juegos.
- Personajes, bandas, comercios, empresas y marcas: **inventados**. Ningún personaje representa a una persona real.
- Mapa: © colaboradores de **OpenStreetMap**, bajo **ODbL 1.0** (https://www.openstreetmap.org/copyright).
- Terreno (provisional): **AWS Terrain Tiles** (Terrarium, Open Data; en Europa derivado de EU-DEM/SRTM).
- Terreno (objetivo): **MDT de 1 m del Gobierno Vasco / geoEuskadi**, CC BY 4.0.
- Edificios (si se usa): **Catastro de Bizkaia**, Diputación Foral de Bizkaia (servicios INSPIRE).
- three.js: MIT.
