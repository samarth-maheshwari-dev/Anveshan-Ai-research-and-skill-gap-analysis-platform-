

https://github.com/user-attachments/assets/9ed6fe29-cc67-44a7-8d39-31c8741b0e18

<div align="center">

# 🔎 Anveshan

### Research you can trust. Skills you can prove.

An open-source AI platform that **researches any question with real, cited sources**<br/>
and shows you **exactly which skills you need for any job — and how to get there.**

[![Java](https://img.shields.io/badge/Java-21-orange?style=for-the-badge&logo=openjdk&logoColor=white)](#-tech-stack)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.1-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](#-tech-stack)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=nextdotjs&logoColor=white)](#-tech-stack)
[![PostgreSQL](https://img.shields.io/badge/pgvector-PostgreSQL_17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](#-tech-stack)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](#-install-in-5-steps)

[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat-square)](#-contributing)
[![Cost](https://img.shields.io/badge/cost-%E2%82%B90%20%2F%20free-brightgreen?style=flat-square)](#-install-in-5-steps)
[![No AI key](https://img.shields.io/badge/users-no%20AI%20key%20needed-blue?style=flat-square)](#-what-is-anveshan)

**[🎬 Demo](#-demo) · [✨ Features](#-features) · [⚡ Install](#-install-in-5-steps) · [🏗 Architecture](#-architecture) · [🤝 Contribute](#-contributing)**

<br/>

<img src="docs/assets/screens/report-graph.png" alt="A research report as an interactive graph of flashcards" width="900"/>

</div>

---

## 🤔 What is Anveshan?

*Anveshan* (अन्वेषण) means **"exploration"** in Hindi.

<table>
<tr>
<td width="50%" valign="top">

### 🔬 Research
Ask a question. Anveshan **searches 8 free sources**, pulls out facts with the **exact sentence** they came from, **cross-checks** each fact against other sources, and writes a report where every line has a clickable citation.

`✅ Supported` `⚠️ Weak evidence` `⚔️ Conflicting` `❓ No source`

</td>
<td width="50%" valign="top">

### 🎯 Skill Gap Analysis
Type **any job role**: *Full Stack Developer*, *AI Engineer*, *HR Manager*, *Digital Marketer*… Anveshan researches what employers ask for **today**, reads your resume, and builds a **step-by-step roadmap** of what to learn and how to prove it.

`📄 Resume evidence` `📊 Readiness %` `🗺 Roadmap` `🧪 "Prove it" tasks`

</td>
</tr>
</table>

> 💡 **The core idea:** the AI only reads and writes. Trust labels, skill levels, rankings and roadmap order are computed by **plain code with fixed rules**, so every result can be explained and repeated.

---

## 🎬 Demo

[▶ Watch the demo video](docs/assets/anveshan-demo.mp4)

---

## ✨ Features

### 🎯 Skill Gap Analysis

| Pick your target roles | Click any step to learn more |
|:---:|:---:|
| <img src="docs/assets/screens/skills.png" alt="Target roles and resume" width="440"/> | <img src="docs/assets/screens/skill-detail.png" alt="Skill detail panel" width="440"/> |
| Any role, tech or not. Upload your resume: skills are matched **by code, no AI**. | What it is, what to learn, why you need it, and a task to prove it. |

- 🌍 **Always up to date**: the skill list comes from fresh job-market research, so new tools and trends appear on their own.
- ⚡ **Instant for popular roles**: a role someone researched recently is reused, so you wait no time and spend no AI tokens.
- 🧭 **Learns in the right order**: prerequisites come first (e.g. Java → Spring → Spring Boot), and the order is computed by code.
- 📊 **Where you stand**: a readiness score, a gap table (Strong / Developing / Unverified / Missing) and a mirror that shows where you rate yourself higher than your evidence.
- 🕸 **Skill map**: your role as a graph of flip cards: areas → skills → what to learn first and what each skill opens up.

<p align="center"><img src="docs/assets/screens/skill-map.png" alt="Skill map with a flashcard open" width="820"/></p>

### 🔬 Research

| A report you can check | Evidence at a glance |
|:---:|:---:|
| <img src="docs/assets/screens/report.png" alt="Research report" width="440"/> | <img src="docs/assets/screens/report-charts.png" alt="Report charts" width="440"/> |
| Every claim is cited and labelled. Download as **PDF** or **Markdown**. | Evidence strength, top sources, source types and years, all counted by code. |

- 🧭 **You approve the plan** before anything runs, and can pause, skip a source or stop at any time.
- 🔍 **8 free sources**: OpenAlex, Semantic Scholar, arXiv, Crossref, Wikipedia, GitHub, Tavily, SearXNG. Retracted papers are dropped.
- ✍️ **Report Studio**: edit with citations that renumber themselves, see the exact source passage, simplify, expand or **translate to Hindi**.
- 📺 **Live Room**: watch the research happen. Close the tab and it keeps going.

### 🃏 Understand a report without reading it

New to research? The **Report Explorer** turns every report into something you can play with, so you learn how sources, citations and evidence fit together.

| Flashcards with a quiz | Source web |
|:---:|:---:|
| <img src="docs/assets/screens/report-flashcards.png" alt="Report flashcards" width="440"/> | <img src="docs/assets/screens/report-source-web.png" alt="Source web" width="440"/> |
| Guess first, flip to check: is this claim supported? Which source said it? Score and streak keep it fun. | Which source backs up or disputes which, with citation numbers and credibility. |

- 🕸 **Report graph**: question → parts → claims → sources as glowing glass cards. Click to follow a branch, click again to flip, open any card in full.
- 🔗 **Every card has a link**: share one exact card, not the whole report.
- 🧮 **No AI guesswork**: links, answers and labels come from the verified data, not from the AI.

---

## ⚡ Install in 5 steps

> **Time:** ~15 minutes the first time · **Cost:** free · Works on **Windows, macOS and Linux**

### ✅ Before you start

| You need | Get it |
|---|---|
| **Docker Desktop** (must be running) | [docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/) |
| **Git** | [git-scm.com/downloads](https://git-scm.com/downloads) — on Windows this also gives you **Git Bash**; run all commands below in it |
| **8 GB RAM** (4 GB free) | — |

### 1️⃣ Download the code

```bash
git clone https://github.com/samarth-maheshwari-dev/Anveshan-Ai-research-and-skill-gap-analysis-platform-.git anveshan
cd anveshan/infra
```

### 2️⃣ Create your settings file

```bash
cp .env.example .env
```

Open `infra/.env` in any editor and set **one** value, the database password (any random text):

```env
PG_PASSWORD=pick-any-long-random-text
```

### 3️⃣ Get your free keys

Create a file **outside the project folder**, for example `C:/Users/<you>/anveshan-keys.env` or `~/anveshan-keys.env`, and paste:

```env
GEMINI_API_KEY=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
TAVILY_API_KEY=
```

<details>
<summary><b>🔑 Where do I get these? (click)</b></summary>

<br/>

| Key | Needed? | How to get it (all free, no card) |
|---|---|---|
| `GEMINI_API_KEY` | **Yes**, it powers the AI | Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey), then click **Create API key** |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | **Yes**, for sign-in | GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**.<br/>Homepage URL: `http://localhost:3000`<br/>Callback URL: `http://localhost:8080/login/oauth2/code/github` |
| `TAVILY_API_KEY` | Optional, better web search | [tavily.com](https://tavily.com), sign up, copy the key |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional, "Sign in with Google" | [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → OAuth client ID (Web).<br/>Callback URL: `http://localhost:8080/login/oauth2/code/google` |

A blank key just turns that service off. Keys stay on your machine: they are never logged and never sent to the browser.

</details>

Then point Anveshan to that file. Add this line to `infra/.env`:

```env
OAUTH_ENV_FILE=C:/Users/<you>/anveshan-keys.env
```

### 4️⃣ Start it

```bash
docker compose up -d --build --wait
```

☕ The first run takes 5–10 minutes, because it builds the app and downloads the AI search model. Later starts take seconds.

### 5️⃣ Open it

👉 **http://localhost:3000**, then sign in with GitHub. 🎉

To confirm everything works, run `bash smoke-test.sh`. It should print **ALL SMOKE CHECKS PASSED**.

<details>
<summary><b>🛠 Everyday commands & troubleshooting</b></summary>

<br/>

```bash
docker compose down                               # stop (your data is kept)
docker compose up -d --wait                       # start again
git pull && docker compose up -d --build --wait   # update to the latest version
docker compose logs -f api                        # see backend logs
docker compose --profile backup run --rm backup   # back up the database
```

🌐 **Share it with a public link** (Windows, free [Tailscale](https://tailscale.com/download) account): from the repo root run `powershell -ExecutionPolicy Bypass -File infra/share.ps1 -Build`. It prints your link and the OAuth callback URLs to add. Stop it with `-Stop`.

| Problem | Fix |
|---|---|
| `set PG_PASSWORD in infra/.env` | Step 2 was skipped. Set `PG_PASSWORD` in `infra/.env` |
| Sign-in button does nothing / error | Check the GitHub callback URL is exactly `http://localhost:8080/login/oauth2/code/github` and `OAUTH_ENV_FILE` points to your keys file |
| "AI is busy" | Check `GEMINI_API_KEY`; free keys have per-minute limits, so wait a minute |
| Port 3000 or 8080 already in use | Stop the other app using it, then start again |
| Very slow on first start | Normal: it downloads ~500 MB once |

</details>

---

## 🏗 Architecture

```mermaid
flowchart LR
    U([👤 You]) --> W[🖥 Next.js web app]
    W -->|REST + live updates| A[☕ Spring Boot API]
    A --> DB[(🐘 PostgreSQL + pgvector)]
    A --> G[🤖 AI gateway<br/>Gemini → fallbacks]
    A --> S[🔍 8 search sources]
    A --> E[🧮 Embeddings<br/>runs locally]
```

The API is a **modular monolith** (Spring Modulith). Each module owns its own tables and talks to the others only through a public `api` package, and a test fails the build if anyone breaks that rule.

```
📦 anveshan
 ┣ 📂 apps/api    Spring Boot backend: identity · llm · research · sources · report · skills
 ┣ 📂 apps/web    Next.js frontend
 ┗ 📂 infra       Docker Compose, smoke test, backups
```

### 🧰 Tech stack

| | |
|---|---|
| **Backend** | Java 21 · Spring Boot 4.1 · Spring Modulith · JobRunr · Flyway |
| **AI** | Own LLM gateway: fallback chain, circuit breaker, JSON-schema-validated output |
| **Data** | PostgreSQL 17 + pgvector · multilingual-e5-small embeddings via ONNX (no paid API) |
| **Frontend** | Next.js 16 · TypeScript · Tailwind v4 · shadcn/ui · TanStack Query |
| **Quality** | JUnit 5 · Testcontainers · WireMock · Vitest · Playwright · GitHub Actions CI |

---

## 🤝 Contributing

**All contributions are welcome**: bug fixes, new search sources, UI polish, docs, translations, tests. Never contributed to open source before? This is a friendly place to start. 💚

| Step | What to do |
|:---:|---|
| 1 | ⭐ Star the repo and look at the [**open issues**](../../issues). Pick one or open your own idea |
| 2 | 🍴 **Fork** it and create a branch: `git checkout -b feat/my-change` |
| 3 | 💻 Make your change **with a test** |
| 4 | ✅ Run the checks below; they must be green |
| 5 | 🚀 Open a **Pull Request** with a [Conventional Commit](https://www.conventionalcommits.org/) title, e.g. `feat(sources): add PubMed search` |

<details>
<summary><b>💻 Developer setup and checks</b></summary>

<br/>

**You need:** JDK 21, Node 24, pnpm 10, Docker.

```bash
bash apps/api/scripts/fetch-model.sh                 # one time: embedding model
cd apps/api && ./mvnw verify                          # backend: build + all tests
pnpm -C apps/web install && pnpm -C apps/web dev      # frontend on http://localhost:3000
pnpm -C apps/web typecheck && pnpm -C apps/web lint && pnpm -C apps/web test
```

**House rules**
- Every change comes with tests. Tests never call real AI providers; they use WireMock stubs.
- Every AI call goes through `LlmGateway`. AI output is untrusted: it is parsed into a typed record and validated.
- Labels, levels, scores and ordering are computed by code, never decided by the AI.
- Every SQL query is scoped to its owner, and an unknown id returns 404.
- The UI uses design tokens only, and every status shows an icon **and** a word.
- The database changes only through a new Flyway migration.

</details>

🔐 Found a security problem? Please report it privately via **Security → Report a vulnerability** instead of opening a public issue.

---

## 🗺 Roadmap

- [x] Research engine: plan → search → read → verify → cited report
- [x] Report Studio, PDF / Markdown export
- [x] Free built-in AI gateway (no user keys)
- [x] Skill Gap Analysis: any role, resume evidence, interactive roadmap
- [x] Gap table, readiness score and self-rating mirror per role
- [x] Report Explorer: flashcards, report graph, source web and skill map
- [ ] GitHub repository scan as skill evidence
- [ ] **Project Defense**: an AI viva on your own code
- [ ] Knowledge space and team workspace with a reviewer

💬 Want to build one of these? Open an issue and say hi!

---

<div align="center">

### ⭐ If Anveshan helps you, give it a star. It helps others find it!

Made with ☕ by **[Samarth Maheshwari](https://github.com/samarth-maheshwari-dev)** and contributors

<sub>Reports and roadmaps are AI-assisted drafts. Please verify important facts.</sub>

</div>
