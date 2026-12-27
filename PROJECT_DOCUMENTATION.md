# GeoVision (Chat2Geo) — Comprehensive Technical Documentation

> **Project Root:** `e:\BirdsEye\GeoVision`  
> **Package Name / Version:** `chat2geo` `v0.6.4-alpha`  
> **Framework:** Next.js `15.1.6` (App Router + Turbopack), React `19.0.0`, TypeScript `5`

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Technology Stack](#2-technology-stack)
3. [Project Directory & Module Structure](#3-project-directory--module-structure)
4. [Application Architecture & Data Flows](#4-application-architecture--data-flows)
5. [Next.js App Router, Pages & API Endpoints](#5-nextjs-app-router-pages--api-endpoints)
6. [AI Assistant & Tool-Calling Pipeline](#6-ai-assistant--tool-calling-pipeline)
7. [Geospatial Engines](#7-geospatial-engines)
   - [7.1 Google Earth Engine (GEE) Pipeline](#71-google-earth-engine-gee-pipeline)
   - [7.2 Interactive Map Query Extraction](#72-interactive-map-query-extraction)
   - [7.3 Flask Urban Planning Intelligence API Integration](#73-flask-urban-planning-intelligence-api-integration)
8. [Interactive Mapping Engine (MapLibre GL)](#8-interactive-mapping-engine-maplibre-gl)
9. [Data Visualization & Reporting](#9-data-visualization--reporting)
10. [Knowledge Base & RAG Subsystem](#10-knowledge-base--rag-subsystem)
11. [State Management (Zustand Stores)](#11-state-management-zustand-stores)
12. [External Integrations (Google Maps & Esri ArcGIS)](#12-external-integrations-google-maps--esri-arcgis)
13. [Authorization, Usage Limits & Local-Mode Stubs](#13-authorization-usage-limits--local-mode-stubs)
14. [Environment Variables & Local Setup](#14-environment-variables--local-setup)
15. [Observed Architectural Caveats, Bugs & Improvement Opportunities](#15-observed-architectural-caveats-bugs--improvement-opportunities)

---

## 1. Executive Summary

**GeoVision** is an AI-powered, conversational geospatial analytics web application derived from **Chat2Geo** (itself inheriting building blocks from GeoRetina's GRAI 2.0 platform). It provides a ChatGPT-like interface paired with a slide-over interactive GIS **Insights Viewer** (`MapLibre GL`) where users can define Regions of Interest (ROIs), execute remote-sensing analyses on **Google Earth Engine (GEE)**, query raster layers at points or polygons, visualize statistics with **Apache ECharts**, and draft formatted reports in a **BlockNote** rich-text editor.

Compared to upstream Chat2Geo, this GeoVision codebase introduces two major modifications:

1. **Database- & Auth-Free Local Mode:** Supabase authentication, PostgreSQL chat/RAG persistence, and middleware gating (`middleware.ts`) have been replaced with local mock implementations (`local-user-id`, `ADMIN` / `Enterprise` tier) so the geospatial and AI workflows can run locally without provisioning Supabase.
2. **Flask Urban Planning Intelligence API Integration (`http://localhost:5000`):** A hybrid integration layer (`lib/geospatial/flask-api/`) augments GEE with real-time urban data from **OpenStreetMap (Overpass API)**, **Copernicus Sentinel-2 (CDSE STAC API)**, **World Bank Open Data**, and **Nominatim** geocoding, with automatic fallback to GEE if the Flask service is offline.

---

## 2. Technology Stack

| Layer | Technologies & Libraries (`package.json`) |
|---|---|
| **Core Framework** | Next.js `^15.1.6` (App Router, Server Actions, Turbopack), React `^19.0.0`, TypeScript `^5` |
| **Styling & UI** | Tailwind CSS `^3.4.1`, `tailwindcss-animate`, `@tailwindcss/typography`, Radix UI primitives, `lucide-react`, `@tabler/icons-react`, `react-hot-toast`, `next-themes` |
| **AI & LLM Orchestration** | Vercel AI SDK (`ai@^4.1.17`, `@ai-sdk/react`, `@ai-sdk/openai`, `@ai-sdk/azure`, `@ai-sdk/google`), `zod@^3.24.1` |
| **RAG & Document Parsing** | `langchain@^0.3.7`, `@langchain/core`, `@langchain/openai`, `@langchain/community`, `pdf-parse`, `pdf-lib`, `pdfjs-dist`, `mammoth`, `cheerio` |
| **Geospatial & Mapping** | `@google/earthengine@^1.4.0`, `google-auth-library@^9.14.2`, `maplibre-gl@^4.4.1`, `@mapbox/mapbox-gl-draw@^1.4.3`, `deck.gl@^9.0.24`, `@turf/turf@^7.1.0`, `shpjs@^6.1.0`, `reproject@^1.2.7`, `proj4`, `epsg`, `jszip`, `@googlemaps/google-maps-services-js@^3.4.0` |
| **Charts & Data Grid** | `echarts@^5.5.1`, `echarts-for-react@^3.0.2`, `@tanstack/react-table@^8.20.6`, `@tanstack/react-virtual@^3.11.2`, `react-rnd`, `@hello-pangea/dnd` |
| **Rich Text & Reporting** | `@blocknote/core`, `@blocknote/react`, `@blocknote/mantine`, `lexical`, `@lexical/react`, `react-markdown`, `remark-gfm`, `@react-pdf/renderer` |
| **State & Fetching** | `zustand@^5.0.1`, `swr@^2.2.5`, `react-dropzone`, `react-hook-form`, `react-colorful` |
| **Email & Telemetry** | `mailgun.js@^11.1.0`, `@vercel/analytics@^1.4.1` |

---

## 3. Project Directory & Module Structure

```text
e:\BirdsEye\GeoVision\
├── app/
│   ├── (main)/                        # Primary app route group
│   │   ├── layout.tsx                 # Root layout, Geist fonts, ClientWrapper, Vercel Analytics
│   │   ├── page.tsx                   # Home -> New Chat session (UUID)
│   │   ├── actions/get-user-profile.ts# Mock local user profile server action
│   │   ├── chat/[id]/page.tsx         # Existing chat session loader
│   │   ├── chat-history/page.tsx      # Session history table
│   │   ├── knowledge-base/page.tsx    # RAG document manager UI
│   │   ├── integrations/page.tsx      # Esri ArcGIS Online integration UI
│   │   └── api/
│   │       ├── chat/route.ts          # Main streaming AI + tool-calling endpoint
│   │       ├── chat/chat-history/     # GET user chat list
│   │       ├── gee/
│   │       │   ├── request-geospatial-analysis/route.ts
│   │       │   └── request-loading-geospatial-data/route.ts
│   │       ├── services/google-maps/  # Basemap tile proxies, geocode, places script URL
│   │       ├── user-usage/route.ts    # GET usage & role/tier quotas
│   │       ├── web-scraper/route.ts   # Cheerio scraper for GEE catalog docs
│   │       └── sendfeedback/route.ts  # Mailgun feedback endpoint
│   ├── (broadcast)/                   # OAuth popup route group (Esri ArcGIS)
│   │   ├── services/esri/fetch-layers/page.tsx
│   │   └── api/services/esri/         # fetch-layers-list & fetch-selected-layer
│   └── actions/rag-actions.ts         # Mocked RAG save/query server actions
├── components/                        # Shared UI, sidebar, modals, notices, shadcn/ui
├── custom-configs/
│   ├── ai-assistants.ts               # Assistant list (GPT-4o)
│   ├── charts-config.ts               # ECharts color palettes
│   ├── integrations.ts                # Configured external services (arcgis)
│   └── project-config.ts              # Initial map flyTo coords
├── docs/
│   └── FLASK_API_INTEGRATION.md       # Flask API architecture & endpoint docs
├── features/
│   ├── chat/                          # Chat UI, input box, slash menu, drag-drop, ArtifactsSidebar
│   ├── chat-history/                  # TanStack table for chat history
│   ├── charts/                        # ECharts wrappers & FlaskAPICharts
│   ├── integrations/                  # ArcGIS BroadcastChannel listener & cards
│   ├── knowledge-base/                # Folder/document UI, chunking/embedding config
│   ├── maps/                          # MapLibre engine, draw hooks, panels, attribute table, stores
│   ├── text-editor/                   # BlockNote report editor with custom schema
│   ├── ui/                            # Toast notifications & file upload modal
│   └── user-profile/                  # User profile & usage modal
├── hooks/docs-hooks/                  # Document upload & viewer hooks
├── lib/
│   ├── auth.ts                        # Role/Subscription permission matrix
│   ├── changelog.ts                   # Version changelog modal content
│   ├── database/                      # Mocked chat/usage queries + AI tool executors
│   ├── fetchers/                      # Client fetchers (chat, Esri)
│   └── geospatial/
│       ├── flask-api/                 # Flask API client, intent recognition, hybrid analyzers
│       └── gee/                       # GEE analyses, generic loader, interactive value extraction
├── stores/                            # Global Zustand stores (buttons, user, loading, toast, etc.)
├── types/global.d.ts                  # Global TypeScript types & interfaces
├── utils/                             # Store resetter, document parsers, Esri auth, validation
├── middleware.ts                      # Pass-through middleware (auth disabled for local mode)
├── req_res.json                       # Flask API contract & sample payloads
└── test-flask-api-integration.js      # Node integration test script for Flask API
```

---

## 4. Application Architecture & Data Flows

### High-Level System Diagram

```mermaid
flowchart LR
    U[User Browser] --> ChatUI["ChatResponseBox (useChat)"]
    U --> MapUI["MapContainer (MapLibre GL + Draw)"]
    ChatUI -->|POST /api/chat| ChatAPI["Next.js Chat Route (GPT-4o)"]
    ChatAPI -->|Tool: requestGeospatialAnalysis| Tools["lib/database/chat/tools.ts"]
    Tools -->|POST /api/gee/request-geospatial-analysis| AnalysisAPI["Analysis Router"]
    AnalysisAPI -->|shouldUseFlaskAPI & healthy| FlaskAPI["External Flask API (:5000)"]
    AnalysisAPI -->|GEE fallback / standard| GEE["Google Earth Engine API"]
    ChatAPI -->|Tool: requestLoadingGeospatialData| LoadAPI["POST /api/gee/request-loading-geospatial-data"]
    LoadAPI --> GEE
    ChatAPI -->|Tool: searchGeeDatasets / scrapeWebpage| Scraper["/api/web-scraper (Cheerio)"]
    ChatAPI -->|Tool: draftReport| AzureGPT["Azure GPT-4o -> BlockNote"]
    MapUI -->|Point / Polygon Query| ExtractGEE["extractValuesFromGeeMap()"]
    ExtractGEE --> GEE
    MapUI -->|Tile / Geocode Proxies| GMaps["Google Maps API"]
```

### Typical End-to-End Analysis Lifecycle

1. **ROI Definition:** The user either draws a polygon on the MapLibre map (`useRoiDrawing`), drags and drops a `.geojson` or zipped Shapefile (`.shp`, `.dbf`, `.shx`) onto the chat input (`useDragAndDropFileImport`), or imports a feature layer from Esri ArcGIS Online (`useAddArcGisLayers`).
2. **Prompt Submission:** The user types a prompt (optionally `@`/referencing ROI layers via the `/` slash menu in `ChatInputBox`). `ChatResponseBox` checks `checkUserUsageInChat` (request count and ROI area vs `maxArea`), extracts `{ type, coordinates }` via `extractROIGeometry`, and submits to `POST /api/chat`.
3. **LLM Tool Execution:** `streamText` (`openai("gpt-4o")`, `maxSteps: 5`) invokes `checkMapLayersNames`, `requestGeospatialAnalysis`, or the 3-step data-loading chain (`searchGeeDatasets` -> `scrapeWebpage` -> `requestLoadingGeospatialData`).
4. **Backend Computation:**
   - `/api/gee/request-geospatial-analysis` checks `shouldUseFlaskAPI(functionType, userQuery)` and pings `http://localhost:5000/`. If available, it runs `integratedAnalysis()`; otherwise it authenticates with GEE via `GCP_SERVICE_ACCOUNT_KEY` and executes the requested Earth Engine computation, returning tile `urlFormat`, `geojson`, `legendConfig`, `mapStats`, and optional `uhiMetrics`.
5. **Client State Synchronization:** On stream completion, `ChatResponseBox` processes `toolInvocations` into:
   - `messageResults` (renders inline `ChartStatsDisplay` + `DisplayInChatAnalysisMapBtn` or `DraftedReportBtn` via `ToolCallingResults`)
   - `useGeeOutputStore` (`useAddGeeLayers` adds the XYZ `urlFormat` raster tile source to MapLibre)
   - `useFunctionStore` (saves analysis dates, aggregation method, ROI geometry, and legend config for subsequent interactive map queries)
   - `useMapLayersStore` & `useMapLegendStore` (populates the `MapLayersPanel` layer stack and legends)
6. **Interactive Map Querying:** With a raster layer selected, the user switches `MapCustomControls` to `draw_point` or `draw_polygon`. `useQueryDrawing` validates intersection against the ROI (`turf.booleanIntersects`), calls the server action `extractValuesFromGeeMap`, plots the returned feature on the map (`query_<uuid>`), opens `MapChartPanel` (`ChartQueryDisplay` + `ChartTimeseriesQueryDisplay`), and populates the floating `AttributeTable`.

---

## 5. Next.js App Router, Pages & API Endpoints

### UI Pages

| Route | File | Purpose |
|---|---|---|
| `/` | `app/(main)/page.tsx` | Generates a fresh UUID and renders `MainChatPage` (`ChatResponseBox`) |
| `/chat/[id]` | `app/(main)/chat/[id]/page.tsx` | Loads persisted chat by ID (returns `notFound()` in local mock mode) |
| `/chat-history` | `app/(main)/chat-history/page.tsx` | Displays session history table (`ChatHistory`) |
| `/knowledge-base` | `app/(main)/knowledge-base/page.tsx` | Folder/document upload & management UI (`KnowledgeBase`) |
| `/integrations` | `app/(main)/integrations/page.tsx` | External spatial connectors (`IntegrationsPage`, currently ArcGIS) |
| `/services/esri/fetch-layers` | `app/(broadcast)/services/esri/fetch-layers/page.tsx` | Popup flow for browsing and importing ArcGIS Online Feature Services |

### API Routes

| Method & Path | File | Responsibility |
|---|---|---|
| `POST /api/chat` | `app/(main)/api/chat/route.ts` | Streams GPT-4o responses and executes 7 AI tools |
| `GET /api/chat/chat-history` | `app/(main)/api/chat/chat-history/route.ts` | Fetches chats for `local-user-id` (mock returns `[]`) |
| `POST /api/gee/request-geospatial-analysis` | `app/(main)/api/gee/request-geospatial-analysis/route.ts` | Routes analysis to Flask API or GEE (`UHI`, `LULC`, `LULC Change`, `Air Pollution`) |
| `POST /api/gee/request-loading-geospatial-data` | `app/(main)/api/gee/request-loading-geospatial-data/route.ts` | Loads arbitrary GEE `Image` or `ImageCollection` via `loadRasterData()` |
| `GET /api/user-usage` | `app/(main)/api/user-usage/route.ts` | Returns `requests_count`, `knowledge_base_docs_count`, `maxRequests`, `maxDocs`, `maxArea` |
| `GET /api/web-scraper` | `app/(main)/api/web-scraper/route.ts` | Uses `cheerio` to extract `<pre>` / `<code>` snippets & heading context from GEE catalog URLs |
| `POST /api/sendfeedback` | `app/(main)/api/sendfeedback/route.ts` | Sends feedback via `mailgun.js` (or logs to console if unconfigured) |
| `GET /api/services/google-maps/basemaps/roadmap` | `app/(main)/api/services/google-maps/basemaps/roadmap/route.ts` | Redirects to Google Maps `lyrs=r` raster tiles |
| `GET /api/services/google-maps/basemaps/satellite` | `app/(main)/api/services/google-maps/basemaps/satellite/route.ts` | Redirects to Google Maps `lyrs=s` raster tiles |
| `POST /api/services/google-maps/geocode` | `app/(main)/api/services/google-maps/geocode/route.ts` | Server-side geocoding via `@googlemaps/google-maps-services-js` |
| `GET /api/services/google-maps/places` | `app/(main)/api/services/google-maps/places/route.ts` | Returns Google Maps JS API script URL with `libraries=places` |
| `GET /api/services/esri/fetch-layers-list` | `app/(broadcast)/api/services/esri/fetch-layers-list/route.ts` | Queries ArcGIS portal org Feature Services using `arcgis_access_token` cookie |
| `GET /api/services/esri/fetch-selected-layer` | `app/(broadcast)/api/services/esri/fetch-selected-layer/route.ts` | Queries selected ArcGIS Feature Service layer `/0/query?f=pgeojson&where=1=1` |

---

## 6. AI Assistant & Tool-Calling Pipeline

Defined in `app/(main)/api/chat/route.ts` and implemented in `lib/database/chat/tools.ts`:

- **Primary Chat Model:** `openai("gpt-4o")` via `streamText` with `maxSteps: 5`.
- **Title Generator Model:** `openai("gpt-4o-mini")` in `generateTitleFromUserMessage()` (`features/chat/utils/general-utils.ts`).
- **Report Drafter Model:** `azure("gpt-4o")` in `draftReport()` (`lib/database/chat/tools.ts`).
- **System Guardrails:**
  - Restricts analyses to geospatial topics and disallows analyses for `2025` (hardcoded in prompt instructions).
  - Prohibits outputting raw map tile URLs or legend palettes in prose.
  - Enforces checking layer name uniqueness via `checkMapLayersNames` before executing an analysis.
  - Enforces a 3-step workflow for arbitrary GEE dataset loading: `searchGeeDatasets` -> `scrapeWebpage` -> user confirmation -> `requestLoadingGeospatialData`.

### Registered AI Tools

| Tool Name | Parameters (Zod) | Backend Action |
|---|---|---|
| `requestGeospatialAnalysis` | `functionType`, `startDate1String`, `endDate1String`, `startDate2String?`, `endDate2String?`, `aggregationMethod`, `layerName`, `title?`, `userQuery?`, `cityName?` | Validates Polygon/MultiPolygon/FeatureCollection & `maxArea`, calls `/api/gee/request-geospatial-analysis` |
| `requestLoadingGeospatialData` | `geospatialDataType`, `selectedRoiGeometry?`, `dataType` (`Image`/`ImageCollection`), `divideValue`, `datasetId`, `startDate`, `endDate`, `visParams` (single-band palette or multi-band), `labelNames`, `layerName`, `title?` | Validates ROI & calls `/api/gee/request-loading-geospatial-data` |
| `searchGeeDatasets` | `query`, `startDate?`, `endDate?`, `title?` | Calls `searchGeeDatasets()` (mock returns Landsat 8, Sentinel-2 Harmonized, Dynamic World V1) |
| `scrapeWebpage` | `url`, `title?` | Calls `/api/web-scraper` to extract GEE visualization code snippets |
| `requestRagQuery` | `query`, `title?` | Calls `answerQuery()` (`app/actions/rag-actions.ts`) |
| `draftReport` | `messages`, `title?`, `reportFileName?` | Calls `generateText` (`azure("gpt-4o")`) to produce a structured 5-section report |
| `checkMapLayersNames` | `layerName`, `title?` | Returns current `mapLayersNames` array from client map store |

---

## 7. Geospatial Engines

### 7.1 Google Earth Engine (GEE) Pipeline

Authentication is handled in `features/maps/utils/authentication-utils/gee-auth.ts` via `ee.data.authenticateViaPrivateKey(JSON.parse(GCP_SERVICE_ACCOUNT_KEY))` and `ee.initialize()`.

#### 1. Urban Heat Island (UHI) Analysis
- **File:** `lib/geospatial/gee/analysis-functions/heat-analysis/urban-heat-island-analysis.ts`
- **Datasets:**
  - `LANDSAT/LC08/C02/T1_L2` + `LANDSAT/LC09/C02/T1_L2` (Summer months: June 1 – Aug 31 per year)
  - `GOOGLE/DYNAMICWORLD/V1` (`label == 6` for built/urban mask)
  - `CIESIN/GPWv411/GPW_Population_Density` (`2020-01-01` to `2020-02-01` median)
- **Processing:**
  - Thermal conversion: `ST_B10 * 0.00341802 + 149.0 - 273.15` -> `LST_Celsius`.
  - Cloud masking using `QA_PIXEL` bits 1, 3, and 4.
  - For `Max` / `Min` aggregation, removes pixels > 2 standard deviations from the mean (`removeOutliers`).
  - Computes yearly `Mean`, `Median`, `Min`, `Max`, `Q1` (p25), `Q3` (p75) at `30m` scale.
  - Computes 3 composite indices returned in `uhiMetrics`:
    - **SUHII (°C):** `mean(LST_urban) - mean(LST_non_urban)`
    - **ISA (%):** `urbanArea / (urbanArea + nonUrbanArea)`
    - **UHHI (°C × people/km²):** `mean(LST) * mean(population_density)`
  - Visualizes with a 6-stop thermal palette (`#0000FF` -> `#FF0000`) stretched between `min` and `p99`.

#### 2. Land Use / Land Cover (LULC) Mapping
- **File:** `lib/geospatial/gee/analysis-functions/lancover-landuse-mapping/google-dynamic-world-landcover-mapping.ts`
- **Dataset:** `GOOGLE/DYNAMICWORLD/V1` (`label` band, `.mode()` composite over date range).
- **Classes (0–8):** `Water`, `Trees`, `Grass`, `Flooded Vegetation`, `Crops`, `Shrub & Scrub`, `Built Area`, `Bare Ground`, `Snow & Ice`.
- **Output:** `frequencyHistogram()` at `30m` (`tileScale: 16`, `bestEffort: true`) converted into percentage shares per class in `mapStats`, plus tile URL and 9-color legend.

#### 3. Land Use / Land Cover Change Mapping
- **File:** `lib/geospatial/gee/analysis-functions/lancover-landuse-mapping/landcover-change-mapping.ts`
- **Dataset:** `GOOGLE/DYNAMICWORLD/V1` across two periods (`[startDate1, endDate1]` vs `[startDate2, endDate2]`).
- **Processing:** Masks out pixels where the maximum class probability across the 9 probability bands is `< 0.5` (`PROB_THRESHOLD`), computes `.mode()` for both periods, builds binary change raster `fromImage.neq(toImage)`, and computes `changedPercentage`, `unchangedPercentage`, `year1Distribution`, and `year2Distribution` at `10m` scale.

#### 4. Air Pollution Analysis (Backend Ready)
- **File:** `lib/geospatial/gee/analysis-functions/pollution-analysis/air-pollution-analysis.ts`
- **Datasets (Sentinel-5P):**
  - `CO`: `COPERNICUS/S5P/NRTI/L3_CO` (`mol/m²`)
  - `NO2`: `COPERNICUS/S5P/NRTI/L3_NO2` (`mol/m²`)
  - `CH4`: `COPERNICUS/S5P/OFFL/L3_CH4` (`ppb`)
  - `Aerosols`: `COPERNICUS/S5P/NRTI/L3_AER_AI` (`index`)
- **Processing:** Mono-temporal or bi-temporal percentage change `(P2 - P1) / P1 * 100` at `1113.2m` scale, combined into a multi-gas hotspot image via pixel-wise `.max()`. *(Note: Exposed in `/api/gee/request-geospatial-analysis` and `extractValuesFromGeeMap`, though not currently listed in the `chat/route.ts` `functionType` prompt options.)*

#### 5. Generic GEE Raster Loader & Experimental Vertex AI Hook
- **Generic Loader:** `lib/geospatial/gee/load-data/load-raster-data.ts` loads any `ee.Image` or `ee.ImageCollection` (median composite), divides by `divideValue`, clips to ROI, and generates tiles + `meanValue`.
- **Cloud Run / Vertex AI:** `lib/geospatial/gee/analysis-functions/lancover-landuse-mapping/sentinel-landcover-landuse-mapping.ts` provides a template for calling `${GEE_CLOUD_RUN_URL}/lulc_mapping` using a Google Identity Token (`getIdentityTokenGoogle`) for custom Sentinel-2 deep learning inference (currently commented out in the analysis route).

---

### 7.2 Interactive Map Query Extraction

When a user clicks a point or draws a polygon on an active raster layer, `useQueryDrawing` (`features/maps/hooks/use-handle-click/use-query-drawing.ts`) invokes `extractValuesFromGeeMap()` (`lib/geospatial/gee/extract-values-from-gee-layer/extract-values-from-gee-layer.ts`), which dispatches to:

- `extract-values-from-urban-heat-island-map.ts`: Returns `monoTemporalQueryValues` (aggregated LST) + `timeSeriesQueryValues` (yearly June–Aug LST series).
- `extract-values-from-google-dynamic-world-map.ts`: Returns class percentage breakdown (falls back from `frequencyHistogram` to `mode` for single-pixel/point queries).
- `extract-values-from-landcover-change-map.ts`: Returns `biTemporalQueryValues` (`year1Distribution` & `year2Distribution` at `10m` with `PROB_THRESHOLD = 0.5`).
- `extract-values-from-air-pollution-map.ts`: Returns per-gas mono-temporal stats (`gasValue1`, `gasValue2`, `differenceValue`, `percentageChange`) and daily-aggregated `timeSeriesQueryValues`.
- `extract-values-from-sentinel-landcover-landuse-map.ts`: Polls an async GEE export task (`waitForTaskCompletion`) and loads a Cloud Storage GeoTIFF (`ee.Image.loadGeoTIFF`) for 6 custom classes (`Built`, `Tree`, `Rangeland`, `Flooded Vegetation`, `Water`, `Bare`).

---

### 7.3 Flask Urban Planning Intelligence API Integration

Documented in `docs/FLASK_API_INTEGRATION.md`, `req_res.json`, and implemented in `lib/geospatial/flask-api/`:

- **Base URL:** `http://localhost:5000`
- **Flask Endpoints Consumed:**
  - `GET /` — Health check (`status === "healthy"`)
  - `POST /api/geocode` — City name -> `{ lat, lon, country_code, bounding_box, address_details }` (Nominatim)
  - `POST /api/osm-data` — Real-time Overpass API infrastructure counts (`buildings`, `highways`, `amenities`, `landuse_areas`, `natural_features`, `shops`) & breakdowns
  - `POST /api/satellite-data` — Copernicus Data Space Ecosystem (CDSE) Sentinel-2A/2B scene availability & cloud cover stats
  - `POST /api/demographic-data` — World Bank Open Data (`total_population`, `urban_population_percent`, `population_density`, `population_growth_rate`, `gdp_per_capita`) + multi-year trends
  - `POST /api/analyze` — Combined multi-source urban intelligence producing `urban_metrics` (`quality_scores`, `infrastructure`, `development`, `environment`, `data_availability`), prioritized `insights[]`, `summary`, and `recommendations`
- **Routing & Intent Logic (`flask-utils.ts` & `flask-integration.ts`):**
  - `shouldUseFlaskAPI(functionType, userQuery)` returns `true` for 5 Flask-specific analysis types (`Comprehensive Urban Analysis`, `Infrastructure Analysis`, `Demographic Analysis`, `Real-time Urban Data`, `Urban Planning Intelligence`) or if `userQuery` contains keywords such as `infrastructure`, `demographics`, `real-time`, `osm`, `openstreetmap`, `population`, `comprehensive`, `urban planning`, `amenities`, `buildings`, `roads`.
  - If `validateFlaskAPIAvailability()` passes, `integratedAnalysis()` runs either `comprehensiveUrbanAnalysis()` or one of three hybrid enhancers (`enhancedUHIAnalysis`, `enhancedLandCoverAnalysis`, `enhancedLandChangeAnalysis`). If Flask is down or throws, `/api/gee/request-geospatial-analysis` logs a warning and seamlessly falls back to GEE.
- **Test Harness:** `node test-flask-api-integration.js` tests direct Flask endpoints, intent recognition patterns, and end-to-end Next.js -> Flask integration.

---

## 8. Interactive Mapping Engine (MapLibre GL)

Located in `features/maps/`:

- **Initialization (`initialize-map.ts` & `use-map.ts`):** Mounts a `maplibregl.Map` instance inside `MapContainer` (`ArtifactsSidebar`) with two toggleable raster basemaps (`googleSatelliteImagery` and `googleRoadmap` served via Next.js tile proxy routes) and `@mapbox/mapbox-gl-draw` controls (`use-map-controls.ts`).
- **ROI Creation & Import:**
  - **Interactive Drawing (`use-roi-drawing.ts`):** Users enter ROI drawing mode, sketch a polygon (`draw.create`), see real-time area in km² via `MapBadge`, and name/finalize it into `useROIStore` + `useMapLayersStore`. Pressing `Escape` cancels drawing.
  - **Drag-and-Drop File Analyzer (`drag-and-drop-file-analyzer.ts`):** Supports `.geojson`/`.json` (validated via `turf.booleanValid`) and zipped Shapefiles (`.zip` containing `.shp`, `.dbf`, `.shx`, and optional `.prj`) parsed with `shpjs` and reprojected to `EPSG:4326` via `reproject` + `proj4` + `epsg`.
  - **Session Asset & `/` Mention Menu (`chat-input-box.tsx`):** `RichTextarea` highlights and autocompletes `/layerName` commands mapped to `roiGeometries`.
- **Layer Management (`map-layers-panel.tsx`):**
  - Drag-and-drop z-order reordering via `@hello-pangea/dnd`, synchronized with `map.moveLayer()` while keeping `query_<uuid>` layers and `gl-draw` overlays on top (`use-map-layer-store.ts`).
  - Per-layer visibility toggle, zoom-to-geometry (`use-zoom-to-geometry.ts`), deletion, `HexColorPicker` styling for vector/ROI layers (`use-update-layer-style.ts`), and collapsible `MapLegend`.
- **Attribute Table (`attribute-table.tsx`):** Draggable/resizable floating window (`react-rnd`) powered by `@tanstack/react-table` and `@tanstack/react-virtual` displaying all queried points/polygons, sortable columns, row selection/zoom, and a full-cell modal viewer.

---

## 9. Data Visualization & Reporting

### ECharts Visualizations (`features/charts/`)

`selectChartType()` (`features/charts/utils/select-chart-type.ts`) maps `functionType` to chart variants rendered by `Chart` (`features/charts/components/charts.tsx`, 2,570 lines):

- **Analysis Summary Charts (`ChartStatsDisplay`):**
  - `Urban Heat Island (UHI) Analysis` -> `boxplotTimeseries` (yearly min/Q1/median/Q3/max boxplots + mean line)
  - `Land Use/Land Cover Maps` -> `pieChartPercentage` (`PieChartStats`)
  - `Land Use/Land Cover Change Maps` -> `stackedBarChartForLandcoverChangeMaps` (Period 1 vs Period 2 class distribution)
  - `Air Pollutation Analysis` *(sic)* -> `combinedStackedBarChartStats`
  - Individual Gas / Vulnerability -> `barChartStats`
  - Flask API types -> mapped to `flaskAPICharts` (`FlaskInsightsChart` dual donut pie, `UrbanMetricsRadarChart` 5-axis radar, `DataSourceQualityChart` availability bar)
- **Interactive Query Charts (`ChartQueryDisplay` & `ChartTimeseriesQueryDisplay`):**
  - `barChartNumerical`, `dualBarChartNumerical`, `barChartPercentage`, `timeSeries`, `timeSeriesNumericalQuery`, `dualTimeSeriesChart`.

### Report Drafting (`features/text-editor/`)

- When `draftReport` is invoked, `DraftedReportBtn` opens the `Insights Viewer` (`ArtifactsSidebar`) in report mode (`useDraftedReportStore`).
- `TextEditor` (`features/text-editor/components/text-editor.tsx`) wraps `@blocknote/react` (`BlockNoteView`) with a custom `BlockNoteSchema` adding `Mention` and `Command` inline content specs and a custom `/` suggestion menu, parsing Markdown output from the LLM into editable BlockNote blocks.

---

## 10. Knowledge Base & RAG Subsystem

- **UI (`features/knowledge-base/components/knolwedge-base.tsx`):** Folder sidebar, search bar, `DocumentsTable`, `AddGroupModal`, `EditDocumentModal`, `FileUploadModal` (configured for `.pdf` in UI while actions support PDF, DOCX via `mammoth`, and TXT), and quota enforcement (`MaxDocsAlertDialog`).
- **Chunking & Embeddings (`features/knowledge-base/lib/generate-embeddings.ts`):** Uses LangChain's `RecursiveCharacterTextSplitter` (`chunkSize: 800`, `chunkOverlap: 80`) and `OpenAIEmbeddings` (`text-embedding-3-large`, `maxRetries: 3`).
- **Local Mode Status:** Both `app/actions/rag-actions.ts` (`saveRagDocument`, `answerQuery`) and `features/knowledge-base/actions/document-actions.ts` currently run as mock server actions without a vector store/Supabase backend; `answerQuery` returns a local-mode notice with empty `citations` and `sources`.

---

## 11. State Management (Zustand Stores)

The application uses modular Zustand stores reset together by `resetChatStores()` (`utils/reset-chat-stores.ts`) when starting a new session:

| Scope | Store File | Responsibility |
|---|---|---|
| **Global App** | `stores/use-buttons-store.ts` | Sidebar collapse, `isArtifactsSidebarOpen`, `activeDrawingMode`, `activeBasemap` (`satellite`/`osm`), build-center flags |
| | `stores/use-user-profile-store.ts` | Persisted (`user-store`) user info & usage quotas (`usageRequests`, `maxRequests`, `maxDocs`, `maxArea`) |
| | `stores/use-loading-store.ts` | Global map/query loading overlay state |
| | `stores/use-toast-message-store.ts` | Toast notification queue |
| | `stores/use-integration-store.ts` | Integration connection statuses (`arcgis`) |
| | `stores/use-sidebar-button-stores.ts` | Active navigation page enum |
| **Chat** | `features/chat/stores/use-attachments-store.ts` | Session file attachments |
| | `features/chat/stores/use-chat-response-sources-store.ts` | RAG citation sources per tool call |
| | `features/chat/stores/use-drafted-report-store.ts` | Active drafted report markdown |
| **Maps** | `features/maps/stores/use-roi-store.ts` | `roiGeometries`, `selectedGeometryInChat`, ROI drawing & finalization flags |
| | `stores/use-map-layer-store.ts` | `mapCurrent` (`maplibregl.Map`), `mapLoaded`, ordered `mapLayers[]`, visibility, opacity, stats, reordering |
| | `features/maps/stores/use-gee-ouput-store.ts` | `geeLayersList` (`urlFormat`, `mapStats`, `legendConfig`, `uhiMetrics`) & `tempCreatedMapInAssetsPath` |
| | `features/maps/stores/use-function-store.ts` | Per-layer `functionConfigs` (dates, aggregation method, ROI geometry, legend) for map queries |
| | `features/maps/stores/use-layer-selection-store.ts` | Currently active `selectedRasterLayer` for point/polygon querying |
| | `features/maps/stores/use-drawn-feature-on-map-store.ts` | Queried point/polygon features displayed in `AttributeTable` |
| | `features/maps/stores/use-map-display-store.ts` | Panel toggles (`isMapLayersPanelOpen`, `isMapChartPanelOpen`, `mapMaximizeRequested`) |
| | `features/maps/stores/use-table-store.ts` | `AttributeTable` open state & selected feature |
| | `features/maps/stores/use-map-legend-store.ts` | Per-layer legend configs |
| | `features/maps/stores/use-color-picker-store.ts` | Per-layer ROI vector colors |
| | `features/maps/stores/use-map-badge-store.ts` | Map HUD badge text |
| | `features/maps/stores/use-map-zoom-request-store.ts` | Pending zoom requests (layer or table feature) |
| | `features/maps/stores/use-agol-layers-store.ts` | Imported ArcGIS Online layers |
| | `features/maps/stores/plots-stores/*` | Plot readiness & queried chart payloads |
| | `features/maps/stores/map-queries-stores/*` | Query readiness flags |

---

## 12. External Integrations (Google Maps & Esri ArcGIS)

- **Google Maps:** Proxied server-side so `GOOGLE_MAPS_API_KEY` stays private (`basemaps/satellite`, `basemaps/roadmap`, `geocode`), while `/api/services/google-maps/places` provides the Places JS script URL for `AddressSearch` (`features/maps/components/address-search.tsx`).
- **Esri ArcGIS Online:** `handleArcGISAuth()` (`utils/service-handlers/esri.ts`) initiates OAuth in a popup window (`/services/esri/fetch-layers`), exchanges/reads `arcgis_access_token` cookies, queries user portal Feature Services, and notifies `IntegrationsPage` via `BroadcastChannel("esriChannel")`.

---

## 13. Authorization, Usage Limits & Local-Mode Stubs

- `lib/auth.ts` defines a `PERMISSION_MATRIX` across `UserRole` (`ADMIN`, `USER`, `TRIAL`) and `SubscriptionTier` (`Essentials`, `Pro`, `Enterprise`) controlling `maxRequests`, `maxDocs`, `maxArea` (sq km), and `experimental`.
- In the current codebase, `lib/database/usage.ts` hardcodes `"local-user-id"` to `ADMIN` + `Enterprise` (`maxRequests: 9999`, `maxDocs: 9999`, `maxArea: 9999`, `experimental: true`, `requests_count: 0`).
- `lib/database/chat/queries.ts` mocks `getChatsByUser`, `saveChat`, `getChatById`, `saveMessages`, `getMessagesByChatId`, and `searchGeeDatasets`.

---

## 14. Environment Variables & Local Setup

Based on `README.md` and direct references across `app/`, `lib/`, and `features/`:

| Variable | Required For |
|---|---|
| `BASE_URL` | Internal server-side tool fetches (`tools.ts` -> `/api/gee/*`, `/api/web-scraper`), e.g. `http://localhost:3000` |
| `OPENAI_API_KEY` | Primary chat (`gpt-4o`), title generation (`gpt-4o-mini`), and LangChain embeddings (`text-embedding-3-large`) |
| `AZURE_API_KEY` / Azure AI SDK config | `draftReport()` tool (`azure("gpt-4o")` in `lib/database/chat/tools.ts`) |
| `GCP_SERVICE_ACCOUNT_KEY` | JSON private key string for `@google/earthengine` and `GoogleAuth` ID tokens |
| `GOOGLE_MAPS_API_KEY` | Satellite/Roadmap basemap tile proxies, geocoding, and Places autocomplete |
| `GEE_CLOUD_RUN_URL` *(optional)* | Vertex AI Cloud Run LULC endpoint (`sentinel-landcover-landuse-mapping.ts`) |
| `ARCGIS_CLIENT_ID`, `ARCGIS_CLIENT_SECRET`, `ARCGIS_REDIRECT_URI` *(optional)* | Esri ArcGIS Online OAuth integration |
| `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, `RECIPIENT_EMAIL`, `SENDER_EMAIL`, `NEXT_PUBLIC_APP_URL` *(optional)* | Feedback email delivery (`/api/sendfeedback`) |

### Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Run Next.js dev server (Turbopack)
npm run dev

# 3. (Optional) Start external Flask Urban Planning Intelligence API on :5000
# 4. (Optional) Run Flask integration verification script
node test-flask-api-integration.js
```

---

## 15. Observed Architectural Caveats, Bugs & Improvement Opportunities

Direct inspection of the codebase surfaced several concrete issues and mismatches worth knowing before extending or deploying GeoVision:

1. **`FlaskAPICharts` Not Wired in `ChartStatsDisplay`:**
   - `select-chart-type.ts` returns `statsChart: "flaskAPICharts"` for all 5 Flask analysis types, and `charts.tsx` implements `case "flaskAPICharts":`, **but** `ChartStatsDisplay` (`features/charts/components/charts-display.tsx`) has no `case "flaskAPICharts":` branch and falls through to `default: return <div />`.
   - Additionally, `validateToolCallingResults()` (`features/chat/utils/tool-calling-results-validation.ts`) requires `!!urlFormat` for `geospatialAnalysis`, whereas `comprehensiveUrbanAnalysis()` explicitly sets `urlFormat: undefined`—causing `ToolCallingResults` to hide the chart block entirely for pure Flask analyses.
2. **Hybrid Flask Functions Do Not Merge GEE Rasters:**
   - `integratedAnalysis()` marks `enhancedUHIAnalysis`, `enhancedLandCoverAnalysis`, and `enhancedLandChangeAnalysis` as `dataSource: "hybrid"`, but none of those functions call the underlying GEE modules or return a tile `urlFormat`. Moreover, `extractCenterCoordinates()` in `flask-analysis-functions.ts` only handles `Polygon` and `Point` (throwing on `MultiPolygon` or `FeatureCollection`), and `enhancedLandChangeAnalysis()` hardcodes `getDemographicData('GB')`.
3. **ROI Unwrapping Side Effect (`selectedRoiGeometry.name`):**
   - `ChatResponseBox` was updated to unwrap `selectedRoiGeometryInChat` into bare `{ type, coordinates }` via `extractROIGeometry`, and `tools.ts` was updated accordingly. However, `ChatResponseBox` lines 425 & 492 still read `selectedRoiGeometry?.name || ""` when adding map layers, which evaluates to `""` because the `name` property was stripped.
4. **`draftReport` Uses Azure OpenAI While Chat Uses OpenAI:**
   - `app/(main)/api/chat/route.ts` uses `openai("gpt-4o")`, whereas `draftReport` in `lib/database/chat/tools.ts` uses `azure("gpt-4o")`. If Azure credentials are not configured, report drafting will fail even when chat works.
5. **String Mismatch for Air Pollution Analysis:**
   - `request-geospatial-analysis/route.ts` and `extract-values-from-gee-layer.ts` switch on `"Air Pollution Analysis"`, whereas `select-chart-type.ts` switches on `"Air Pollutation Analysis"` (typo), and `chat/route.ts` does not advertise Air Pollution in `requestGeospatialAnalysis`'s `functionType` prompt description.
6. **Hardcoded Fallback City & Date Guardrails:**
   - `integratedAnalysis()` defaults `cityName` to `"London"` if omitted by the LLM instead of reverse-geocoding the ROI centroid.
   - `chat/route.ts` system prompt still states *"No geospatial analysis is available for the year 2025"* (a holdover from early 2025 development).
7. **Build / Config Notes:**
   - `next.config.ts` does not configure `images` or special webpack fallbacks, and root contains a stray empty/artifact file named `how --oneline 8f61e4bc6232f9456e6f653c712bf594d2d9ddca` likely left over from a shell command.
