<div align="center">

# 🔎 Anveshan

### Research you can trust. Skills you can prove.

**An open-source AI platform for evidence-based research and skill gap analysis.**
Every claim shows its source · Every skill gap comes from real job research · No AI key needed

[![Java](https://img.shields.io/badge/Java-21-orange?logo=openjdk&logoColor=white)](#-tech-stack)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.1-6DB33F?logo=springboot&logoColor=white)](#-tech-stack)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs&logoColor=white)](#-tech-stack)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17_+_pgvector-4169E1?logo=postgresql&logoColor=white)](#-tech-stack)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](#-quick-start)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](#-contributing)

[Demo](#-demo) · [Features](#-features) · [Quick start](#-quick-start) · [Architecture](#-architecture) · [Contributing](#-contributing) · [Roadmap](#-roadmap)

</div>

---

## 🎬 Demo

https://github.com/user-attachments/assets/9d1fea14-8628-4af9-a20a-9e8e4b0b6f0f

---

## 🤔 What is Anveshan?

*Anveshan* (अन्वेषण) means **"exploration"** in Hindi. It does two things:

| | **🔬 Research** | **🎯 Skill Gap Analysis** |
|---|---|---|
| **You give** | A question | A target job role — *any* role: developer, AI engineer, HR manager, marketer… |
| **It does** | Searches real sources, extracts facts with exact quotes, cross-checks them | Researches what employers ask for today, compares it with your resume and self-rating |
| **You get** | A cited report where every claim is labelled ✅ Supported · ⚠️ Weak · ⚔️ Conflicting · ❓ No source | A step-by-step roadmap (like roadmap.sh) of what to learn next and how to prove it |

**The core idea:** the AI only *reads and writes*. Trust labels, skill levels, rankings and roadmap order are computed by **plain code with fixed rules**, so the results are explainable and repeatable.

---

## ✨ Features

**Research**
- 🧭 **Plan first** — the AI breaks your question into sub-questions; you edit and approve before anything runs.
- 🔍 **8 free sources** — OpenAlex, Semantic Scholar, arXiv, Crossref, Wikipedia, GitHub, Tavily, SearXNG. Retracted papers are dropped automatically.
- ✅ **Honest trust labels** — each fact quotes its source exactly and is checked against *other* sources.
- 📺 **Live Room** — watch the research run; pause, skip a source or stop at any time.
- 📝 **Report Studio** — rich-text editor, clickable citations, versions, simplify / expand / translate to Hindi, export to **PDF** or **Markdown**.

**Skill Gap Analysis**
- 🎯 **Any role, always current** — the required skills come from fresh job-market research, so new tools and trends show up automatically.
- 📄 **Resume evidence** — upload a PDF/DOCX; skills are matched by code (no AI) and marked *"Claimed, not verified"*.
- 🗺 **Interactive roadmap** — ordered by prerequisites; click any step for what it is, what to learn, why you need it and a *"Prove it"* task.
- ⚡ **Instant for popular roles** — a role researched recently is reused, so it costs no time and no AI tokens.

---

## 🚀 Quick start

**Requirements:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) (running) · Git · ~4 GB free RAM. On Windows, use Git Bash.

```bash
git clone https://github.com/samarth-maheshwari-dev/Anveshan-Ai-research-and-skill-gap-analysis-platform-.git anveshan
cd anveshan/infra
cp .env.example .env            # then set PG_PASSWORD and SEARXNG_SECRET (any random strings)
docker compose up -d --build --wait
bash smoke-test.sh              # expect: ALL SMOKE CHECKS PASSED
```

Open **http://localhost:3000** 🎉 The first build takes a few minutes, because it downloads the embedding model.

<details>
<summary><b>🔑 Keys and sign-in (free)</b></summary>

Put your keys in a plain text file **outside the repo**, then set its path as `OAUTH_ENV_FILE` in `infra/.env`:

```env
GEMINI_API_KEY=...          # free at aistudio.google.com — the main AI model
TAVILY_API_KEY=...          # free at tavily.com — web search (optional)
GOOGLE_CLIENT_ID=...        # sign in with Google
GOOGLE_CLIENT_SECRET=...
GITHUB_CLIENT_ID=...        # and/or sign in with GitHub
GITHUB_CLIENT_SECRET=...
```

OAuth callback URLs: `http://localhost:8080/login/oauth2/code/google` and `http://localhost:8080/login/oauth2/code/github`.
If a key is left blank, that service is simply skipped. Keys are never logged or sent to the browser.

</details>

<details>
<summary><b>🛑 Stop, update, back up</b></summary>

```bash
docker compose down                               # stop (add -v to also delete data)
git pull && docker compose up -d --build --wait   # update
docker compose --profile backup run --rm backup   # database backup
```
</details>

---

## 🏗 Architecture

```mermaid
flowchart LR
    W[Next.js web app] -->|REST + SSE| A[Spring Boot API]
    A --> DB[(PostgreSQL + pgvector)]
    A --> G[LLM Gateway<br/>Gemini → Groq → fallback]
    A --> S[8 search sources]
    A --> E[ONNX embeddings<br/>in-process]
```

A **modular monolith** (Spring Modulith). Each module owns its tables and talks to the others only through a public `api` package or events, and a test enforces this.

```
apps/api/   Spring Boot backend — modules: identity · llm · research · sources · report · skills · …
apps/web/   Next.js frontend (App Router, TypeScript, TanStack Query, shadcn/ui)
infra/      Docker Compose, smoke test, backups
```

### 🛠 Tech stack

| Layer | Technology |
|---|---|
| Backend | Java 21 · Spring Boot 4.1 · Spring Modulith · JobRunr · Flyway |
| AI | Built-in LLM gateway (fallback chain, circuit breaker, JSON-schema validated output) |
| Data | PostgreSQL 17 + pgvector · multilingual-e5-small embeddings via ONNX Runtime |
| Frontend | Next.js 16 · TypeScript (strict) · Tailwind v4 · shadcn/ui · TanStack Query |
| Testing | JUnit 5 · Testcontainers · WireMock · Vitest · Playwright |
| CI | GitHub Actions (backend, frontend and full-stack Docker checks) |

---

## 🤝 Contributing

Contributions of every size are welcome: bug fixes, new search sources, UI polish, docs, tests.

1. **Find something to work on** — open [issues](../../issues), or open a new one describing your idea first for bigger changes.
2. **Fork and branch** — `git checkout -b feat/short-name`.
3. **Set up for development** (JDK 21, Node 24, pnpm 10, Docker):
   ```bash
   bash apps/api/scripts/fetch-model.sh             # one-time, embedding model
   cd apps/api && ./mvnw verify                      # backend build + tests
   pnpm -C apps/web install && pnpm -C apps/web dev  # frontend on :3000
   ```
4. **Before you open a PR**, make sure these pass:
   ```bash
   cd apps/api && ./mvnw verify
   pnpm -C apps/web typecheck && pnpm -C apps/web lint && pnpm -C apps/web test
   ```
5. **Open a pull request** with a [Conventional Commit](https://www.conventionalcommits.org/) title, e.g. `feat(sources): add PubMed search`.

**Project rules (short version)**
- Every change ships with tests. Tests never call real AI providers; they use WireMock stubs.
- Every AI call goes through `LlmGateway`. AI output is untrusted: it is parsed into a typed record and validated.
- Labels, levels, scores and ordering are computed by code, never decided by the AI.
- SQL is always scoped to the owner (`owner_id = :me`), and an unknown id returns 404.
- The UI uses design tokens only (no hard-coded colours), and every status has an icon and a word.
- The database schema changes only through a new Flyway migration.

🔐 **Security issue?** Please report it privately through GitHub's *Security → Report a vulnerability*, not as a public issue.

---

## 🗺 Roadmap

| Status | Feature |
|---|---|
| ✅ | Research engine: plan, search, read, extract, verify, cited report, Report Studio, PDF/Markdown export |
| ✅ | Built-in free AI gateway (no user keys, 5 researches per user per day) |
| ✅ | Skill Gap Analysis: target roles, required skills for any role, resume evidence, interactive roadmap |
| 🔨 | Gap table and readiness score per role |
| 📅 | GitHub repository scan as skill evidence |
| 📅 | Project Defense: an AI viva on your own code |
| 📅 | Sources library, knowledge space, team workspace with a reviewer |

Want to help with one of these? Open an issue and say hi 👋

---

<div align="center">

Made with ☕ by [Samarth Maheshwari](https://github.com/samarth-maheshwari-dev) and contributors.

⭐ **If Anveshan helps you, star the repo — it helps others find it.**

<sub>Reports and roadmaps are AI-assisted drafts. Verify important facts before relying on them.</sub>

</div>
