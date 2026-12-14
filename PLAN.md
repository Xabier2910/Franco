# PLAN — Francotirador: Galdakao

Shooter 3D por niveles + imperio de negocios en un mundo abierto que reproduce Galdakao (Bizkaia).
Objetivo: Safari de iPad, táctil, en horizontal, 30–60 fps.

---

## 1. Motor: Three.js (y no Babylon.js)

| Criterio | Three.js | Babylon.js |
|---|---|---|
| Peso del bundle (gzip, con tree-shaking) | ~150 KB | ~600 KB–1 MB |
| Control del bucle de render (limitar fps en menús, render bajo demanda) | Total, bucle propio | Posible, pero el motor trae su propio bucle |
| Cel-shading low-poly | `MeshToonMaterial` + `gradientMap` de 3–4 tonos, nativo | Requiere material propio o NodeMaterial |
| Instancing (miles de árboles, farolas, ventanas) | `InstancedMesh` / `BatchedMesh` | Thin instances (equivalente) |
| WebGL2 en Safari iPadOS | Estable | Estable |
| Física/IA incluidas | No (las hacemos ligeras a medida) | Sí (no las necesitamos) |

**Decisión: Three.js.** El estilo es de colores planos y geometría muy simple: no necesitamos PBR, física de motor
ni inspector. Lo que más pesa en un iPad es la memoria y el número de *draw calls*; con Three.js controlamos ambos a mano
(geometrías fusionadas por tesela, instancing, un único material toon por paleta, texturas mínimas) y el bundle
inicial es 4–6 veces menor, que en Safari con datos móviles se nota en el primer arranque.

Repositorio: `Xabier2910/Franco` · Juego: https://xabier2910.github.io/Franco/

Pila: **Vite + TypeScript + Three.js + Vitest**, despliegue con **GitHub Actions → GitHub Pages**.

---

## 2. Arquitectura

Regla de oro: **la lógica no conoce Three.js**. Todo lo que se puede testear (balística, economía, puntuación,
sustancias, progresión, guardado, pipeline del mapa) son funciones puras sobre datos JSON. El render solo lee el
estado y lo pinta.

```
src/
  main.ts              arranque, máquina de estados de la app (título → juego → mira → teléfono…)
  version.ts           versión inyectada desde package.json (visible en el menú)
  platform/            iPad: bloqueo de zoom/rebote, aviso de orientación, desbloqueo de audio, vibración
  input/               joystick virtual, arrastrar para mirar, pellizco, botones contextuales (lógica pura + DOM)
  render/              renderer, materiales toon, calidad automática, cámaras, post-efectos (borroso, saturación…)
  world/               carga de teselas, LOD, terreno, edificios, carreteras, props, NPCs y tráfico (render)
  systems/             guardado, ajustes, reloj in-game, clima, Búsqueda, Sospecha, XP/logros (lógica pura)
  sniper/              balística, viento, respiración, mira, cámara bala, puntuación (lógica pura + vista)
  missions/            encargos/niveles, objetivos, rutinas de objetivos, testigos, guion de capítulos
  empire/              dinero sucio/limpio, blanqueo, casas, coches, negocios, eventos, resumen diario
  characters/          creador de personaje, ropa por capas, peluquería, modelos caricaturescos procedurales
  phone/               UI del teléfono: mensajes, encargos, mapa, banco, negocios, ajustes
  substances/          bebida y sustancias inventadas: efectos, resaca, mono (lógica pura)
  audio/               WebAudio: ambiente, tren, lluvia, música por contexto (sintetizado, sin samples con copyright)
  ui/                  menús HTML/CSS por encima del canvas
data/                  JSON: encargos, armas, ropa, casas, coches, negocios, sustancias, diálogos,
                       schedules.json, capítulos, comercios inventados
tools/                 pipeline del mapa (Node/TS): descarga → normaliza → genera teselas low-poly
public/world/          salida del pipeline: teselas binarias + índice (se versionan en el repo)
tests/                 Vitest
```

