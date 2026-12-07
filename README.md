# CRISYS — Criminal Recognition and Identification System

[![Node.js](https://img.shields.io/badge/Node.js-22%2B-0F1F38?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/Frontend-React%20%2B%20Vite%20%2B%20Tailwind-1E40AF?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![SQLite](https://img.shields.io/badge/Database-SQLite%20(node%3Asqlite)-334155?style=flat-square&logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![License](https://img.shields.io/badge/License-GPL--3.0-92400E?style=flat-square)](./LICENSE)
[![Deploy to Render](https://img.shields.io/badge/Deploy-Render%20(Free)-0F1F38?style=flat-square&logo=render&logoColor=white)](https://render.com/deploy?repo=https://github.com/sayan6823/CRISYS)

**CRISYS** is an AI-powered forensic workstation designed to assist law enforcement agencies and academic researchers by generating accurate suspect facial composite sketches from witness descriptions and structured facial attributes. It bridges verbal witness testimony and visual identification through an **Agentic NLP + Diffusion / Local Forensic Synthesis Pipeline**, an **OpenCV-grade Pencil Sketch DSP filter**, persistent **SQLite case dossiers**, and an integrated **Suspect Reference Registry**.

---

## Key Capabilities

### Fullstack Forensic Workstation
- **Institutional Crime Branch Portal & Authentication**: Session-authenticated workstation (`scrypt` salted password hashing + HTTP-only cookies) with a pre-login interactive sample workflow carousel and module overview.
- **Agentic AI Witness-to-Sketch Pipeline**:
  1. **Statement Parser & Context Merger Agent**: Extracts structured facial attributes from free-text witness testimony and supports multi-turn iterative refinements (e.g., *"add rectangular glasses and make the beard heavier"*), with optional OpenAI / Gemini LLM assistance.
  2. **Prompt Condensation & Ethical Audit Agent**: Implements and extends `condense_prompt()` to normalize descriptors and enforce neutral, front-facing forensic framing.
  3. **Multi-Engine Image Synthesizer + OpenCV-Grade Pencil DSP**:
     - **Agentic Auto (Hybrid)**: Routes to Hugging Face (`FLUX.1-schnell`), OpenAI (`dall-e-3`), or Cloud Flux Diffusion (`Pollinations`) when configured/reachable, with an automatic `<100ms` deterministic fallback to the **CRISYS Local Forensic Engine v2** (`@resvg/resvg-js` + `sharp`).
     - **RGB-to-Pencil Sketch Filter**: Converts RGB AI outputs into monochrome graphite sketches using grayscale conversion, inverted Gaussian blur, and color-dodge blending via `sharp`.
- **Persistent Case Dossiers**: Every prompt, refinement, agent telemetry trace, seed, and generated composite PNG is stored in SQLite (`data/crisys.db`) and `storage/generated/` until the case dossier is explicitly deleted.
- **Retry / Alternate Model & Evidence Export**:
  - **Retry / Find Another Image** generates new seeded variations alongside existing candidates in the same turn.
  - **Download PNG** exports the raw composite image; **Evidence Sheet** exports a formatted Crime Branch forensic evidence sheet with Case ID, seed, timestamp, and descriptor summary.
- **Suspect Reference Registry & Cross-Match**:
  - **Save to Suspect Registry** commits any generated composite directly into `suspect_registry` for long-term reference.
  - Weighted forensic attribute matcher scores generated composites or manual filter queries against indexed dossiers with stopword filtering and normalized confidence percentages.

---

## System Architecture

```
Witness Narrative / Structured Attributes
        │
        ▼
[01] Witness NLP Parser & Context Merger  ──► Merges multi-turn refinements
        │
        ▼
[02] Prompt Condenser & Ethical Audit     ──► Normalizes forensic framing
        │
        ▼
[03] Multi-Engine Image Synthesizer       ──► HF FLUX / OpenAI / Cloud Flux / Local Forensic v2
        │
        ▼
[04] OpenCV-Grade Pencil Sketch DSP       ──► Grayscale + Blur Invert + Color Dodge (sharp)
        │
        ├──► Persisted in SQLite + Disk (retained until Case Delete)
        ├──► Raw PNG / Official Evidence Sheet Download
        └──► Suspect Registry Commit & Cross-Match Scoring
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, Lucide Icons |
| **Backend** | Node.js 22+, Express, Cookie-Parser |
| **Database** | SQLite (`node:sqlite` `DatabaseSync`, WAL mode) |
| **Image & Sketch DSP** | `sharp` (Pencil Dodge Filter & Evidence Sheets), `@resvg/resvg-js` |
| **AI / Diffusion** | Stable Diffusion (`CRISYS.ipynb`), Hugging Face `FLUX.1-schnell`, Pollinations Flux, OpenAI / Gemini (optional) |

---

## Quick Start (Local Development)

1. **Clone the repository**:
   ```bash
   git clone https://github.com/sayan6823/CRISYS.git
   cd CRISYS
   ```
2. **Install dependencies** (requires **Node.js 22+**):
   ```bash
   npm install
   ```
3. **Build the frontend & start the server**:
   ```bash
   npm run build
   npm start
   ```
4. **Open in browser**: `http://localhost:5000`
   - **Default Username**: `admin`
   - **Default Password**: `password`

> **Optional AI Keys**: Configure `HF_TOKEN`, `OPENAI_API_KEY`, or `GEMINI_API_KEY` in `.env` (see `.env.example`) or directly inside the **Engines & Keys** tab after signing in. Without external keys, the app works immediately using Cloud Flux Diffusion and the built-in Local Forensic Engine.

---

## Free Cloud Deployment

### Option 1: One-Click Deploy on Render (Free Node.js Web Service)
This repository includes [`render.yaml`](./render.yaml) configured for Node 22.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/sayan6823/CRISYS)

1. Sign in to [Render](https://render.com) with your GitHub account.
2. Click the **Deploy to Render** button above (or create a **New Blueprint / Web Service** pointing to `https://github.com/sayan6823/CRISYS`).
3. **Enable Permanent Cloud Storage (Free)**:
   - Create a free PostgreSQL database on [Neon](https://neon.tech) (free forever tier) or [Supabase](https://supabase.com).
   - Copy its `postgresql://...` connection string and add `DATABASE_URL` under **Environment** in your Render service.
   - All case chats, generated PNG images (`BYTEA`), and saved Suspect Registry records will now persist permanently across Render redeploys and sleeps.

### Option 2: Hugging Face Spaces (Free Docker Space)
This repository includes a [`Dockerfile`](./Dockerfile) pre-configured for port `7860`:
1. Create a new **Docker Space** on [Hugging Face Spaces](https://huggingface.co/spaces).
2. Connect/push this repository; the Space builds and exposes the fullstack workstation on port `7860`.

---

## Research Notebook & Academic Background

- **Original Google Colab Notebook**: [`CRISYS.ipynb`](./CRISYS.ipynb) — [Open in Google Colab](https://colab.research.google.com/drive/1CNc1PGUkUDd4mFW6zMNhQRoLzNZEyDbF?usp=sharing)
- **Research Stack**: Stable Diffusion v1.4 via Hugging Face Diffusers, FFHQ & CUFS datasets, NLP prompt condensation, OpenCV pencil sketch transformation, and FID / Inception Score evaluation.

### Ethical Considerations
- **Bias Reduction**: Controlled forensic prompt condensation and neutral framing.
- **Privacy Protection**: Local SQLite persistence, salted `scrypt` authentication, and explicit case deletion with disk cleanup.
- **Academic & Research Disclaimer**: Developed for academic and research purposes to demonstrate AI-assisted forensic composite workflows. Real-world law enforcement deployment requires thorough validation, legal compliance, and human-in-the-loop oversight.
