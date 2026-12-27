# GeoVision — High-Level Design (HLD) Diagrams

> **System:** GeoVision (`chat2geo` `v0.6.4-alpha`)  
> **Scope:** System context, container/deployment topology, functional domain boundaries, macro request flows, and security/secret boundaries.

---

## 1. System Context Diagram

```mermaid
flowchart LR
    User["Geospatial Analyst / Urban Planner"]

    GeoVision["GeoVision Web Platform (Next.js 15 + MapLibre GL)"]

    Gemini["Google Gemini API (Chat, Tool Calling, Embeddings)"]
    GEE["Google Earth Engine (Satellite Imagery & Compute)"]
    GMaps["Google Maps Platform (Basemaps, Geocoding, Places)"]
    OpenFallback["OpenStreetMap / Esri / Nominatim (Fallback Tiles & Geocode)"]
    Flask["Optional Flask Urban Planning API (OSM, Sentinel STAC, World Bank)"]
    ArcGIS["Esri ArcGIS Online (Optional OAuth Vector Import)"]
    Mailgun["Mailgun API (Optional Feedback Delivery)"]

    User -->|"Natural language prompts, ROIs, PDFs"| GeoVision
    GeoVision -->|"Interactive maps, ECharts, citations, reports"| User

    GeoVision <-->|"Streaming LLM & embeddings"| Gemini
    GeoVision <-->|"Tile URLs, histograms, LST, S5P"| GEE
    GeoVision <-->|"Tiles, places, geocode"| GMaps
    GeoVision -.->|"Fallback if Maps key unset"| OpenFallback
    GeoVision <-.->|"Urban intelligence if :5000 active"| Flask
    GeoVision <-.->|"Feature Services import"| ArcGIS
    GeoVision -.->|"Feedback emails"| Mailgun
```

---

## 2. Container & Deployment Architecture

```mermaid
flowchart TD
    subgraph Browser["Client Browser (React 19 SPA)"]
        ChatClient["Chat & Tool UI (Vercel AI useChat)"]
        MapClient["Interactive GIS Viewer (MapLibre GL + Draw + Turf)"]
        ChartClient["Analytics & Grid (ECharts + TanStack Table)"]
        EditorClient["Report Editor (BlockNote)"]
        ClientState["In-Memory & Persisted State (Zustand Stores)"]
    end

    subgraph Server["Next.js 15 Full-Stack Server (localhost:3000)"]
        Router["App Router Pages & Middleware (Pass-through Local Mode)"]
        APIRoutes["API Route Handlers (/api/chat, /api/gee/*, /api/services/*)"]
        ServerActions["Next.js Server Actions (RAG, Docs, GEE Extract, Profile)"]
        LocalFS["Local Storage (.local-rag/ PDFs, Chunks, Embeddings)"]
    end

    subgraph Cloud["External Services"]
        GeminiCloud["Gemini v1beta (gemini-3.5-flash-lite, gemini-embedding-001)"]
        GEECloud["Google Earth Engine (Landsat 8/9, DynamicWorld V1, Sentinel-5P)"]
        MapsCloud["Google Maps / Fallback Tile & Geocode Services"]
        FlaskNode["Optional Local Python Flask Service (localhost:5000)"]
    end

    ChatClient <--> ClientState
    MapClient <--> ClientState
    ChartClient <--> ClientState
    EditorClient <--> ClientState

    ChatClient <-->|"HTTP SSE Stream"| APIRoutes
    MapClient <-->|"Tile Proxies & Geocode"| APIRoutes
    MapClient <-->|"Point/Polygon Queries"| ServerActions
    Router --> ServerActions

    APIRoutes --> GeminiCloud
    APIRoutes --> GEECloud
    APIRoutes --> MapsCloud
    APIRoutes -.-> FlaskNode
    ServerActions --> GEECloud
    ServerActions <--> LocalFS
    LocalFS <--> GeminiCloud
```

---

## 3. Functional Domain Architecture