### Estado y bucle
- Un único `GameState` serializable (lo que se guarda). Los sistemas son funciones `update(state, dt, ctx)`.
- Bucle con `requestAnimationFrame` y **limitador de fps**: 60/30 en juego según calidad, **10–15 fps en menús**,
  pausa total con la pestaña oculta.
- **Calidad automática**: mide el tiempo de frame y ajusta resolución interna (pixel ratio 0.6–2), distancia de
  dibujo, sombras y densidad de NPCs/árboles. El jugador puede fijarla en Ajustes.

### Guardado
- IndexedDB como almacén principal, localStorage como respaldo (si IDB falla — p. ej. Safari en privado).
- **3 ranuras** + **copia de seguridad** automática de la anterior en cada ranura.
- Sobre `{ version, savedAt, checksum, data }`; el checksum (cyrb53 sobre JSON canónico) detecta corrupción y
  se recupera desde la copia de seguridad.
- **Migraciones** encadenadas `v1 → v2 → …` al cargar.
- Exportar/importar como archivo `.json` (en iPad: "Compartir → Guardar en Archivos" e importar desde Archivos).
- Autoguardado cada 60 s de juego, al dormir, al cambiar de zona y con `visibilitychange`/`pagehide`.

---

## 3. Fuentes de datos del mapa (abiertas, nada de Google)

| Dato | Fuente | Licencia / atribución |
|---|---|---|
| Calles, carreteras, tren, río Ibaizabal, parques, usos del suelo, edificios (forma, `building:levels`, `height`), nombres | OpenStreetMap vía **Overpass API** (`overpass-api.de`) o extracto **Geofabrik** País Vasco (`download.geofabrik.de`) | © colaboradores de OpenStreetMap, **ODbL 1.0** |
| Terreno | **MDT 1 m (LiDAR) del Gobierno Vasco**, geoEuskadi (`www.geo.euskadi.eus`) | CC BY 4.0 — © Gobierno Vasco / geoEuskadi |
| Terreno (respaldo, menor resolución) | Terrain Tiles de AWS Open Data (Terrarium, `s3.amazonaws.com/elevation-tiles-prod`) | Atribución según sus fuentes (EU-DEM / SRTM / etc.) |
| Edificios (altura/huella mejores que OSM) | **Catastro de Bizkaia** INSPIRE (WFS/ATOM, `geo.bizkaia.eus`) | Según condiciones de la Diputación Foral de Bizkaia (atribución) |
| Comercios, empresas, marcas | **Inventados** (`data/shops.json`) | — |

- Los **nombres reales** de calles, barrios y montes salen de OSM (`name`, `name:eu`).
- Cualquier POI real con nombre comercial se **sustituye** por un nombre inventado del generador.
- **Lugares sensibles** (`amenity=hospital|clinic|doctors|school|kindergarten|place_of_worship`, `building=church|school|hospital`)
  se marcan con la bandera `sensitive`; el sistema de misiones **rechaza** cualquier encargo, spawn de objetivo,
  tiroteo o persecución cuyo radio toque una zona sensible (test automático).
- Si la red de la sesión no llega a algún dominio, el pipeline acepta **archivos locales** en `tools/input/`
  (ver README: cómo descargarlos desde el iPad y subirlos al repo con la app de GitHub o Working Copy).

### Pipeline (`tools/`)
1. **fetch**: Overpass por bbox del municipio (límite administrativo de Galdakao, `admin_level=8`) + margen de
   2 km para los municipios vecinos; MDT por hojas; catastro por WFS.
2. **project**: WGS84 → ETRS89 / UTM 30N (EPSG:25830) → coordenadas locales en metros con origen en el centro.
3. **terrain**: remuestreo del MDT a rejilla por tesela (8 m en cerca, 32 m en lejos), mallas low-poly con
   normales planas y color por uso del suelo (prado, bosque, urbano, industrial, río).
