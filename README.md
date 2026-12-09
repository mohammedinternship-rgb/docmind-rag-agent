# DocMind — Personal Docs Q&A & Explainer Agent (Full-Stack RAG)

A modern, transparent, full-stack RAG web application built with **React + TypeScript + Tailwind CSS**, **FastAPI**, **ChromaDB**, **Sentence-Transformers (`all-MiniLM-L6-v2`)**, and **Gemini 2.5 Flash / GPT-4o-mini**.

## Features
- **3-Column Workspace (Dark/Light Mode):**
  - **Left Sidebar:** Drag-and-drop uploader (`.pdf`, `.md`, `.txt`) with `Chunking...` / `Embedding...` / `Ready` status badges, "Explain on Upload" toggle, document list with page/chunk counts, and pre-loaded `sample_study_notes.md`.
  - **Center Panel:** Grounded Q&A chat with clickable inline citation badges (`[file.pdf, p. 4]`, `[notes.md, Section: Topic]`), "Explain File" structured breakdowns (TL;DR, Key Concepts, Important Definitions, 3 Suggested Study Questions), amber hallucination refusal badge (*Not Found in Sources — Refused to Guess*), and clickable follow-up pills.
  - **Right Drawer (RAG & Citation Inspector):** Inspect retrieved chunks, highlighted passages, cosine similarity bars, raw cosine distance, chunk IDs, and character/token counts.
- **Strict RAG Guardrails:**
  - Deterministic SHA-256 chunk IDs, 800-char recursive splitting with 150-char overlap, and page/section metadata preservation.
  - Cosine distance threshold guardrail (`> 0.65`) short-circuits before calling the LLM when no relevant source passage exists.

## Setup & Running

### 1. Configure LLM API Key
Copy `backend/.env.example` to `backend/.env` and add your API key:
```env
LLM_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key_here
# Or use OpenAI:
# LLM_PROVIDER=openai
# OPENAI_API_KEY=your_openai_api_key_here
```

### 2. Start the Backend (FastAPI)
```powershell
cd backend
.\.venv312\Scripts\uvicorn.exe main:app --reload --port 8000
```

### 3. Start the Frontend (Vite + React)
```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.
