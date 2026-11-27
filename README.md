# EGIC Web Developer Assignment

Full-stack web application built with **React + TypeScript (Vite)** and **ASP.NET Core (.NET 8) Web API + Entity Framework Core + SQL Server**.

## Tech Stack

### Frontend (`frontend/`)
- React 19, TypeScript, Vite
- Zustand (`persist` middleware + optimistic state updates)
- Axios (`src/api/client.ts`)
- Tailwind CSS v4, Lucide Icons, local `Cairo` & `JetBrains Mono` fonts
- `@dnd-kit/core` for drag and drop
- `tesseract.js` with local WASM core (`public/tesseract/`) and Arabic / Egyptian ID models (`public/tessdata/`)
- `leaflet` + `react-leaflet` with OpenStreetMap tiles (no API key needed)
- Vitest

### Backend (`backend/`)
- `.NET 8` ASP.NET Core Web API
- Entity Framework Core 8 + SQL Server (`(localdb)\MSSQLLocalDB`)
- Solution structure:
  - `EgicAssignment.Core`: Entities, DTOs, interfaces, `EgyptianNationalIdParser`, `MapCoordinateExtractor`
  - `EgicAssignment.Infrastructure`: `AppDbContext`, EF Core Migrations, `DbInitializer`, services
  - `EgicAssignment.Api`: REST controllers, Swagger, CORS, DI setup
  - `EgicAssignment.Tests`: xUnit unit tests

## Features

### 1. Cars & Products
- Manage vehicles with an Egyptian license plate input (`EGYPT | مصر`) supporting dynamic letter and digit slots.
- Expand any vehicle to view its products table (`Product Name | Quantity | Unit Price | Subtotal`).
- Drag products from the database-backed bilingual quick catalog (or add custom products) and drop them onto any vehicle.
- Edit quantity and unit price inline with live recalculation of product subtotals, car totals, and overall fleet total.

### 2. Egyptian National ID Reader
- Upload JPEG, PNG, or WEBP images (up to 10 MB) with file validation.
- Local Canvas preprocessing and Tesseract OCR to extract the holder's Arabic name and 14-digit National ID.
- Validates and decodes the 14-digit Egyptian National ID (`C YY MM DD GG SSS G Z`):
  - Digit `1` (`C`): Century (`2` = 1900-1999, `3` = 2000-2099)
  - Digits `2-7` (`YYMMDD`): Birth date and calculated age
  - Digits `8-9` (`GG`): Governorate code (`01` Cairo, `02` Alexandria, `13` Sharqia, ..., `88` Born Abroad)
  - Digits `10-13` (`SSSG`): Serial number; 13th digit (`G`) indicates gender (odd = Male, even = Female)
  - Digit `14` (`Z`): Check digit

### 3. EGIC Customer Service & Trader Locations Map
- Seeds all 14 EGIC trader locations (`SAL_CODE`, `SHOP_NAME`, `LATITUDE`, `LONGITUDE`) into SQL Server on startup.
- Interactive Leaflet + OpenStreetMap view synchronized two ways with the side directory:
  - Clicking an item in the list flies the map to its marker and opens the popup.
  - Clicking a marker highlights and scrolls to its entry in the side list.
- Search by Arabic trader name or `SAL_CODE`, and add new locations via coordinates, map click, or Google Maps URL.

## Getting Started

### Prerequisites
- .NET 8 SDK
- SQL Server LocalDB (`(localdb)\MSSQLLocalDB`)
- Node.js 20+ and npm

No external API keys are required.

### 1. Backend
```bash
cd backend
dotnet restore
dotnet run --project src/EgicAssignment.Api
```
- Runs on `http://localhost:5080` (Swagger UI: `http://localhost:5080/swagger`).
- EF Core migrations and seed data run automatically on startup. To use another SQL Server instance, update `ConnectionStrings:DefaultConnection` in `backend/src/EgicAssignment.Api/appsettings.json`.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
- Open `http://localhost:5173`. Vite proxies `/api` requests to `http://localhost:5080`.

### 3. Tests & Build
```bash
cd backend
dotnet test

cd ../frontend
npm run test -- --run
npm run build
```
