# PARAKH — API Specification

## Executive Overview
This document defines the RESTful API endpoints for the PARAKH FastAPI Modular Backend.

- **Base URL:** `/api/v1`
- **Content-Type:** `application/json` (unless `multipart/form-data`)

---

## Endpoint Summary Table

| Method | Endpoint Path | Purpose | Request Type | Response Type | Scope Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/analyze/quality-check` | Image quality validation (blur, lighting, framing) | `multipart/form-data` | `QualityAuditResponse` | Confirmed Scope |
| `POST` | `/analyze/ai-analysis` | Execute Phase 7 AI analysis on extracted product payload | `application/json` | `AnalysisReport` | Confirmed Scope (Phase 7) |
| `POST` | `/analyze/run` | Execute complete analysis pipeline (OCR -> Extraction -> RAG -> AI) | `multipart/form-data` | `TransparencyReport` | Confirmed Scope |
| `POST` | `/reports` | Save verified AI transparency report & history summary | `application/json` | `SaveReportResponse` | Confirmed Scope (Phase 8) |
| `GET` | `/reports/{report_id}` | Fetch existing transparency report by ID | None | `TransparencyReport` | Confirmed Scope (Phase 8) |
| `GET` | `/reports` | Fetch user's analysis history list | Query Params | `HistoryListResponse` | Confirmed Scope (Phase 8) |
| `GET` | `/history` | Fetch user's analysis history list (alias) | Query Params | `HistoryListResponse` | Confirmed Scope (Phase 8) |
| `DELETE`| `/reports/{report_id}` | Delete report & associated history record | None | `{ success: true }` | Confirmed Scope (Phase 8) |
| `DELETE`| `/history/{history_id}` | Remove item from analysis history (alias) | None | `{ success: true }` | Confirmed Scope (Phase 8) |
| `GET` | `/products/search` | Search product database by name or optional barcode | Query Params | `ProductSearchResult` | Optional / Future-Ready |

---

## Key Endpoint Schemas

### 1. `POST /analyze/quality-check`
Runs OpenCV image quality verification before full backend processing.

#### Response (`200 OK`)
```json
{
  "passed": true,
  "quality_score": 92,
  "metrics": {
    "text_clarity": { "status": "PASSED", "laplacian_score": 184.2 },
    "lighting_contrast": { "status": "PASSED", "mean_brightness": 128.5 },
    "label_framing": { "status": "PASSED", "bounding_box_detected": true }
  },
  "temp_image_id": "TMP-IMG-882910"
}
```

---

### 2. `POST /analyze/run`
Executes complete product analysis pipeline:
1. OCR Text Extraction
2. Category-Aware Product & Ingredient Extraction
3. Product DB & Canonical Lookup
4. RAG Evidence Retrieval
5. AI Analysis (Product Info + Evidence + User Preferences)
6. Report & History Persistence

#### Response (`200 OK`)
Returns complete JSON Transparency Report matching `AI_ANALYSIS_SPEC.md`.

---

### 2a. `POST /analyze/ai-analysis` (Phase 7)
Executes AI Analysis on pre-extracted product payload, user preferences, and RAG evidence:
1. Normalizes extraction payload & deduplicates ingredients
2. Normalizes user preference profile & performs deterministic avoidance matching
3. Performs Phase 6 RAG evidence retrieval per ingredient
4. Injects structured context into Google Gemini (`gemini-1.5-flash`)
5. Verifies citations against backend knowledge base records & rejects fake IDs
6. Computes explainable confidence score

#### Request Body (`application/json`)
```json
{
  "extraction": {
    "product": { "name": "AquaGlow Moisturizer", "brand": "DermaLab", "category": "skincare" },
    "ingredients": [
      { "name": "Glycerin", "confidence": 90 },
      { "name": "Phenoxyethanol", "confidence": 85 }
    ],
    "extractionMetadata": { "ocrConfidence": 88, "extractionConfidenceScore": 85 }
  },
  "preferences": {
    "activeTags": ["Fragrance-Free"],
    "sensitivities": [],
    "dietary_preferences": []
  },
  "userId": "optional-user-id"
}
```

#### Response (`200 OK`)
```json
{
  "success": true,
  "analysis": {
    "product_summary": { ... },
    "confidence_score": 86,
    "summary": "...",
    "ingredient_breakdown": { ... },
    "personalized_insights": [ ... ],
    "evidence_citations": [ ... ],
    "uncertainty_declaration": "...",
    "disclaimer": "..."
  },
  "metadata": {
    "model": "gemini-1.5-flash",
    "evidenceCount": 1,
    "retrievedChunksCount": 3,
    "executionTimeMs": 1420
  }
}
```

---

### 3. `POST /reports` (Phase 8)
Saves a verified AI transparency report and its corresponding history summary to MongoDB.

#### Request Body (`application/json`)
```json
{
  "report": {
    "report_id": "REP-1700000000-ABCDEF",
    "product_name": "DermaGlow Hydra Gel",
    "brand": "DermaLab India",
    "category": "skincare",
    "confidence_score": 88,
    "analysis_quality_indicator": {
      "score": 88,
      "label": "High Analysis Completeness",
      "description": "Indicates analysis completeness and verification coverage."
    },
    "summary": "...",
    "ingredient_breakdown": {
      "all_ingredients": [ ... ]
    },
    "personalized_insights": [ ... ],
    "evidence_citations": [ ... ]
  },
  "preferencesSnapshot": { "activeTags": ["Fragrance-Free"] },
  "imageUrl": null
}
```

#### Response (`201 Created` or `200 OK` for duplicate)
```json
{
  "success": true,
  "report_id": "REP-1700000000-ABCDEF",
  "isDuplicate": false,
  "message": "Report saved successfully.",
  "data": { ... }
}
```

---

### 4. `GET /reports/{id}` (Phase 8)
Retrieves a single saved transparency report by its unique ID. Ownership validation enforced.

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "report_id": "REP-1700000000-ABCDEF",
    "product_summary": { ... },
    "analysis_quality_indicator": { ... },
    "summary": "...",
    "ingredient_breakdown": { ... },
    "personalized_insights": [ ... ],
    "evidence_citations": [ ... ]
  }
}
```