```mermaid
flowchart LR
    Platform["GeoVision Core Platform"]

    subgraph D1["1. Conversational AI"]
        AI1["Natural Language Intent & Tool Routing"]
        AI2["Multi-Step Tool Execution & Thought Signatures"]
        AI3["GEE Catalog Search & Doc Scraping"]
    end

    subgraph D2["2. Geospatial Compute"]
        G1["Urban Heat Island (SUHII, ISA, UHHI)"]
        G2["Land Cover & Bi-Temporal Change"]
        G3["Air Pollution (Sentinel-5P)"]
        G4["Arbitrary GEE Dataset Loader"]
    end

    subgraph D3["3. Interactive GIS Workspace"]
        M1["ROI Drawing, GeoJSON & Shapefile Import"]
        M2["Layer Stack, Legends & Color Styling"]
        M3["Point/Polygon Raster Value Extraction"]
    end

    subgraph D4["4. Knowledge Base & RAG"]
        R1["PDF Ingestion & Page Chunking"]
        R2["Vector Similarity Search"]
        R3["Page-Level Citations & PDF Viewer"]
    end

    subgraph D5["5. Visualization & Reporting"]
        V1["ECharts Statistical & Time-Series Dashboards"]
        V2["Virtualized Attribute Table"]
        V3["Markdown-to-BlockNote Report Drafting"]
    end

    Platform --> D1
    Platform --> D2
    Platform --> D3
    Platform --> D4
    Platform --> D5
```

---

## 4. Macro End-to-End Execution Flow

```mermaid
sequenceDiagram
    actor User
    participant Client as Browser Workspace
    participant Next as Next.js Server
    participant Flask as Flask API (Optional)
    participant GEE as Google Earth Engine
    participant LLM as Gemini API

    User->>Client: Define ROI & submit prompt
    Client->>Next: Send chat message + ROI geometry
    Next->>LLM: Stream reasoning with geospatial/RAG tools
    LLM-->>Next: Select analysis or RAG tool

    alt Urban Intelligence Request & Flask Healthy
        Next->>Flask: Request OSM / Sentinel / World Bank metrics
        Flask-->>Next: Return urban metrics & insights
    else Standard Geospatial Analysis or Fallback
        Next->>GEE: Authenticate SA & compute raster + stats
        GEE-->>Next: Return XYZ tile URL, legend & mapStats
    else Knowledge Base Query
        Next->>LLM: Embed query & retrieve matching PDF pages
    end

    Next-->>Client: Stream final answer + structured tool results
    Client-->>User: Render map layer, ECharts, citations, or BlockNote report
```

---

## 5. Security, Credential Isolation & Local-Mode Boundary

```mermaid
flowchart TD
    subgraph PublicClient["Untrusted Client Boundary (Browser)"]
        UI["Next.js Pages & Client Components"]
        LocalProfile["Mock Session Profile (local-user-id / ADMIN / Enterprise)"]
    end

    subgraph TrustedServer["Trusted Server Boundary (.env.local Isolated)"]
        MW["middleware.ts (Auth Disabled for Local Mode)"]
        Quota["lib/auth.ts PERMISSION_MATRIX (maxArea, maxRequests, maxDocs)"]
        GeminiKey["GEMINI_API_KEY (Never exposed to browser)"]
        GCPKey["GCP_SERVICE_ACCOUNT_KEY (OAuth JWT on server only)"]
        MapsProxy["GOOGLE_MAPS_API_KEY (Tile & Geocode server proxies)"]
        PlacesEndpoint["/api/services/google-maps/places (Passes Places JS URL to browser)"]
    end

    UI <--> MW
    MW --> LocalProfile
    LocalProfile --> Quota
    UI -->|"Proxied tile/geocode/chat calls"| TrustedServer
    TrustedServer -->|"Server-to-Server Auth"| GeminiKey
    TrustedServer -->|"Server-to-Server JWT"| GCPKey
    TrustedServer -->|"Server-to-Server Key"| MapsProxy
    PlacesEndpoint -.->|"Browser JS SDK key (restrict by HTTP referrer in GCP)"| UI
```