4. **buildings**: huella simplificada (Douglas-Peucker), altura = `height` > `levels×3 m` > catastro > por uso;
   extrusión con fachada de color por uso, ventanas como franjas en vértices (sin texturas), tejado plano/a dos aguas.
5. **roads/rail/river**: cintas con ancho por tipo, aceras en calles urbanas, vías del tren, río con agua plana.
6. **props**: farolas a lo largo de calles, árboles low-poly instanciados en parques y bosque, bancos, contenedores.
7. **tiles**: teselas de 256 m, 3 niveles de LOD (cerca / medio / lejos), binario compacto + `index.json`.
8. **names**: índice de calles, barrios y montes para el mapa del teléfono y el minimapa.

Runtime: carga progresiva por anillos alrededor del jugador, LOD por distancia, descarga de teselas lejanas,
caché HTTP/Service Worker.

---

## 4. Contenido y límites

- Todos los personajes y objetivos son **ficticios**; ninguno representa a una persona real ni a un cargo real del pueblo.
- Humor y vacile duro entre personajes, **sin insultos racistas, homófobos ni sobre la orientación sexual**.
- Violencia caricaturesca **sin sangre**; opción "violencia reducida" (K.O.).
- Sustancias **inventadas**, sin nombres ni datos reales: solo se compran y consumen con efectos de juego;
  ajuste para desactivar la mecánica o reducir sus efectos visuales.
- Lugares sensibles nunca son escenario de misiones ni tiroteos.
- Arte 100 % original y procedural (sin assets de Schedule I ni de nadie).

---

## 5. Fases (cada una: tests en verde → commit → push → despliegue → versión en el menú → aviso con el link)

| Fase | Versión | Contenido |
|---|---|---|
| 1 | 0.1.0 | Repo, despliegue en Pages, pantalla de título, autoguardado (3 ranuras, IDB+LS, backup, checksum, migración, exportar/importar), base táctil iPad (joystick, mirar, botones, sin zoom/rebote, horizontal, audio), prueba de rendimiento 3D con calidad automática |
| 2 | 0.2.0 | Pipeline del mapa low-poly con una zona del centro (Kalea Nagusia, Bekea, Ibaizabal…) y moverse por ella |
| 3 | 0.3.0 | Creador de personaje, ropa básica por capas y teléfono |
| 4 | 0.4.0 | Modo francotirador completo y primer encargo |
| 5 | 0.5.0 | Municipio completo con LOD y vecinos simplificados; mapa del teléfono y minimapa |
| 6 | 0.6.0 | Dinero sucio/limpio, armería de Yamu, tiendas de ropa, concesionario/desguace/taller |
| 7 | 0.7.0 | Casas, negocios tapadera, empleados, eventos, rutina diaria y resumen |
| 8 | 0.8.0 | Beber y sustancias inventadas, efectos, resaca, mono, ajustes |
| 9 | 0.9.0 | Historia por capítulos, personajes, decisiones y finales |
| 10 | 1.0.0 | Horario y schedules.json, clima, chat con IA (Worker), dopamina, pulido y rendimiento |

### Tests (Vitest)
balística · puntuación · economía (sucio/limpio/blanqueo) · sustancias · progresión/XP · guardado
(checksum, migración, backup, export/import) · pipeline del mapa (proyección, extrusión, filtros sensibles, teselado) ·
calidad automática · joystick.

### Riesgos
- **Tamaño del mapa** del municipio completo (~31 km²): se mitiga con teselas binarias, LOD y simplificación agresiva.
- **Memoria en Safari** (límite de WebGL ~1–1,5 GB en iPad): presupuesto por tesela y descarga de lejanas.
- **Red de la sesión de desarrollo**: dominios de datos que hay que permitir (ver README).
- **Chat con IA**: depende de que el Worker de Lama Mada acepte peticiones de este origen (CORS) — se decidirá en la fase 10.
