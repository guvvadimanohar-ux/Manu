---
title: CodeImpact AI
banner: /works/banners/codeimpact-ai.jpg
role: Python Dependency & Change-Impact Analyzer
tags: [FastAPI, Python AST, React, TypeScript, Cytoscape.js, SQLite, Groq]
link: https://github.com/guvvadimanohar-ux/CodeImpact-AI
---

> **CodeImpact AI** helps Python developers see what a proposed function change could affect before merging—tracing impact across callers, API endpoints, and tests.

🔗 **Live App:** [code-impact-ai.vercel.app](https://code-impact-ai.vercel.app/) · 📂 **Repository:** [github.com/guvvadimanohar-ux/CodeImpact-AI](https://github.com/guvvadimanohar-ux/CodeImpact-AI)

## Key Capabilities

- **Change Impact Analysis**: Compares original and proposed versions of a Python function and traces direct and transitive callers using Python `ast` and reverse breadth-first traversal.
- **Interactive Dependency Graph**: Visualizes call paths to affected functions, API endpoints, and tests in the browser with Monaco Editor and Cytoscape.js.
- **AI Explanations & Reports**: Supports optional Groq-powered explanations, workspace Q&A, and Markdown report export.

## Technology Stack

- **Frontend**: React, Vite, Tailwind CSS, Monaco Editor, Cytoscape.js
- **Backend**: Python, FastAPI, Pydantic, Uvicorn, SQLite
- **AI & Hosting**: Groq, Vercel (frontend), Render (API)