---

### 5. `GET /history` & `GET /reports` (Phase 8)
Retrieves analysis history summary cards for the user with optional search, category filter, and sorting.

- Query Params:
  - `category`: `all` | `skincare` | `food` | `supplements`
  - `search`: string matching product name or brand
  - `sortBy`: `newest` | `oldest` | `az` | `conf`

#### Response (`200 OK`)
```json
{
  "success": true,
  "count": 1,
  "data": [
    {
      "history_id": "HIST-1700000000-XYZ123",
      "report_id": "REP-1700000000-ABCDEF",
      "product_name": "DermaGlow Hydra Gel",
      "brand": "DermaLab India",
      "category": "skincare",
      "confidence_score": 88,
      "quality_label": "High Analysis Completeness",
      "flagged_ingredients_count": 0,
      "analyzed_at": "2026-11-17T09:00:00.000Z"
    }
  ]
}
```

---

### 6. `DELETE /reports/{id}` & `DELETE /history/{id}` (Phase 8)
Deletes a report and its associated history record. Ownership validation enforced.

#### Response (`200 OK`)
```json
{
  "success": true,
  "report_id": "REP-1700000000-ABCDEF",
  "message": "Report and history record deleted successfully."
}
```

---

### 7. Error Response Schema

```json
{
  "error": true,
  "code": "ERR_IMAGE_BLURRY",
  "message": "Image failed quality check because text clarity score is below acceptable threshold.",
  "suggestion": "Hold camera steady and ensure adequate lighting before retaking photo.",
  "timestamp": "2026-09-16T18:10:51+05:30"
}
```
