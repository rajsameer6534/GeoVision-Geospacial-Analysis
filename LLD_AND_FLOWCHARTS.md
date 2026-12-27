# GeoVision — Low-Level Design (LLD) & System Flowcharts

> **Codebase:** `e:\BirdsEye\GeoVision` (`chat2geo` `v0.6.4-alpha`)  
> **Scope:** Accurate low-level component architecture, class/store models, AI tool-calling sequences, GEE & Flask routing, interactive map query pipelines, and local Gemini RAG workflows.

---

## 1. High-Level & Low-Level Module Architecture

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
        UserStore["useUserStore (role, maxRequests, maxDocs, maxArea)"]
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

## 2. Low-Level Data Models & Zustand Store Relationships (`classDiagram`)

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

    class ToolCallingMessageResults {
        +GeospatialAnalysisResult geospatialAnalysis
        +any geospatialData
        +Source[] citationSources
        +string draftedReport
        +string toolCallTitle
        +string reportFileName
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

## 3. End-to-End AI Chat & Multi-Step Tool Calling Sequence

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

    Note over API,Auth: Fire-and-forget incrementRequestCount, generateTitleFromUserMessage, saveMessages

    API->>Gemini: streamText(gemini-3.5-flash-lite, system, tools, maxSteps=5)
    Gemini->>GAPI: POST :streamGenerateContent?alt=sse
    GAPI-->>Gemini: SSE chunk with functionCall + thoughtSignature
    Gemini->>Gemini: Cache thoughtSignature by toolName + stableArgs
    Gemini-->>API: Pass SSE stream to Vercel AI SDK

    API->>Tools: Execute tool (e.g. searchGeeDatasets / requestGeospatialAnalysis / requestRagQuery)
    Tools-->>API: Return JSON result

    Note over API,Gemini: Next step in maxSteps=5 sends model functionCall + tool functionResponse
    API->>Gemini: Second streamText step request
    Gemini->>Gemini: Inject cached thoughtSignature into model functionCall part
    Gemini->>GAPI: POST :streamGenerateContent?alt=sse
    GAPI-->>Gemini: Final text response (or next tool call)
    Gemini-->>API: Stream tokens to client
    API-->>UI: DataStreamResponse
    UI->>UI: Populate messageResults, useGeeOutputStore, useFunctionStore, useMapLayersStore
```

---

## 4. Geospatial Analysis Routing & GEE Execution Flowchart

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

## 5. Interactive Map ROI & Point/Polygon Query Flowchart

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

## 6. Local Knowledge Base & Gemini RAG Pipeline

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

## 7. Client Insights Viewer State Machine (`stateDiagram-v2`)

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
