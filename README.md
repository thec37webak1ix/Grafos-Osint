<div align="center">

# Grafos OSINT

**Estación de trabajo visual para análisis de vínculos, inteligencia de amenazas (CTI) e investigaciones OSINT — 100 % nativa en el navegador, *zero-build* y *offline-first*.**

`HTML5 + CSS3 + Vanilla JS` · `Sin Node/npm en ejecución` · `Offline Estricto por Defecto` · `Proxy Anti-SSRF Opcional` · `STIX 2.1 · TLP · OTAN A1–F6 · ACH` · `Licencia MIT`

</div>

---

> [!IMPORTANT]
> **Privacidad operativa ante todo:** Grafos inicia por defecto en **Modo OFFLINE estricto**. No envía telemetría, no realiza peticiones automáticas en segundo plano y almacena tus casos localmente en `IndexedDB` y `localStorage`. Las consultas externas se ejecutan únicamente bajo acción explícita del analista y pueden enrutarse por Tor/VPN mediante [`launch.py`](launch.py).

## Tabla de contenidos

- [Inicio Rápido](#inicio-rápido)
- [Arquitectura de Apartados](#arquitectura-de-apartados)
- [Capacidades Principales](#capacidades-principales)
- [Estándares de Inteligencia Integrados](#estándares-de-inteligencia-integrados)
- [Modelo de Seguridad y OPSEC](#modelo-de-seguridad-y-opsec)
- [Atajos de Teclado](#atajos-de-teclado)
- [Estructura del Repositorio](#estructura-del-repositorio)
- [Verificación y CI](#verificación-y-ci)
- [Licencia](#licencia)

---

## ¿Por qué Grafos OSINT?

- **Cero fricción de despliegue:** abre [`index.html`](index.html) directamente con `file://` o levanta el servidor local con `python3 launch.py` (sin compiladores, *bundlers* ni dependencias externas de terceros).
- **Flujo multi-proyecto real:** arranca en un **Centro de Proyectos** con carpetas por color, fijado, duplicación, papelera, búsqueda global *cross-case* y respaldo portable de todo el workspace.
- **Análisis estructural y cognitivo integrado:** además del lienzo interactivo, incluye **Matriz ACH** ponderada con **Escala OTAN**, centralidad *Betweenness*, detección de comunidades y ciclos, comparador visual (*Diff*) y perfilador horario **UTC** (*on-chain* + *off-chain*).
- **Entregables seguros para compartir:** defang automático de IoCs, **Modo Censura (`TLP:RED`)**, **Pseudonimización Zero-Leak** con mapa de claves separado, cifrado **AES-256-GCM** e informes HTML autónomos navegables sin conexión.

---

## Inicio Rápido

### Opción 1: Ejecución directa en navegador (`file://`, 100 % offline)

Ideal para entornos aislados o análisis sin conectividad:

```bash
git clone https://github.com/s00546013/Grafos-Osint.git
cd Grafos-Osint
# Abre index.html directamente en tu navegador:
chromium index.html   # o firefox index.html
```

### Opción 2: Con lanzador y proxy local anti-SSRF (`launch.py`)

Recomendado si vas a habilitar el **Modo Online opcional** (para evitar restricciones CORS en fuentes como RDAP, `crt.sh`, Reddit, Wayback o exploradores blockchain) o si deseas enrutar el tráfico saliente por Tor / Privoxy / VPN:

```bash
# Servidor local en 127.0.0.1 con puerto asignado automáticamente
python3 launch.py

# Puerto fijo
python3 launch.py --port 8080

# Enrutar consultas salientes a través de un proxy HTTP local (p. ej. Privoxy / Tor)
python3 launch.py --proxy http://127.0.0.1:8118
```

**Parámetros de `launch.py`:**

| Opción | Valor por defecto | Descripción |
|---|---|---|
| `--host` | `127.0.0.1` | Dirección IP de escucha. Emite una advertencia de seguridad si se enlaza fuera de loopback (p. ej. `0.0.0.0`). |
| `--port` | `0` | Puerto TCP local (`0` deja que el sistema operativo elija un puerto libre). |
| `--proxy` | `HTTPS_PROXY` / ninguno | Proxy HTTP/HTTPS saliente utilizado por `urllib` para las peticiones de `/api/proxy`. |

> [!TIP]
> Dentro de la aplicación pulsa **`?`** (o el botón **Guía** en la barra lateral) para abrir la referencia rápida de atajos, TLP, Escala OTAN y metodología CTI.

---

## Arquitectura de Apartados

Grafos adopta una interfaz oscura de alto contraste organizada en **5 bloques laterales** y **17 vistas especializadas**, accesibles mediante navegación lateral, la paleta rápida (`Ctrl + K`) o atajos `Alt + 0..8`:

| Bloque | Apartados | Enfoque principal |
|---|---|---|
| **Workspace** | `Proyectos`, `Dashboard Caso`, `Lienzo de Grafo` | Hub multi-caso, métricas KPI, narrativa Markdown, checklist y grafo SVG infinito |
| **Investigación** | `Entidades y Red`, `Hipótesis (ACH)`, `Cronología`, `Comparador (Diff)`, `Casos y Plantillas` | Tabla avanzada, matriz ACH, evolución temporal y *Time-Lapse*, diffs entre snapshots |
| **Evidencias** | `Capturas y EXIF`, `Archivos Anexados` | Galería con SHA-256, metadatos EXIF/GPS y visor integrado de adjuntos |
| **Kit OSINT** | `Inteligencia y Reglas`, `Trazador Cripto`, `IoCs, CSV y STIX`, `Calculadora OSINT` | *Betweenness*, perfilado UTC, Playbooks, Dorks offline, flujos EVM/BTC e importadores |
| **Salida y OPSEC** | `Storyboards`, `Exportar e Informes`, `Red, APIs y Censura` | Escenas guiadas, exportación multiprotocolo, Zero-Leak, AES-256-GCM y control de red |

---

## Capacidades Principales

### 1. Centro de Proyectos y Búsqueda Cross-Case ([`cases.js`](js/cases.js), [`dashboard.js`](js/dashboard.js))
- Organización mediante **Carpetas** con color, **Fijado (`★`)**, **Duplicar**, renombrar, mover entre carpetas, ordenación y vista en cuadrícula/lista.
- **Papelera (`Trash`)** con borrado lógico, restauración individual y vaciado definitivo.
- **Búsqueda Global Cross-Case**: busca IPs, billeteras, dominios, correos, alias o notas en todos los proyectos activos con salto directo al nodo dentro de su lienzo.
- **Respaldo de Workspace (`.grafos-workspace.json`)**: exportación e importación completa (en modo *Fusionar* o *Reemplazar*) incluyendo carpetas, casos activos, papelera y plantillas personalizadas.
- **Plantillas y Snapshots**: plantillas integradas (*Persona OSINT*, *Phishing / Infra*, *Rastreo Financiero*, más caso demo), plantillas propias y puntos de restauración con marca temporal.

### 2. Lienzo SVG, 95 Entidades y Evidencias ([`canvas.js`](js/canvas.js), [`icons.js`](js/icons.js), [`layouts.js`](js/layouts.js))
- Lienzo vectorial infinito con zoom hacia el cursor, paneo (`Espacio + Arrastrar`), cuadrícula ajustable (*Snap*), minimapa interactivo y selección múltiple o lazo.
- **95 tipos de entidad en 11 categorías** (*Personas*, *Organizaciones/Lugares*, *Infraestructura/Red*, *Redes Sociales*, *Web*, *Hardware*, *Archivos*, *Finanzas/Cripto*, *Amenazas*, *Transporte*, *Evidencia*), búsqueda en paleta, favoritos (`★`) e iconos personalizados.
- **Notas adhesivas (`N`)** y **Marcos de grupo (`G`)** que arrastran en bloque las entidades contenidas.
- **Conexiones direccionales (`L`)**: estilos sólido, discontinuo o punteado, dirección (`→`, `←`, `↔`, `—`), curvatura automática, notas, fecha y calificación OTAN.
- **5 distribuciones automáticas**: Orgánico (fuerzas), Jerárquico (arriba→abajo e izquierda→derecha), Circular/Radial y Cuadrícula.
- **Análisis visual directo**: aislamiento de vecindario a 1 o 2 saltos, camino más corto entre dos nodos, fusión de duplicados, capas configurables y **Modo Briefing**.
- **Evidencia local con integridad**: pegado de capturas con `Ctrl + V` o arrastrar archivos, cálculo automático de hash **`SHA-256`**, visor integrado y extracción local de metadatos **EXIF** (cámara, fecha y GPS con creación de nodo geográfico).

### 3. Fichas Sociales y Trazador Cripto ([`social.js`](js/social.js), [`crypto.js`](js/crypto.js))
- **21 esquemas sociales adaptativos**: Telegram, WhatsApp, Instagram, TikTok, X/Twitter, Facebook, Discord, LinkedIn, YouTube, Reddit, GitHub, Signal, VK, Snapchat, Twitch, Kick, Pinterest, Threads, Bluesky, Mastodon y Perfil genérico, con detección local de coincidencias entre nodos.
- **Trazador Cripto (EVM y Bitcoin)**: soporta Ethereum, BNB Smart Chain, Polygon PoS, Arbitrum One, Base, Optimism y Bitcoin (`mempool.space` / `blockstream.info`).
- **Multiproveedor + Modo Offline CSV**: compatible con Etherscan V2, Moralis, NodeReal/BSCTrace, Alchemy, Blockscout V2, Routescan, **JSON-RPC público sin API key** e importación **100 % offline** de CSV exportados desde Etherscan/BscScan, además de valoración USD vía DefiLlama y decodificación de selectores (`openchain.xyz`).

### 4. Matriz ACH, Comparador Visual, Cronología y Storyboards ([`intelligence.js`](js/intelligence.js), [`dashboard.js`](js/dashboard.js))
- **Matriz ACH**: vincula nodos del grafo como evidencias ponderadas con la **Escala OTAN (`A1`–`F6`)**, evalúa cada celda (`+ Confirma`, `− Refuta`, `○ Neutro`) y ordena las hipótesis por menor peso ponderado de refutaciones.
- **Comparador Visual (Graph Diff)**: contrasta el estado actual frente a snapshots guardados mostrando altas, modificaciones y bajas sobre el lienzo.
- **Cronología y `▶ Time-Lapse`**: filtro temporal, histograma por fechas y reproducción secuencial de la línea temporal directamente sobre el grafo.
- **Storyboards Guiados**: secuencia de escenas con cámara/zoom y nodos destacados reproducibles tanto en la app como en el **Informe HTML** exportado.

### 5. Inteligencia de Grafo, Perfilado UTC, Playbooks y Dorks Offline ([`intelligence.js`](js/intelligence.js), [`osint_tools.js`](js/osint_tools.js))
- **Inteligencia estructural**: centralidad de intermediación (*Brandes Betweenness*) para identificar nodos puente, detección de comunidades (*Label Propagation*), detección de ciclos cerrados (3–6 nodos), huérfanos y pivotes duplicados.
- **Perfilado Temporal UTC**: combina marcas horarias *on-chain* y *off-chain* (EXIF y eventos) en un histograma `00:00–23:59 UTC` para estimar ventana de inactividad, franja horaria probable y similitud conductual (coseno) entre entidades.
- **Reglas y Playbooks**: reglas locales automáticas (*Si campo contiene → asignar riesgo*) y cadena online en 1 clic sobre dominios, IPs, URLs o emails cuando el Modo Online está habilitado.
- **Generador Offline de Dorks y Pivotes**: construye consultas exactas para **Google, Shodan, Censys, GitHub, `crt.sh` y Wayback** localmente y sin tráfico de red; solo abre enlaces cuando el analista hace clic en ellos.

### 6. Importadores Offline, Calculadora Matemática y Enriquecimiento Online ([`osint_tools.js`](js/osint_tools.js), [`osint_online.js`](js/osint_online.js), [`modals.js`](js/modals.js))
- **Extractor de IoCs con Refang automático**: restaura indicadores ofuscados (`hxxp://`, `[.]`, `[@]`, `(.)`) y extrae URLs, emails, IPv4, hashes (MD5, SHA-1, SHA-256), transacciones EVM, wallets (BTC, EVM, TRON), teléfonos, dominios y `@usuarios` desde texto o adjuntos del caso.
- **Importador CSV / TSV**: parseo RFC-4180 con mapeo visual de columnas, tipos y relaciones.
- **Importador STIX 2.1**: carga bundles OASIS STIX 2.1 JSON (SDOs, SCOs y objetos `relationship`) **100 % offline** con vista previa seleccionable.
- **Calculadora OSINT local**: *Discord Snowflake ID*, IPv4/CIDR, UNIX Timestamp, GPS (Decimal ↔ DMS), distancia Haversine entre nodos, Base64/Hex/URL y `SHA-256`.
- **Enriquecimiento Online opcional (`osint_online.js`)**: DoH (Cloudflare/Google), RDAP, `crt.sh`, RIPEstat, `ipwho.is`, Shodan InternetDB, IPinfo, Tor Onionoo, Wayback, URLScan.io, VirusTotal, AbuseIPDB, CIRCL CVE, Abuse.ch (ThreatFox, MalwareBazaar, URLhaus, FeodoTracker), OpenPGP, Have I Been Pwned, GitHub, Bluesky, Mastodon, Reddit, Gravatar, Nominatim y OpenSky.

### 7. Exportación, Pseudonimización Zero-Leak y Cifrado ([`export.js`](js/export.js))

| Formato / Salida | Extensión / Artefacto | Características destacadas |
|---|---|---|
| **Informe Interactivo** | `.html` | Archivo único 100 % offline con grafo SVG navegable, inspector, Storyboards, adjuntos y **Defang** opcional |
| **Informe Markdown / PDF** | `.md` / Impresión | Narrativa, entidades, ranking ACH, relaciones, cronología y soporte de **Defang** en Markdown |
| **Proyecto Editable** | `.grafos.json` | Respaldo íntegro del grafo, estilos, capturas y archivos adjuntos (con fusión entre proyectos) |
| **CTI & Análisis de Grafos** | `.stix.json`, `.graphml`, `.csv` | Intercambio estándar **STIX 2.1** (MISP/OpenCTI), **GraphML** (Gephi/yEd/Maltego) y aristas **CSV** |
| **Gráficos y GIS** | `.svg`, `.png`, `.geojson`, `.kml` | Exportación vectorial con enlaces clicables, PNG de alta resolución y capas geoespaciales |
| **Pseudonimización Zero-Leak** | `-pseudonimizado.html` + `-mapa-claves.json` | Sustituye nodos `RED/AMBER`/sensibles por alias consistentes (`SUJETO_01`, `WALLET_01`, `IP_01`…) y separa las claves |
| **Respaldo Cifrado** | `.grafos.enc.json` | Cifrado local con Web Crypto API (**PBKDF2-SHA256**, 150 000 iteraciones + **AES-256-GCM**) |

---

## Estándares de Inteligencia Integrados

Grafos implementa referencias estándar de la comunidad de inteligencia directamente en su modelo de datos y en la ayuda interna (`?`):

| Estándar | Uso dentro de Grafos OSINT |
|---|---|
| **TLP (Traffic Light Protocol)** | `TLP:RED` (oculto en **Modo Censura**, protegido en **Zero-Leak** y exige confirmación OPSEC antes de consultar APIs externas), `TLP:AMBER` (pseudonimizado en Zero-Leak), `TLP:GREEN` y `TLP:CLEAR`. |
| **Escala OTAN / Almirantazgo (`A1`–`F6`)** | Evalúa **fiabilidad de fuente (`A–F`)** y **credibilidad del dato (`1–6`)** en nodos y enlaces; en la **Matriz ACH** pondera cada evidencia mediante el promedio `(fuente + credibilidad) / 2` (con pesos `1.00`→`0.25`; `0.65` si no se ha evaluado). |
| **Defang / Refang** | Neutraliza IoCs en exportaciones HTML/Markdown (`hxxps://`, `[.]`, `[@]`) y los restaura automáticamente al importarlos en el **Extractor de IoCs**. |
| **STIX 2.1 (OASIS)** | Importación y exportación *offline* de bundles CTI preservando marcas TLP, patrones de indicadores y relaciones. |

---

## Modelo de Seguridad y OPSEC

### Postura de red y Content-Security-Policy
- [`index.html`](index.html) aplica una directiva `Content-Security-Policy` restrictiva (`script-src 'self'`, `connect-src 'self' ...` acotado exclusivamente a la lista blanca explícita de APIs OSINT y blockchain).
- `onlineMode` arranca en `false` (**OFFLINE**) y `passiveOnly` en `true` (**solo consultas pasivas a fuentes de terceros**).
- Antes de enviar indicadores etiquetados como `TLP:RED` o marcados como sensibles hacia servicios externos, el cliente solicita confirmación explícita al analista.

### Proxy local anti-SSRF ([`launch.py`](launch.py))
- Enlaza por defecto únicamente en `127.0.0.1` e inyecta cabeceras de seguridad en todas las respuestas (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: SAMEORIGIN`).
- El endpoint `POST /api/proxy`:
  - Admite únicamente URLs `https://` y métodos `GET` / `POST` (límite de petición: `128 KiB`, respuesta: `5 MiB`, timeout: `22 s`).
  - Verifica el destino frente a `ALLOWED_PROXY_HOSTS` (lista blanca de **52 dominios** verificados) y filtra cabeceras con `ALLOWED_FORWARD_HEADERS`.
  - Cuando se autoriza inspección directa con modo pasivo desactivado (`allowDynamicHost`), `validate_public_hostname()` y `SafeRedirectHandler` bloquean `localhost`, IPs privadas, loopback, link-local, multicast, reservadas y resoluciones DNS que apunten a rangos no públicos.

### Almacenamiento local del navegador

| Almacén | Clave / Store | Contenido almacenado |
|---|---|---|
| `IndexedDB` (`GrafosOfflineDB` v2) | `projects` | Datos completos de casos (`case_<id>`) y respaldo legado (`autosave_main`) |
| `IndexedDB` (`GrafosOfflineDB` v2) | `osint_cache` | Caché local de consultas OSINT |
| `localStorage` | `grafos_cases_meta_v1` | Índice de proyectos, carpetas, fijados (`pinned`), papelera y estadísticas |
| `localStorage` | `grafos_case_<id>` / `grafos_osint_current_v1` | Respaldo automático cuando `IndexedDB` no está disponible |
| `localStorage` | `grafos_custom_templates_v1` | Plantillas personalizadas creadas por el usuario |
| `localStorage` | `grafos_osint_settings_v1` | Preferencias `onlineMode`, `passiveOnly` y claves API (excluidas al exportar `.grafos.json`) |
| `localStorage` | `grafos_fav_types_v1` y claves UI | Favoritos de paleta, vista activa, estado de barra lateral e inicialización |

---

## Atajos de Teclado

| Atajo | Contexto | Acción |
|---|---|---|
| `Ctrl + K` / `Ctrl + J` | Global | Abrir paleta rápida (`Ir a...`: apartados y entidades) |
| `Alt + 0` .. `Alt + 8` | Global | Cambiar entre apartados (`0` Proyectos … `8` Exportar) |
| `Ctrl + Z` / `Ctrl + Y` | Global | Deshacer / Rehacer |
| `?` | Global | Abrir Guía Rápida, Atajos y Estándares (TLP / OTAN / CTI) |
| `Esc` | Global | Cerrar menús/modales y volver a herramienta **Mover** |
| `V` / `L` / `N` / `G` | Lienzo | Herramientas **Mover**, **Conectar**, **Nota Adhesiva** y **Marco / Grupo** |
| `F` / `+` / `-` | Lienzo | Ajustar grafo a pantalla / Acercar / Alejar zoom |
| `Espacio + Arrastrar` / `Rueda` | Lienzo | Desplazar el lienzo (*Pan*) / Zoom hacia el cursor |
| `Doble clic` / `Tab` | Lienzo | Crear entidad rápida / Añadir entidad hija conectada al nodo seleccionado |
| `Ctrl + V` | Lienzo | Pegar captura de pantalla desde el portapapeles (`SHA-256` + EXIF) |
| `Ctrl + D` / `Ctrl + A` / `Supr` | Lienzo | Duplicar selección / Seleccionar todos / Eliminar selección |

---

## Estructura del Repositorio

```text
Grafos/
├── .github/workflows/ci.yml   # Validación automática (node --check, py_compile, assets y launch.py)
├── .gitignore                 # Exclusión de __pycache__, volcados .grafos.json, mapas de claves y temporales
├── index.html                 # Shell principal, CSP estricta, favicon SVG inline y modales
├── launch.py                  # Servidor local HTTP + proxy anti-SSRF con cabeceras de seguridad
├── LICENSE                    # Licencia MIT
├── README.md                  # Documentación principal
├── css/
│   └── styles.css             # Sistema visual Neobrutalista oscuro
└── js/                        # 16 módulos Vanilla JS cargados en orden clásico (sin bundler)
    ├── icons.js               # Catálogo de 95 tipos de entidad en 11 categorías
    ├── net.js                 # Cliente de red offline-first y puente con /api/proxy
    ├── social.js              # 21 esquemas adaptativos para perfiles sociales
    ├── crypto.js              # Trazador EVM/Bitcoin, CSV offline y valoración DefiLlama
    ├── osint_tools.js         # EXIF, SHA-256, Defang/Refang IoCs, CSV, STIX 2.1, Dorks y calculadora
    ├── osint_online.js        # Conectores de enriquecimiento OSINT opcional
    ├── cases.js               # Gestión de proyectos, carpetas, papelera, backup workspace y cross-case
    ├── intelligence.js        # Betweenness, comunidades, ciclos, ACH, Diff, perfilado UTC, Zero-Leak y AES-GCM
    ├── state.js               # Store reactivo, historial undo/redo, casos demo y persistencia local
    ├── layouts.js             # 5 algoritmos de distribución automática y camino más corto
    ├── export.js              # Exportadores HTML interactivo, MD, PDF, JSON, STIX, GraphML, CSV, SVG, PNG, GIS
    ├── canvas.js              # Motor de lienzo SVG infinito, minimapa, zoom, lazo y renderizado
    ├── modals.js              # Modales de herramientas OSINT, Trazador Cripto, IoC, CSV y STIX 2.1
    ├── ui.js                  # Controlador global, inspector de propiedades y atajos de teclado
    ├── dashboard.js           # Centro de Proyectos y vistas de Dashboard/Investigación
    └── app.js                 # Arranque e inicialización de almacenamiento local
```

---

## Verificación y CI

El repositorio incluye un flujo de integración continua en [`.github/workflows/ci.yml`](.github/workflows/ci.yml). Puedes ejecutar las mismas comprobaciones localmente antes de hacer *commit*:

```bash
# 1. Comprobar sintaxis de los 16 módulos JavaScript
for file in js/*.js; do node --check "$file"; done

# 2. Comprobar sintaxis del servidor Python (sin generar __pycache__)
python3 -B -m py_compile launch.py
```

---

> [!WARNING]
> **Uso responsable:** Grafos OSINT está destinado exclusivamente a investigación legítima, análisis de amenazas defensivo (CTI), periodismo de datos, auditorías autorizadas y formación académica. El usuario es responsable de cumplir la legislación aplicable y las políticas de uso de cualquier fuente externa que decida habilitar.

## Licencia

Distribuido bajo licencia **MIT** — consulta [`LICENSE`](LICENSE) para más detalles.
