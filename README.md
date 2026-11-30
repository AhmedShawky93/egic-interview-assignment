# EGIC — Web Developer Technical Assessment

Full-stack web application implementing **Task 1 (Cars & Products)**, **Task 2 (Egyptian National ID Reader)**, the **EGIC Service Locations Map**, and **Task 3 (Generic AI Reporting Automation Tool)**, built with **React 19 + TypeScript (Vite)** and **ASP.NET Core (.NET 8) Web API + Entity Framework Core + SQL Server + Hangfire**.

---

## Setup in 5 Steps

1. **Prerequisites**: Install [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0), SQL Server LocalDB (`(localdb)\MSSQLLocalDB`), and [Node.js 20+](https://nodejs.org/).
2. **Environment File**: Copy `.env.example` to `.env` in the repository root and optionally fill in `SMTP_*` (e.g. Mailtrap sandbox) and `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
3. **Start Backend & Hangfire Scheduler** (auto-migrates DB and seeds initial data on `http://localhost:5080`):
   ```bash
   cd backend && dotnet run --project src/EgicAssignment.Api
   ```
4. **Start Frontend** (opens on `http://localhost:5173` and proxies `/api` to `:5080`):
   ```bash
   cd frontend && npm install && npm run dev
   ```
5. **Run Tests** (optional verification):
   ```bash
   cd backend && dotnet test
   cd ../frontend && npm run test -- --run
   ```

---

## Stack Chosen & Why

- **Backend — ASP.NET Core (.NET 8) + EF Core 8 + SQL Server**: Strong static typing, built-in `DataAnnotations` validation, reliable `decimal(18,2)` financial precision, and clean separation across `Core`, `Infrastructure`, `Api`, and `Tests`.
- **Scheduler — Hangfire (`Hangfire.SqlServer`)**: Persists one-time (`once`) and recurring (`daily`, `weekly`, timezone-aware) background report jobs directly in SQL Server so schedules run when no browser is open and survive server restarts.
- **Multi-Source Query Engine — `Microsoft.Data.SqlClient` + `Microsoft.Data.Sqlite`**: Connects to SQL Server, SQLite `.db`/`.sqlite` files, and CSV folders (loaded dynamically into an in-memory read-only SQLite engine with automatic type inference) via configuration only.
- **Exports — `QuestPDF` + `ClosedXML` + UTF-8 CSV**: Server-side generation of PDF, Excel (`.xlsx`), and CSV reports so identical files are produced for both browser downloads and background scheduled emails.
- **Frontend — React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + `@dnd-kit/core`**: Fast optimistic UI updates for inline editing, accessible pointer/touch drag-and-drop, and bilingual (`AR` RTL / `EN` LTR) support.

---

## How Each Module Works

### 1. Cars & Products (Tab 1)
- Register vehicles with an interactive Egyptian license plate builder (`EGYPT | مصر`), drag parts from the SQL-backed bilingual catalog (or custom builder) onto any car, and edit `Quantity` and `Unit Price` inline with instant optimistic recalculation of line subtotals, car totals, and fleet total.

### 2. How the Egyptian National ID Reader Works & Privacy Statement (Tab 2)
- **How it reads the card**: Uploaded images (`JPEG`, `PNG`, `WEBP` up to 10 MB) are normalized on an HTML5 `<canvas>`, split into targeted Regions of Interest (upper-right Arabic name strip and lower-right 14-digit strip), enhanced with grayscale contrast and Bradley integral-image adaptive thresholding, and recognized in a Web Worker using self-hosted `tesseract.js` WebAssembly (`public/tesseract/`) plus local `ara`, `ara_number`, and `ara_number_id` models (`public/tessdata/`).
- **14-Digit Parsing**: Both `EgyptianNationalIdParser.cs` and `nationalIdParser.ts` normalize Eastern Arabic numerals (`٠-٩`) and decode `C YY MM DD GG SSS G Z` (century, calendar-validated birth date, exact age, Civil Registry governorate, and gender from the 13th digit).
- **Privacy & External Services Disclosure**:
  - **Zero external data transfer**: No ID card image, OCR text, or 14-digit National ID number is ever sent to any cloud OCR or external AI API.
  - **Zero storage / zero logging**: Neither the uploaded card image nor the National ID number is stored in the database, `localStorage`, or server logs (kept strictly in ephemeral browser memory until cleared or refreshed). A synthetic sample card is provided at `sample-data/sample_egyptian_id_card.png`.

### 3. EGIC Customer Service & Trader Locations Map (Tab 3)
- Synchronized two-way `Leaflet` + OpenStreetMap directory of 14 seeded EGIC trader locations (`SAL_CODE`, `SHOP_NAME`, `LATITUDE`, `LONGITUDE`) with search and coordinate/Google Maps URL extraction.

### 4. Generic AI Reporting Automation Tool & Scheduler (Tab 4)
- **Config-Only Data Sources**: Configured in `backend/src/EgicAssignment.Api/appsettings.json` under `ReportDataSources` (or via a hot-reloaded `datasources.json` file with **no code change or rebuild**). Ships with:
  1. `cars_db` (`sqlserver` -> Task 1 Cars & Products tables)
  2. `orders_demo` (`csv` -> `sample-data/orders_csv/customers.csv` & `orders.csv`)
  - *Connecting a new SQLite or CSV dataset at the live review*: Add an entry to `ReportDataSources` in `appsettings.json` (or `datasources.json`) with `"Type": "sqlite"` or `"Type": "csv"` and `"Connection": "path/to/file_or_folder"`.
- **Validation & Safety**: Strips markdown ````json` fences, validates schema/tables/columns/parameter types, enforces single read-only `SELECT` queries (rejecting DML/DDL, comments, and multi-statements), binds all `:param` values via `DbParameter`, enforces row limits and command timeouts, and provides a **"Copy error for AI"** button.
- **How the Scheduler & Email Work**: Hangfire runs embedded inside the ASP.NET Core host (`AddHangfireServer`) backed by SQL Server storage. Creating a schedule stores the report definition snapshot, parameter values, and active filters, and registers a background/recurring Hangfire job. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, and `SMTP_PASSWORD` in `.env` (e.g. Mailtrap sandbox) and click **"Send test email now"** on any schedule to verify immediate delivery and inspect the **Run History Log**.
- **Documented Contract Extensions**:
  - `filters[].valueTo` (optional): Upper bound when `operator` is `"between"` (array `[min, max]` in `value` is also supported).
  - `chart` (optional): `{ "labelColumn": "car", "valueColumn": "subtotal", "function": "sum" }` to pre-select default columns for the interactive report bar chart.

---

## AI Disclosure & Seed Data

- **AI Disclosure**: AI tools (Google Antigravity assistant & Gemini) were used during development and for generating sample report definitions. Runtime AI report summaries (`output.aiSummary: true`) call the Gemini API when `GEMINI_API_KEY` is configured in `.env`, and otherwise fall back to a local runtime statistical summarizer (labelled `AI-generated`). Full prompt template, 3 sample prompts, returned JSON definitions, and manual edit notes are documented in **[AI_USAGE_NOTE.md](AI_USAGE_NOTE.md)**.
- **Seed Data Files**:
  - SQL Server seed script: [`seed/seed_data.sql`](seed/seed_data.sql) (also auto-seeded on startup by `DbInitializer.cs`)
  - Second CSV dataset: [`sample-data/orders_csv/`](sample-data/orders_csv/)
  - Sample Report Definitions: [`sample-data/sample_reports/`](sample-data/sample_reports/)
  - Synthetic Sample ID Card: [`sample-data/sample_egyptian_id_card.png`](sample-data/sample_egyptian_id_card.png)

---

## Known Limitations
1. ** Tilted / Low-Light ID Photos**: Because National ID OCR runs 100% locally via Tesseract WASM without cloud vision APIs, heavily rotated (>15°) or blurry camera photos may require manual verification of a misread digit in the editable field.
2. **SQL Dialect Differences Across Engines**: Date/string SQL functions differ between T-SQL (`sqlserver`) and SQLite (`sqlite` / `csv`), which is why the generated Prompt Template explicitly declares the target source's SQL dialect.
3. **PDF RTL Shaping**: Server-side PDF export uses standard system fonts via QuestPDF, which is optimized for English/ASCII and basic text tables; complex Arabic ligatures render best on screen, CSV, and Excel exports.
