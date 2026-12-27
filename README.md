# GeoVision — Geospatial Analysis Platform

**GeoVision** (`chat2geo` `v0.6.4-alpha`) is an AI-powered conversational geospatial analytics web application built with **Next.js 15**, **Google Gemini**, **Google Earth Engine (GEE)**, **MapLibre GL**, **Apache ECharts**, **BlockNote**, and a **local Gemini-embedded RAG Knowledge Base**.

It is derived from open-source **Chat2Geo** (GeoRetina GRAI 2.0) and extended in this repository with:
1. **Google Gemini AI Orchestration (`@ai-sdk/google`):** Uses `gemini-3.5-flash-lite` for fast multi-step tool calling, `gemini-embedding-001` for RAG embeddings, and a custom `thoughtSignature` fetch middleware ([`lib/ai/gemini.ts`](./lib/ai/gemini.ts)) for `@ai-sdk/google@1.0.x` compatibility with Gemini 3.x models.
2. **Database-Free Local Mode:** Runs out of the box without Supabase/PostgreSQL via local mock auth/usage/chat stubs and a persistent file-backed local RAG store (`.local-rag/`).
3. **Google Maps + Free Basemap/Geocode Fallbacks:** Uses Google Maps Satellite/Roadmap tiles, Geocoding, and Places (`AutocompleteSuggestion`) when `GOOGLE_MAPS_API_KEY` is provided, and automatically falls back to OpenStreetMap, Esri World Imagery, and Nominatim when omitted.
4. **Optional Flask Urban Planning Intelligence API (`localhost:5000`):** Augments GEE with real-time OpenStreetMap (Overpass), Copernicus Sentinel-2 (CDSE STAC), and World Bank demographic data, with automatic fallback to GEE.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [High-Level Design (HLD)](#high-level-design-hld)
- [Low-Level Design (LLD) & System Flowcharts](#low-level-design-lld--system-flowcharts)
  - [1. Low-Level Module Architecture](#1-low-level-module-architecture)
  - [2. Data Models & Zustand Store Relationships](#2-data-models--zustand-store-relationships)
  - [3. Multi-Step AI Tool-Calling Sequence](#3-multi-step-ai-tool-calling-sequence)
  - [4. Geospatial Analysis Routing & GEE Execution](#4-geospatial-analysis-routing--gee-execution)
  - [5. Interactive Map ROI & Point/Polygon Query Flow](#5-interactive-map-roi--pointpolygon-query-flow)
  - [6. Local Knowledge Base & Gemini RAG Pipeline](#6-local-knowledge-base--gemini-rag-pipeline)
  - [7. Insights Viewer State Machine](#7-insights-viewer-state-machine)
- [Additional Documentation](#additional-documentation)
- [Getting Started](#getting-started)
- [Sample Prompts & RAG Testing](#sample-prompts--rag-testing)
- [Known Considerations](#known-considerations)

---

## Features

- **Conversational Geospatial Assistant:** Natural-language chat with multi-step tool calling, `/` ROI mention autocomplete, and inline ECharts summaries.
- **Google Earth Engine Analyses:**
  - **Urban Heat Island (UHI):** Landsat 8/9 `ST_B10` thermal processing with `QA_PIXEL` cloud masking, yearly stats (`Mean`, `Median`, `Min`, `Max`, `Q1`, `Q3`), plus **SUHII**, **ISA**, and **UHHI** indices.
  - **Land Use / Land Cover (LULC) Mapping:** `GOOGLE/DYNAMICWORLD/V1` 9-class classification (`2015-06-27` onward).
  - **Bi-Temporal Land Cover Change Detection:** Probability-masked (`>= 0.5`) Dynamic World change raster and class distributions.
  - **Air Pollution Monitoring (Backend):** Sentinel-5P `CO`, `NO2`, `CH4`, and `Aerosols` hotspot & percentage-change computation.
  - **Dynamic GEE Dataset Loader:** Search catalog (`searchGeeDatasets`), scrape official GEE visualization docs (`scrapeWebpage`), and load any `Image` / `ImageCollection` (`requestLoadingGeospatialData`).
- **Interactive GIS Viewer (MapLibre GL + Mapbox Draw):**
  - Draw ROIs directly on the map, drag-and-drop `.geojson` or zipped Shapefiles (`.shp`, `.dbf`, `.shx`, `.prj` auto-reprojected to `EPSG:4326`), or import Esri ArcGIS Online Feature Services.
  - Drag-and-drop layer reordering, opacity/visibility controls, color picker, collapsible legends, and interactive point/polygon raster querying backed by a draggable virtualized **Attribute Table**.
- **Local RAG Knowledge Base:** Upload PDFs on `/knowledge-base`, chunk and embed pages with `gemini-embedding-001`, query via `requestRagQuery`, and open cited pages inside the built-in PDF viewer.
- **Automated Report Drafting:** Generate structured 5-section reports in an editable **BlockNote** rich-text workspace via `draftReport`.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Framework & UI** | Next.js `15.1.6` (App Router, Turbopack), React `19`, TypeScript `5`, Tailwind CSS, Radix UI |
| **AI & RAG** | Vercel AI SDK (`ai@^4.1.17`), `@ai-sdk/google`, `langchain`, `@langchain/community`, `zod`, `cheerio` |
| **Geospatial** | `@google/earthengine`, `google-auth-library`, `maplibre-gl`, `@mapbox/mapbox-gl-draw`, `@turf/turf`, `shpjs`, `reproject`, `proj4` |
| **Charts & Editor** | `echarts`, `echarts-for-react`, `@tanstack/react-table`, `@tanstack/react-virtual`, `react-rnd`, `@blocknote/react`, `pdf-lib` |
| **State** | `zustand`, `swr`, `react-dropzone`, `@hello-pangea/dnd` |

---

## High-Level Design (HLD)

```mermaid
flowchart LR
    User["Geospatial Analyst / Urban Planner"]
    GeoVision["GeoVision Web Platform (Next.js 15 + MapLibre GL)"]

    Gemini["Google Gemini API (Chat, Tool Calling, Embeddings)"]
    GEE["Google Earth Engine (Satellite Imagery & Compute)"]
    GMaps["Google Maps Platform (Basemaps, Geocoding, Places)"]
    OpenFallback["OpenStreetMap / Esri / Nominatim (Fallback Tiles & Geocode)"]
    Flask["Optional Flask Urban Planning API (:5000)"]
    ArcGIS["Esri ArcGIS Online (Optional OAuth Vector Import)"]

    User -->|"Natural language prompts, ROIs, PDFs"| GeoVision
    GeoVision -->|"Interactive maps, ECharts, citations, reports"| User

    GeoVision <-->|"Streaming LLM & embeddings"| Gemini
    GeoVision <-->|"Tile URLs, histograms, LST, S5P"| GEE
    GeoVision <-->|"Tiles, places, geocode"| GMaps
    GeoVision -.->|"Fallback if Maps key unset"| OpenFallback
    GeoVision <-.->|"Urban intelligence if :5000 active"| Flask
    GeoVision <-.->|"Feature Services import"| ArcGIS
```

---

## Low-Level Design (LLD) & System Flowcharts

### 1. Low-Level Module Architecture

```mermaid
flowchart TD
    subgraph Client["Client Layer (React 19 + Next.js App Router)"]
        ChatBox["ChatResponseBox (useChat, throttle=25ms)"]
        ChatInput["ChatInputBox (RichTextarea + Slash Menu + Dropzone)"]
        ToolResults["ToolCallingResults (ChartStatsDisplay, CitationBadge, DraftedReportBtn)"]
        Insights["ArtifactsSidebar (Insights Viewer)"]
        MapComp["MapContainer (MapLibre GL + MapboxDraw)"]
        MapPanels["MapLayersPanel (DnD) + MapChartPanel + AttributeTable (Rnd)"]
        ReportEd["TextEditor (BlockNote)"]
        KBPage["KnowledgeBase UI (/knowledge-base)"]
    end

    subgraph Stores["Zustand State Stores"]
        ROIStore["useROIStore (roiGeometries, selectedGeometryInChat)"]
        LayerStore["useMapLayersStore (mapCurrent, mapLayers, reorderLayers)"]
        GeeStore["useGeeOutputStore (geeLayersList, urlFormat, mapStats)"]
        FuncStore["useFunctionStore (functionConfigs per layerName)"]
        BtnStore["useButtonsStore (activeDrawingMode, activeBasemap, sidebars)"]
    end

    subgraph Backend["Next.js Server Routes & Server Actions"]
        ChatAPI["POST /api/chat (streamText, maxSteps=5)"]
        ToolsMod["lib/database/chat/tools.ts"]
        GeeAnalysisAPI["POST /api/gee/request-geospatial-analysis"]
        GeeLoadAPI["POST /api/gee/request-loading-geospatial-data"]
        ScraperAPI["GET /api/web-scraper (Cheerio)"]
        MapsAPI["/api/services/google-maps/* (basemaps, geocode, places)"]
        RagActions["rag-actions.ts + document-actions.ts"]
        PdfServeAPI["GET /api/knowledge-base/file"]
        ExtractAction["extractValuesFromGeeMap() Server Action"]
    end

    subgraph Engines["AI, Geospatial & Storage Engines"]
        GeminiMod["lib/ai/gemini.ts (thoughtSignature Fetch Middleware)"]
        GeeEngine["lib/geospatial/gee/* (UHI, DynamicWorld, Change, S5P, Load)"]
        FlaskLayer["lib/geospatial/flask-api/* (shouldUseFlaskAPI, integratedAnalysis)"]
        LocalRag["lib/rag/local-rag-store.ts (.local-rag JSON + PDFs)"]
    end

    subgraph External["External APIs & Data Sources"]
        GeminiAPI["Google Gemini API (gemini-3.5-flash-lite, gemini-embedding-001)"]
        GEEAPI["Google Earth Engine API"]
        GMapsAPI["Google Maps Platform (or OSM / Esri / Nominatim Fallback)"]
        FlaskSvc["Optional Flask Urban Planning API (:5000)"]
    end

    ChatInput --> ChatBox
    ChatBox <--> ROIStore
    ChatBox --> ToolResults
    ChatBox -->|POST| ChatAPI
    ChatBox --> GeeStore
    ChatBox --> FuncStore
    ChatBox --> LayerStore

    Insights --> MapComp
    Insights --> ReportEd
    MapComp --> MapPanels
    MapComp <--> LayerStore
    MapComp <--> ROIStore
    MapComp <--> BtnStore
    MapComp -->|Point/Polygon Query| ExtractAction
    MapComp -->|Tiles & Search| MapsAPI

    KBPage --> RagActions
    ToolResults -->|Open PDF| PdfServeAPI

    ChatAPI --> GeminiMod
    ChatAPI --> ToolsMod
    ToolsMod --> GeeAnalysisAPI
    ToolsMod --> GeeLoadAPI
    ToolsMod --> ScraperAPI
    ToolsMod --> RagActions
    ToolsMod --> GeminiMod

    GeeAnalysisAPI --> FlaskLayer
    GeeAnalysisAPI --> GeeEngine
    GeeLoadAPI --> GeeEngine
    ExtractAction --> GeeEngine
    RagActions --> LocalRag
    PdfServeAPI --> LocalRag

    GeminiMod --> GeminiAPI
    LocalRag --> GeminiAPI
    GeeEngine --> GEEAPI
    MapsAPI --> GMapsAPI
    FlaskLayer --> FlaskSvc
```

---

### 2. Data Models & Zustand Store Relationships

```mermaid
classDiagram
    class ROIGeometry {
        +string id
        +string name
        +any geometry
        +string source
    }

    class MapLayer {
        +string id
        +string name
        +boolean visible
        +string type
        +number layerOpacity
        +Record mapStats
        +UHIMetric[] uhiMetrics
        +string layerFunctionType
        +string roiName
    }

    class GeeOutputItem {
        +string layerName
        +string urlFormat
        +Record mapStats
        +LegendConfig legendConfig
        +UHIMetric[] uhiMetrics
    }

    class FunctionConfig {
        +string functionType
        +string layerName
        +any selectedRoiGeometry
        +Date startDate
        +Date endDate
        +Date startDate2
        +Date endDate2
        +string aggregationMethod
        +LegendConfig legendConfig
    }

    class LegendConfig {
        +string[] labelNames
        +string[] labelNamesStats
        +string[] palette
        +string[] statsPalette
    }

    class StoredDocumentMeta {
        +number id
        +string name
        +string owner
        +number numberOfPages
        +string file_path
        +string folder_id
        +string created_at
    }

    class StoredChunk {
        +number fileId
        +string fileName
        +number pageNumber
        +string pageContent
        +number[] embedding
    }

    MapLayer "1" --> "0..1" GeeOutputItem : shares layerName
    MapLayer "1" --> "0..1" FunctionConfig : shares layerName
    GeeOutputItem "1" --> "1" LegendConfig : contains
    FunctionConfig "1" --> "1" LegendConfig : contains
    FunctionConfig "0..*" --> "0..1" ROIGeometry : uses geometry
    StoredDocumentMeta "1" --> "1..*" StoredChunk : indexed into
```

---

### 3. Multi-Step AI Tool-Calling Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as ChatResponseBox
    participant API as POST /api/chat
    participant Auth as Usage & Permission Mock
    participant Gemini as Gemini Fetch Middleware (gemini.ts)
    participant GAPI as Gemini v1beta API
    participant Tools as tools.ts / GEE / RAG

    User->>UI: Enter prompt (with optional /ROI selection)
    UI->>UI: checkUserUsageInChat() + extractROIGeometry()
    UI->>API: POST { id, messages, selectedRoiGeometryInChat, mapLayersNames }

    par Parallel Pre-Stream Checks
        API->>Auth: getUserRoleAndTier(userId)
        API->>Auth: getUsageForUser(userId)
        API->>Auth: getChatById(id)
    end

    Note over API,Auth: Non-blocking incrementRequestCount, generateTitleFromUserMessage, saveMessages

    API->>Gemini: streamText(gemini-3.5-flash-lite, system, tools, maxSteps=5)
    Gemini->>GAPI: POST :streamGenerateContent?alt=sse
    GAPI-->>Gemini: SSE chunk with functionCall + thoughtSignature
    Gemini->>Gemini: Cache thoughtSignature by toolName + stableArgs
    Gemini-->>API: Pass SSE stream to Vercel AI SDK

    API->>Tools: Execute tool (searchGeeDatasets / requestGeospatialAnalysis / requestRagQuery)
    Tools-->>API: Return JSON result

    Note over API,Gemini: Step 2+ injects cached thoughtSignature into model functionCall part
    API->>Gemini: Next streamText step request
    Gemini->>Gemini: Inject cached thoughtSignature
    Gemini->>GAPI: POST :streamGenerateContent?alt=sse
    GAPI-->>Gemini: Final text response
    Gemini-->>API: Stream tokens to client
    API-->>UI: DataStreamResponse
    UI->>UI: Hydrate messageResults, useGeeOutputStore, useFunctionStore, useMapLayersStore
```

---

### 4. Geospatial Analysis Routing & GEE Execution

```mermaid
flowchart TD
    Start["POST /api/gee/request-geospatial-analysis"] --> ParseBody["Parse functionType, ROI, dates, aggregationMethod, userQuery, cityName"]
    ParseBody --> CheckFlask{"shouldUseFlaskAPI(functionType, userQuery)?"}

    CheckFlask -->|Yes| PingFlask{"validateFlaskAPIAvailability() GET localhost:5000/"}
    PingFlask -->|Healthy| RunFlask["integratedAnalysis() -> OSM / Sentinel / World Bank"]
    RunFlask -->|Success| Return200Flask["Return 200 Flask / Hybrid Result"]
    RunFlask -->|Error| CheckROI
    PingFlask -->|Unavailable| CheckROI

    CheckFlask -->|No| CheckROI{"selectedRoiGeometry present?"}
    CheckROI -->|No| Return400["Return 400: No ROI provided"]
    CheckROI -->|Yes| AuthGEE["geeAuthenticate() via GCP_SERVICE_ACCOUNT_KEY"]

    AuthGEE --> ConvertGeom["convertToEeGeometry(geometry)"]
    ConvertGeom --> SwitchFunc{"Switch functionType"}

    SwitchFunc -->|Urban Heat Island| UHI["Landsat 8/9 ST_B10 Summer + DynamicWorld + GPW -> SUHII, ISA, UHHI"]
    SwitchFunc -->|Land Use / Land Cover| DW["GOOGLE/DYNAMICWORLD/V1 size check -> mode() + frequencyHistogram()"]
    SwitchFunc -->|Land Cover Change| DWC["DynamicWorld P1 vs P2 (prob >= 0.5) -> neq() change raster + stats"]
    SwitchFunc -->|Air Pollution| S5P["Sentinel-5P CO/NO2/CH4/Aerosols -> % change + max hotspot"]
    SwitchFunc -->|Invalid| ThrowErr["Throw Invalid function type"]

    DW -->|size == 0| ErrPre2015["Throw: No Dynamic World imagery (starts 2015-06-27)"]
    DWC -->|size == 0| ErrPre2015

    UHI --> EvalMap["await evaluate(stats) + getMapId(image, vis)"]
    DW --> EvalMap
    DWC --> EvalMap
    S5P --> EvalMap

    EvalMap --> Return200["Return 200 { urlFormat, geojson, legendConfig, mapStats, uhiMetrics? }"]
    ErrPre2015 --> Return404["Return 404 { result: error.message } -> surfaced by tools.ts"]
    ThrowErr --> Return404
```

---

### 5. Interactive Map ROI & Point/Polygon Query Flow

```mermaid
flowchart TD
    subgraph ROISources["ROI Creation & Import"]
        DrawROI["Draw Polygon on Map (useRoiDrawing)"]
        DropFile["Drag & Drop .geojson or .zip Shapefile (dragAndDropFileAnalyzer)"]
        ArcGIS["Esri ArcGIS Portal Popup (BroadcastChannel esriChannel)"]

        DrawROI --> CalcArea["calculateGeometryArea() via Turf"]
        DropFile --> Reproject["shpjs + reproject to EPSG:4326 + booleanValid()"]
        ArcGIS --> AddROIStore
        CalcArea --> AddROIStore["useROIStore.addRoiGeometry() + useMapLayersStore.addMapLayer()"]
        Reproject --> AddROIStore
        AddROIStore --> RenderROI["addRoiLayerToMap() on MapLibre"]
    end

    subgraph MapQuery["Interactive Raster Querying (useQueryDrawing)"]
        SelectMode["User selects draw_point or draw_polygon in MapCustomControls"]
        SelectMode --> CaptureGeom["Capture Point lngLat or Polygon draw.create"]
        CaptureGeom --> ConfigLookup["Lookup active selectedRasterLayer in useFunctionStore"]
        ConfigLookup --> Intersect{"turf.booleanIntersects(queryGeom, selectedRoiGeometry)?"}

        Intersect -->|False| ToastErr["Show Toast: Selected area is outside boundary"]
        Intersect -->|True| CallGEE["Server Action: extractValuesFromGeeMap()"]

        CallGEE --> AddFeature["addDrawnLayerToMap() (query_UUID) + useDrawnFeatureOnMapStore"]
        AddFeature --> OpenPanels["Open MapChartPanel (ChartQueryDisplay + ChartTimeseriesQueryDisplay)"]
        AddFeature --> UpdateTable["Populate AttributeTable (TanStack Table + Virtual + Rnd)"]
    end
```

---

### 6. Local Knowledge Base & Gemini RAG Pipeline

```mermaid
flowchart LR
    subgraph Indexing["PDF Ingestion Flow (/knowledge-base)"]
        Upload["Upload PDF in FileUploadModal"] --> Action["processAndUploadDocumentFile()"]
        Action --> SaveBin["Save raw PDF to .local-rag/files/"]
        SaveBin --> Extract["WebPDFLoader(splitPages=true)"]
        Extract --> Split["RecursiveCharacterTextSplitter (800 chars, 80 overlap)"]
        Split --> EmbedDocs["gemini-embedding-001 embedDocuments()"]
        EmbedDocs --> Persist["Write .local-rag/chunks.json & documents.json"]
    end

    subgraph Retrieval["Chat Query & Citation Flow"]
        Ask["User asks policy/doc question"] --> ToolCall["Gemini invokes requestRagQuery"]
        ToolCall --> EmbedQ["gemini-embedding-001 embedQuery()"]
        EmbedQ --> Cosine["Cosine similarity rank (top 5, score > 0.25)"]
        Cosine --> ReturnChunks["Return RawMatch[] with fileName & pageNumber"]
        ReturnChunks --> Answer["Gemini synthesizes cited answer"]
        ReturnChunks --> Badges["transformMetadataToCitations() -> CitationBadge"]
        Badges -->|Click Page X| Viewer["DocumentViewer iframe -> GET /api/knowledge-base/file#page=X"]
    end
```

---

### 7. Insights Viewer State Machine

```mermaid
stateDiagram-v2
    [*] --> ChatIdle: Initial Session (UUID)
    ChatIdle --> ROIDrawing: Click Select ROI on Map
    ROIDrawing --> ChatIdle: Escape / Cancel
    ROIDrawing --> ChatReady: Finalize Named ROI

    ChatIdle --> StreamingResponse: Submit Prompt
    ChatReady --> StreamingResponse: Submit Prompt with /ROI

    StreamingResponse --> AnalysisReady: Tool returns urlFormat + mapStats
    StreamingResponse --> ReportViewing: draftReport returns Markdown
    StreamingResponse --> ChatReady: Text or RAG citation response

    AnalysisReady --> MapViewing: Click Display on Map / Insights Icon
    ReportViewing --> BlockNoteEditing: Render Markdown in TextEditor

    MapViewing --> LayerManagement: Open MapLayersPanel (DnD / Color / Opacity / Legend)
    MapViewing --> QueryingMap: Select Point or Polygon Query Tool
    QueryingMap --> ChartAndTableView: GEE extracts values -> MapChartPanel + AttributeTable
    ChartAndTableView --> MapViewing: Close panel / reset draw mode
```

---

## Additional Documentation & Rendered Diagrams

- [PROJECT_DOCUMENTATION.md](./PROJECT_DOCUMENTATION.md) — Deep module-by-module engineering reference
- [HLD_DIAGRAMS.md](./HLD_DIAGRAMS.md) — High-Level Design architecture diagrams
- [LLD_AND_FLOWCHARTS.md](./LLD_AND_FLOWCHARTS.md) — Low-Level Design & detailed system flowcharts
- [docs/FLASK_API_INTEGRATION.md](./docs/FLASK_API_INTEGRATION.md) — Optional Flask Urban Planning API integration guide

### Rendered PNG Architecture & Flow Diagrams (`docs/diagrams/`)

| Diagram | Preview |
|---|---|
| 1. Low-Level Module Architecture | ![LLD Module Architecture](./docs/diagrams/01_lld_module_architecture.png) |
| 2. Data Models & Store Relationships | ![Data Models Class Diagram](./docs/diagrams/02_lld_data_models_class_diagram.png) |
| 3. Multi-Step AI Tool-Calling Sequence | ![AI Chat Multi-Step Sequence](./docs/diagrams/03_ai_chat_multistep_sequence.png) |
| 4. Geospatial Analysis Routing & GEE Flow | ![Geospatial GEE & Flask Flowchart](./docs/diagrams/04_geospatial_gee_flask_flowchart.png) |
| 5. Interactive Map ROI & Query Flow | ![Map ROI and Query Flowchart](./docs/diagrams/05_map_roi_and_query_flowchart.png) |
| 6. Local Knowledge Base & Gemini RAG | ![Local RAG Pipeline Flowchart](./docs/diagrams/06_local_rag_pipeline_flowchart.png) |
| 7. Insights Viewer State Machine | ![Insights Viewer State Machine](./docs/diagrams/07_insights_viewer_state_machine.png) |

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure `.env.local`

Create `.env.local` in the project root:

```env
BASE_URL=http://localhost:3000

# Google Gemini API (https://aistudio.google.com/apikey)
GEMINI_API_KEY=your_gemini_api_key
GOOGLE_GENERATIVE_AI_API_KEY=your_gemini_api_key
# Optional overrides:
# GEMINI_MODEL=gemini-3.5-flash-lite
# GEMINI_FAST_MODEL=gemini-3.5-flash-lite
# GEMINI_EMBEDDING_MODEL=gemini-embedding-001

# Google Earth Engine Service Account JSON (single-line)
# Requires Earth Engine project registration + Earth Engine Resource Writer + Service Usage Consumer roles
GCP_SERVICE_ACCOUNT_KEY='{"type":"service_account","project_id":"...","private_key":"...","client_email":"..."}'

# Google Maps Platform (Maps JS, Places, Geocoding)
# Leave blank to automatically fall back to OpenStreetMap, Esri World Imagery, and Nominatim
GOOGLE_MAPS_API_KEY=
```

### 3. Run the Development Server

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## Sample Prompts & RAG Testing

A ready-to-use 3-page sample PDF is included at [`sample-rag-docs/GeoVision_Urban_Climate_Policy_Brief_2026.pdf`](./sample-rag-docs/GeoVision_Urban_Climate_Policy_Brief_2026.pdf).

1. Go to **Knowledge Base** (`/knowledge-base`) -> **Add Document** -> upload `GeoVision_Urban_Climate_Policy_Brief_2026.pdf`.
2. Return to chat, draw/drop an ROI (e.g. `/a1`), and test prompts such as:
   - **RAG:** *"According to our uploaded Urban Climate Policy Brief, what are the three SUHII action tiers and what triggers Tier 3?"*
   - **LULC (2015-06-27+):** *"Run a Land Use/Land Cover map for /a1 from 2023-06-01 to 2023-08-31."*
   - **Change Detection (2015-06-27+):** *"Detect land cover changes in /a1 between summer 2018 and summer 2024."*
   - **Urban Heat Island:** *"Analyze the Urban Heat Island (UHI) effect for /a1 from 2020-01-01 to 2024-12-31 using Max aggregation."*
   - **Pre-2015 MODIS Dataset:** *"Search Google Earth Engine for MODIS MCD12Q1 land cover data, check its visualization parameters, and load it for /a1 from 2005-01-01 to 2006-01-01."*
   - **Combined + Report:** *"Run a Land Use/Land Cover map for /a1 in 2024, check if it meets the 22% tree canopy target in our policy brief, and draft a formal report."*

---

## Known Considerations

- Google Earth Engine requires registering your GCP project (`https://console.cloud.google.com/earth-engine/configuration`) and enabling the Google Earth Engine API.
- Built-in `Land Use/Land Cover Maps` and `Land Use/Land Cover Change Maps` rely on `GOOGLE/DYNAMICWORLD/V1`, whose coverage starts on `2015-06-27`. For earlier years, ask the assistant to search and load `MODIS/061/MCD12Q1` via `requestLoadingGeospatialData`.
- Chat history persistence is currently mocked in local mode (`lib/database/chat/queries.ts`).
