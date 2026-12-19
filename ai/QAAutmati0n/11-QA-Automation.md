# Design QA Agent: Technical Audit and Portfolio Documentation

**Project:** Design QA Agent (`figma-survey-qa-agent`, version 1.0.0)
**Location in repository:** `ai/QAAutmati0n/`
**Audit type:** Read-only review of source code, configuration, Git history and stored execution reports
**Audit date:** 18 December 2026

> **How to read this document.** Every claim below is tied to a source file, a configuration file, the Git history or a stored report in `reports/`. Where evidence is missing, the document says so. No tests were run, no live system was contacted and no source file was changed during this audit. Target-application URLs, Figma file names, account details and internal page paths found in the stored reports have been deliberately left out.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [Testing Capabilities](#3-testing-capabilities)
4. [AI and Intelligent Automation](#4-ai-and-intelligent-automation)
5. [Complete Execution Workflow](#5-complete-execution-workflow)
6. [Engineering Architecture](#6-engineering-architecture)
7. [Verified Metrics](#7-verified-metrics)
8. [Engineering Challenges](#8-engineering-challenges)
9. [Professional Documentation](#9-professional-documentation)
10. [Implementation Status](#10-implementation-status)

---

## 1. Project Overview

### 1.1 Business problem solved

The gap between a Figma design and the shipped web application is usually checked by hand: a QA engineer or designer opens both side by side and compares fonts, sizes, colors, spacing and copy one screen at a time. The work is slow and inconsistent, and it rarely covers every screen, popup and state behind a login.

The Design QA Agent automates that comparison. It signs into the application under test, navigates it without supervision, reads the computed styles of every visible text element and container, and compares them with the text layers, fills and auto-layout data read from the Figma REST API. The output is a PDF and HTML report with numbered, annotated screenshots and a plain-language sentence for each difference (for example, "Font size is 24px, Figma has 28px").

On top of design fidelity, the "Click everything" mode also performs basic functional checks: broken links, server errors triggered by clicks, JavaScript exceptions, buttons that do nothing, and popups that cannot be closed.

### 1.2 Purpose and architecture

The application is a self-hosted Node.js web tool with three layers:

| Layer | Responsibility | Evidence |
|---|---|---|
| **Web UI** (vanilla HTML/CSS/JS) | Setup form, live run view (activity log and live browser stream), interactive report viewer | [public/index.html](public/index.html), [public/app.js](public/app.js), [public/style.css](public/style.css) |
| **API server** (Express 5) | Figma connection (personal access token or OAuth 2.0), audit job management, Server-Sent Events stream, report listing | [server.js](server.js) |
| **Audit engine** (Playwright + Figma API) | Design extraction, browser agent, comparison, pixel diff, report export | [src/](src/) |

A sample application with deliberately seeded defects is included for demonstrations ([demo/server.js](demo/server.js)).

### 1.3 Development timeline

The Git history has only one commit for this folder, so the timeline below comes from file modification times and the timestamps of the run folders in `reports/`. File modification times show when a file was **last** changed, not when it was created.

| Date | Evidence | What it shows |
|---|---|---|
| 15 Oct 2026 | 10 run folders in `reports/` (20:00 to 21:29 UTC) | First working version run against an external application. The earliest three runs failed before the first screen; later runs produced reports. |
| 16 Oct 2026 | `package.json`, `src/export.js`, `src/visual.js` last modified | Report export and pixel-diff modules stable since this date |
| 30 Nov 2026 | `linkedin-screenshots/*.png` | Screenshots prepared for a LinkedIn post |
| 8 Dec 2026 | Most source files last modified; 2 run folders | Second iteration. The 8 Dec reports contain fields that the 15 Oct reports lack (`meta.checks` for check selection, `meta.device` for desktop/mobile) and the first "Modal close" findings. |
| 14 Dec 2026 | Git commit `229a4f5` | Whole project committed in one commit (20 files, 5,100 insertions) |

### 1.4 Supported applications

- **Target applications:** any web application reachable over `http://` or `https://` ([server.js:105-111](server.js#L105-L111)). Login detection supports one-page and two-step (email, then password) forms, React/Vue-style inputs, and detects OTP and 2-step verification screens ([src/agent.js:140-199](src/agent.js#L140-L199)).
- **Design source:** Figma files, frames, sections and pages, including branch URLs ([src/figma.js:10-18](src/figma.js#L10-L18)).
- **Applications actually tested (from stored reports):** two distinct external hosts compared against two distinct Figma files. Their identities are withheld here.
- **Bundled demo:** a sample app with two-step login, dashboard, three popups, profile, help tabs and a three-step survey ([demo/server.js](demo/server.js)).

### 1.5 Personal contributions verified through Git history

| Fact | Value |
|---|---|
| Commits touching `ai/QAAutmati0n/` | 1 (`229a4f5`, 14 Dec 2026) |
| Commit message | `.` |
| Author field | A workstation name, not a personal name |
| Files added | 20 (5,100 lines including `package-lock.json`) |

**Audit finding:** Git cannot attribute this work to a named person. The code arrived in one bulk commit from a machine-named author. If you built this project, you can claim it on your CV, but the claim rests on your own account and the stored artifacts (run reports from 15 Oct and 8 Dec, LinkedIn screenshots), not on a granular commit history. For future portfolio projects, commit in small steps under your own name.

---

## 2. Technology Stack

### 2.1 Programming languages

| Language | Where | Lines |
|---|---|---|
| JavaScript (Node.js, CommonJS) | `server.js`, `src/*.js`, `demo/server.js` | 2,362 |
| JavaScript (browser) | `public/app.js` | 795 |
| HTML | `public/index.html` | 327 |
| CSS | `public/style.css` | 576 |

No TypeScript or Python is used.

### 2.2 Automation frameworks and browser automation

| Technology | Version | Used for | Evidence |
|---|---|---|---|
| **Playwright** (`playwright`) | ^1.64.1 | Chromium launch, navigation, locators (`getByRole`, `getByLabel`, `getByText`), clicks, form filling, full-page screenshots, PDF rendering | [src/agent.js](src/agent.js), [src/export.js](src/export.js) |
| **Chrome DevTools Protocol (CDP)** via Playwright `newCDPSession` | n/a | `CSS.getPlatformFontsForNode` to read the font Chrome actually painted; `Page.startScreencast` for the live browser stream | [src/agent.js:340-360](src/agent.js#L340-L360), [src/agent.js:585-597](src/agent.js#L585-L597) |
| Playwright device descriptors | n/a | Pixel 7 user agent for mobile emulation | [src/agent.js:616](src/agent.js#L616) |

No test runner (Playwright Test, Jest, Mocha) is installed or configured. Playwright is used as a **browser-automation library** inside a custom engine, not as a test framework.

### 2.3 AI models and SDKs

**None.** A search of all source files found no reference to OpenAI, Anthropic/Claude, Gemini, LangChain, Ollama, embeddings or MCP, and `node_modules/` contains no AI package. All "intelligent" behavior is deterministic and rule-based (see Section 4).

### 2.4 Database and storage

| Storage | Content | Evidence |
|---|---|---|
| File system (`reports/<run-id>/`) | `report.json`, `report.html`, `report.pdf`, `live-N.png`, `figma-N.png`, `diff-N.png`, `annotated-N.png`, `error.png` | [src/audit.js:48](src/audit.js#L48), [src/export.js:157-184](src/export.js#L157-L184) |
| In-memory `Map` | User sessions (Figma token), audit jobs and their event logs | [server.js:22](server.js#L22), [server.js:104](server.js#L104) |
| Browser `localStorage` | Setup-form values (not the password) | [public/app.js:101](public/app.js#L101) |

No database is used. `reports/` is excluded from Git ([.gitignore](.gitignore)).

### 2.5 Reporting tools

- **Custom HTML report** with severity chips, side-by-side Figma/live screenshots and numbered overlay markers ([src/export.js:64-155](src/export.js#L64-L155))
- **PDF** rendered from that HTML by Playwright `page.pdf()` (A4 landscape) ([src/export.js:175](src/export.js#L175))
- **Annotated PNGs**: one per screen, with numbered markers and a legend ([src/export.js:44-62](src/export.js#L44-L62))
- **Pixel diff PNGs** from `pixelmatch` ([src/visual.js:14-29](src/visual.js#L14-L29))
- **Interactive viewer** with six modes (side by side, swipe, overlay, pixel diff, Figma only, live only), severity/category filters and keyboard navigation ([public/app.js:402](public/app.js#L402), [public/app.js:763](public/app.js#L763))

No third-party reporting tool (Allure, ReportPortal, etc.) is used.

### 2.6 Dependencies and integrations

| Package | Version | Purpose |
|---|---|---|
| `express` | ^5.3.0 | HTTP server, static files, JSON API |
| `playwright` | ^1.64.1 | Browser automation and PDF export |
| `pixelmatch` | ^5.3.0 | Pixel-level image comparison |
| `pngjs` | ^7.0.0 | PNG decode/encode for cropping and diff output |

| Integration | Details | Evidence |
|---|---|---|
| **Figma REST API v1** | `/me`, `/files/:key`, `/files/:key/nodes`, `/images/:key` | [src/figma.js](src/figma.js) |
| **Figma OAuth 2.0** | Authorization-code flow with `state` check | [server.js:67-101](server.js#L67-L101) |
| **Server-Sent Events** | Live log, stage, screenshot and frame streaming | [server.js:177-187](server.js#L177-L187) |

Runtime: Node.js ≥ 20.12, required for the built-in `process.loadEnvFile()` and `fetch` ([package.json](package.json), [server.js:9](server.js#L9)).

---

## 3. Testing Capabilities

Legend: ✅ Implemented · 🟡 Partial · ❌ Not implemented

| Capability | Status | Evidence and notes |
|---|---|---|
| **End-to-end testing** | 🟡 | The agent drives real flows: login → navigation → forms → popups ([src/agent.js:609-696](src/agent.js#L609-L696)). It has no user-defined pass/fail assertions; "pass" means matching the Figma design. |
| **Functional testing** | 🟡 | "Click everything" mode detects broken links (HTTP ≥ 400), server errors (5xx), failed requests (4xx), JavaScript exceptions, unresponsive buttons and non-closable popups ([src/crawler.js:188-231](src/crawler.js#L188-L231)). Business-rule checks are not supported. |
| **Regression testing** | 🟡 | Runs can be repeated and past reports reopened ([server.js:189-204](server.js#L189-L204)). There is no comparison against a previous run's baseline. |
| **UI testing** | ✅ | Font family, rendered font, size, weight, line height, letter spacing, text and background colors, spacing, alignment, padding, gap, width, height, corner radius and text content ([src/compare.js](src/compare.js)) |
| **API testing** | 🟡 | Passive only: XHR/fetch/document responses triggered by each click are watched for 4xx/5xx ([src/crawler.js:94-101](src/crawler.js#L94-L101)). APIs are never called directly. |
| **Cross-browser testing** | ❌ | Chromium only (`chromium.launch`, [src/agent.js:610](src/agent.js#L610)). Firefox and WebKit are never launched. |
| **Responsive testing** | 🟡 | Desktop, mobile (Pixel 7 user agent, touch, `isMobile`) or auto-detected from the Figma frame width; custom width override ([src/audit.js:21-29](src/audit.js#L21-L29), [src/agent.js:612-617](src/agent.js#L612-L617)). One viewport per run, so there is no breakpoint sweep. |
| **Form validation** | 🟡 | Forms are filled with valid sample data ([src/agent.js:363-415](src/agent.js#L363-L415)). Login error messages and OTP screens are detected ([src/agent.js:84-99](src/agent.js#L84-L99)). Invalid-input and boundary testing are not implemented. |
| **Visual regression testing** | 🟡 | Pixel comparison of the Figma export against the live screenshot with `pixelmatch` (threshold 0.1) when widths are within 2 px ([src/visual.js:14-29](src/visual.js#L14-L29)). This is design-vs-implementation comparison, not baseline-vs-new-build regression. |
| **Authentication workflows** | ✅ | Two-step, one-step and auto login modes; React input fallback; off-screen password field filtering; OTP and 2-step verification detection; error-message capture; custom selectors with fallback ([src/agent.js:30-199](src/agent.js#L30-L199)) |
| **Data-driven testing** | ❌ | No external data sets. Form data is a fixed sample set plus an optional user-supplied test email ([src/agent.js:401](src/agent.js#L401)). |
| **Parallel execution** | ❌ | Screens are processed one after another. The server does not block concurrent audit jobs (each launches its own browser), but there is no sharding, worker pool or queue. |
| **Retry mechanisms** | 🟡 | No configurable retries. There are targeted fallbacks: `fill` → `pressSequentially` ([src/agent.js:75-82](src/agent.js#L75-L82)), click → force click ([src/agent.js:439-441](src/agent.js#L439-L441)), Continue → Enter key ([src/agent.js:163-167](src/agent.js#L163-L167)), polling waits for the password step ([src/agent.js:102-112](src/agent.js#L102-L112)). |
| **Test scheduling** | ❌ | No cron, scheduler or CI trigger. Audits start from the UI. |
| **Screenshot evidence** | ✅ | Full-page screenshot per screen, error screenshot on failure, Figma frame exports, pixel diffs, annotated screenshots ([src/agent.js:630](src/agent.js#L630), [src/agent.js:683](src/agent.js#L683)) |
| **Video evidence** | 🟡 | The browser is streamed live to the UI as JPEG frames (max ~4 frames/s) via CDP screencast ([src/agent.js:585-597](src/agent.js#L585-L597)), but frames are not recorded or kept ([server.js:160-161](server.js#L160-L161)). |
| **Automated reporting** | ✅ | JSON, HTML, PDF, annotated PNGs, design match %, pixel match %, severity and category breakdown ([src/compare.js:438-458](src/compare.js#L438-L458), [src/export.js](src/export.js)) |

### 3.1 Check catalogue

The engine groups 30 issue categories into 8 user-selectable check groups ([src/compare.js:7-16](src/compare.js#L7-L16)):

| Group | Issue categories | Default severity |
|---|---|---|
| Font size | Font size | High |
| Font family | Font family, Font not loaded | High |
| Popups / modals | Modal width, Modal height, Modal corner radius, Modal close | Medium / Low |
| Weight and line height | Font weight, Line height, Letter spacing | Medium / Low |
| Colors | Text color, Button color, Background | Medium |
| Spacing and layout | Spacing, Gap, Alignment, Padding (top), Padding (left), Width, Height, Corner radius | Medium / Low |
| Text content | Text content, Text case, Missing on live, Not in Figma | High / Low / Info |
| Links and errors | Broken link, Server error, Request failed, JavaScript error, No response | High / Medium / Low |

Tolerances ([src/compare.js:2](src/compare.js#L2)): font size ±0.5 px, line height ±1 px, letter spacing ±0.2 px, spacing/padding/size ±2 px, color ±10 per RGB channel (alpha ±0.1), corner radius ±1 px, alignment ±4 px.

### 3.2 Navigation modes

| Mode | Behavior | Evidence |
|---|---|---|
| **Click everything** (`crawl`) | Breadth-first over same-origin pages; clicks every safe button, tab, menu item and link; captures each new page, popup and panel | [src/crawler.js:75-243](src/crawler.js#L75-L243) |
| **Walk forward** (`walk`) | Answers visible questions, clicks Next/Continue, stops before final Submit unless allowed | [src/agent.js:555-566](src/agent.js#L555-L566) |
| **Explore links** (`explore`) | Breadth-first visit of same-site links, skipping logout/destructive links | [src/agent.js:514-552](src/agent.js#L514-L552) |
| **My steps** (`steps`) | User-defined list of up to 30 *Open URL* / *Click text* steps | [src/agent.js:492-511](src/agent.js#L492-L511), [server.js:115-118](server.js#L115-L118) |
| **Just this page** (`none`) | Start page or page after login only | [src/agent.js:676-680](src/agent.js#L676-L680) |

---

## 4. AI and Intelligent Automation

**Summary:** this project contains **no machine learning, no LLM and no MCP integration**. Its "agent" behavior comes from deterministic heuristics: text-similarity scoring, DOM and layout analysis, ARIA role inspection and regular-expression safety rules. Present it as a *heuristic autonomous browser agent*, not as an AI product.

| Capability | Status | What actually exists |
|---|---|---|
| AI-generated test cases | ❌ Not implemented | Checks are derived from Figma layers by rules, and form answers are picked by rules ([src/agent.js:363-415](src/agent.js#L363-L415)). No model generates anything. |
| Natural language test execution | 🟡 Rule-based only | "My steps" accepts `Open <url>` and `Click <visible text>`. The text is matched against accessible names by role (button, link, tab, menuitem, option), then by visible text ([src/agent.js:482-489](src/agent.js#L482-L489)). There is no language parsing. |
| AI agents | ❌ Not implemented | The "agent" is a Playwright control loop with heuristics, not an LLM agent. |
| MCP integration | ❌ Not implemented | No MCP server or client in the code. |
| Autonomous application navigation | ✅ Heuristic | Crawl, walk and explore modes with state fingerprinting, deduplication, budgets (max screens 1-100, max clicks 1-500) and an unsafe-action denylist ([src/crawler.js:8](src/crawler.js#L8), [server.js:135-138](server.js#L135-L138)) |
| Intelligent element identification | ✅ Heuristic | Multi-strategy login field detection (attributes → label → "@" placeholder → first text field) ([src/agent.js:115-136](src/agent.js#L115-L136)); login button ranking inside the same form ([src/agent.js:45-58](src/agent.js#L45-L58)); Next/Submit detection including Roman Urdu/Hindi words "aage" and "agla" ([src/agent.js:13](src/agent.js#L13)); modal detection without ARIA from layout signals ([src/modal.js:31-50](src/modal.js#L31-L50)) |
| Self-healing selectors | 🟡 Fallback only | A custom selector that is invalid CSS or matches nothing falls back to auto-detection with a warning ([src/agent.js:30-41](src/agent.js#L30-L41), [src/agent.js:570-582](src/agent.js#L570-L582)). Selectors are not learned or repaired. |
| Failure analysis | 🟡 Rule-based | Login failures are classified (OTP required, app error text, password field missing, still on login page) with remediation hints ([src/agent.js:163-197](src/agent.js#L163-L197)); Figma API errors are mapped to causes (401/403/404/429) ([src/figma.js:28-33](src/figma.js#L28-L33)); a "no frame matches" note names the closest frame and its coverage ([src/compare.js:332-337](src/compare.js#L332-L337)). |
| Automatic bug reporting | 🟡 Reports only | Each defect gets severity, category, expected/actual values, selector, Figma layer name and a plain-language message ([src/compare.js:399-432](src/compare.js#L399-L432)). There is no Jira, GitHub Issues or other tracker integration. |
| AI-generated recommendations | ❌ Not implemented | Hints are static strings in code. |
| Prompt engineering | ❌ Not applicable | No prompts exist. |
| Context management | ❌ Not applicable | No model context. (Run state is managed in memory per job; see Section 6.) |

### 4.1 Algorithms that deliver the "intelligent" behavior

These are concrete and defensible in an interview:

1. **Figma-to-DOM text matching.** Bigram (Dice coefficient) similarity between normalized texts, minus a penalty for relative-position difference, followed by greedy one-to-one assignment ([src/compare.js:34-87](src/compare.js#L34-L87)).
2. **Reworded-text recovery.** A second pass pairs unmatched layers and elements by predicted position from the nearest matched neighbor (±40 px horizontal, ±12 px vertical, font size within 2 px) ([src/compare.js:91-113](src/compare.js#L91-L113)).
3. **Automatic frame selection.** Each live screen is scored against every Figma frame by strong matches (similarity ≥ 0.85); frames whose width differs from the viewport by more than 50 px are penalized; coverage below 25% is reported as "no match" ([src/compare.js:115-129](src/compare.js#L115-L129), [src/compare.js:322-341](src/compare.js#L322-L341)).
4. **Container mapping.** For each Figma auto-layout frame or filled group, the engine finds the lowest common DOM ancestor of its matched texts and picks the ancestor whose size is within 25% ([src/compare.js:231-292](src/compare.js#L231-L292)).
5. **Whole-page shift compensation.** The median horizontal offset is treated as a page-level shift and subtracted, so only elements that moved on their own are reported ([src/compare.js:207-227](src/compare.js#L207-L227)).

---

## 5. Complete Execution Workflow

### 5.1 Step by step

1. **Connect Figma.** The user pastes a personal access token, which is validated with `GET /v1/me`, or completes OAuth 2.0. Credentials are held in an in-memory session keyed by an `HttpOnly` cookie ([server.js:21-101](server.js#L21-L101)).
2. **Submit the audit.** The UI posts the testing URL, optional login, Figma link, navigation mode, selected checks, device, limits and optional custom selectors to `POST /api/audit`. The server validates URLs, the Figma link and the step list, clamps the limits and creates a job ID ([server.js:107-149](server.js#L107-L149)).
3. **Open the live stream.** The UI subscribes to `GET /api/audit/:id/events` (Server-Sent Events). Earlier events are replayed so a late subscriber still sees the whole log ([server.js:177-187](server.js#L177-L187)).
4. **Load the design** (stage `figma`). The engine parses the file key and node ID, fetches the node tree, expands pages and sections into screens (max 40), extracts every visible text layer (font, size, weight, line height, letter spacing, color, alignment, auto-resize, text case) and every container (auto-layout gap, radius, solid fill), then exports PNGs of the frames ([src/figma.js:139-161](src/figma.js#L139-L161)).
5. **Choose the viewport.** Desktop or mobile is chosen from the Figma frame widths (under 600 px means phone) unless overridden. The width is taken from the matching frame so screenshots line up 1:1 with the Figma export ([src/audit.js:21-29](src/audit.js#L21-L29)).
6. **Launch the browser.** Chromium starts with `deviceScaleFactor: 1`, optional mobile emulation, and a CDP screencast streaming to the UI ([src/agent.js:609-621](src/agent.js#L609-L621)).
7. **Capture the login screen and sign in** (stage `login`). The login page is captured if requested, then the login runs: email detection → Continue → wait for password (with OTP and error detection) → Sign in → verify the app left the login page ([src/agent.js:140-199](src/agent.js#L140-L199)).
8. **Navigate** (stage `screens`) using the selected mode (Section 3.2). For every screen:
   - detect and tag an open popup ([src/modal.js:4-67](src/modal.js#L4-L67));
   - collect every visible text, input placeholder, select label and button value with computed styles, line-box-accurate bounds and its ancestor container chain ([src/agent.js:202-337](src/agent.js#L202-L337));
   - read the font Chrome actually rendered through CDP ([src/agent.js:340-360](src/agent.js#L340-L360));
   - take a full-page screenshot;
   - run a quick comparison so the UI can show the matching Figma frame and the top issues while the run continues ([src/audit.js:31-35](src/audit.js#L31-L35)).
9. **Test interactions** (crawl mode). Each click runs inside a "bucket" that records network failures, JavaScript errors, new tabs and request count. The outcome is classified (navigated, popup, new content, nothing happened). Popups are tested for Esc and close-button dismissal. The page is reloaded before the next click to undo state ([src/crawler.js:166-231](src/crawler.js#L166-L231)).
10. **Compare** (stage `compare`). For each screen the engine picks a frame, matches texts, then runs text, spacing, alignment, container, modal and content checks. Only enabled check groups are counted. It computes a per-screen and overall design-match score as `(checks − failed) / checks` ([src/compare.js:322-458](src/compare.js#L322-L458)).
11. **Pixel diff.** Where the Figma export and the screenshot widths agree within 2 px, `pixelmatch` produces a diff image and a pixel-match percentage ([src/visual.js:31-43](src/visual.js#L31-L43)).
12. **Export** (stage `report`). The engine writes the HTML report, renders the annotated PNGs and the PDF with Playwright, then saves `report.json` ([src/export.js:157-184](src/export.js#L157-L184), [src/audit.js:45-48](src/audit.js#L45-L48)).
13. **Finish.** A `done` event carries the report to the UI viewer. On failure, a `fail` event carries the message and an error screenshot. If at least one screen was captured before the failure, the run returns a partial report with a warning instead ([server.js:163-172](server.js#L163-L172), [src/agent.js:682-691](src/agent.js#L682-L691)).

### 5.2 Architecture diagram

```mermaid
flowchart TD
    U[User in browser] -->|Setup form| UI[Web UI<br/>public/app.js]
    UI -->|POST /api/audit| S[Express server<br/>server.js]
    UI <-->|SSE: log, stage, shot, frame,<br/>done, fail| S
    S -->|token / OAuth 2.0| FA[(Figma REST API)]

    S -->|runAudit| A[Audit orchestrator<br/>src/audit.js]

    A -->|1. loadDesign| F[Figma reader<br/>src/figma.js]
    F -->|nodes, styles,<br/>auto-layout| FA
    F -->|frame PNG export| FA

    A -->|2. runAgent| AG[Browser agent<br/>src/agent.js]
    AG -->|Playwright| CH[Chromium]
    AG -.CDP screencast and<br/>rendered fonts.-> CH
    AG --> LG[Login engine<br/>two-step, OTP, errors]
    AG --> NAV{Navigation mode}
    NAV -->|crawl| CR[Click-everything crawler<br/>src/crawler.js]
    NAV -->|walk / explore / steps / none| AG
    CR --> MD[Popup detector and<br/>close tester<br/>src/modal.js]
    AG --> CAP[Screen capture:<br/>computed styles, boxes,<br/>screenshot]

    A -->|3. buildReport| C[Comparison engine<br/>src/compare.js]
    CAP --> C
    F --> C
    A -->|4. addVisualDiffs| V[Pixel diff<br/>src/visual.js + pixelmatch]
    A -->|5. exportReport| E[Report exporter<br/>src/export.js]
    E --> R[(reports/run-id/<br/>report.json, report.html,<br/>report.pdf, PNGs)]
    R -->|GET /api/reports| UI
```

### 5.3 Run sequence

```mermaid
sequenceDiagram
    participant UI as Web UI
    participant S as server.js
    participant A as audit.js
    participant F as Figma API
    participant B as Chromium (Playwright)
    UI->>S: POST /api/audit
    S-->>UI: { id }
    UI->>S: GET /api/audit/:id/events (SSE)
    S->>A: runAudit()
    A->>F: GET nodes + images
    A->>B: launch, goto testUrl
    B-->>UI: screencast frames (live)
    A->>B: login, navigate, capture
    loop each screen
        B-->>A: texts, containers, screenshot
        A-->>UI: shot event (matched frame, top issues)
    end
    A->>A: compare + pixel diff
    A->>B: render annotated PNGs + PDF
    A-->>UI: done event (report)
```

---

## 6. Engineering Architecture

### 6.1 Folder structure

```
ai/QAAutmati0n/
├── server.js            Express API, sessions, Figma auth, audit jobs, SSE, report listing (209 lines)
├── src/
│   ├── audit.js         Orchestrator: design → agent → compare → pixel diff → export (54)
│   ├── figma.js         Figma REST client, design-spec extraction, frame export (163)
│   ├── agent.js         Playwright agent: login, capture, walk/explore/steps, screencast (698)
│   ├── crawler.js       "Click everything" crawler with network/JS error capture (245)
│   ├── modal.js         Popup detection and Esc / close-button testing (105)
│   ├── compare.js       Matching, 30 issue categories, scoring, messages (460)
│   ├── visual.js        Pixel diff with pixelmatch (45)
│   └── export.js        HTML, PDF and annotated screenshot generation (186)
├── public/              Single-page UI: index.html (327), app.js (795), style.css (576)
├── demo/server.js       Sample app with seeded defects (197)
├── reports/             Run outputs (git-ignored)
├── linkedin-screenshots/
├── .env.example         PORT, HOST, Figma OAuth settings (no secrets)
└── package.json
```

### 6.2 Reusable components

| Component | Reuse | Evidence |
|---|---|---|
| `settle(page)` | Single "page is ready" routine: DOM loaded, network idle (8 s cap), fonts ready, 600 ms buffer | [src/agent.js:16-21](src/agent.js#L16-L21) |
| `customTarget()` | Shared "custom selector, else auto-detect" logic for email, password, login and Next | [src/agent.js:30-41](src/agent.js#L30-L41) |
| `answerQuestions()` | Shared by walk and crawl modes | [src/agent.js:430-447](src/agent.js#L430-L447), [src/crawler.js:169](src/crawler.js#L169) |
| `captureScreen()` | Single capture pipeline passed to every navigation mode | [src/agent.js:623-638](src/agent.js#L623-L638) |
| `findModal()` / `testModalClose()` | Used by both the capture step and the crawler | [src/modal.js:83-105](src/modal.js#L83-L105) |
| `compareStep()` | Used for live previews during the run and for the final report | [src/audit.js:32](src/audit.js#L32), [src/compare.js:440](src/compare.js#L440) |
| `overlay()` / `BASE_CSS` | Shared by HTML report and annotated PNGs | [src/export.js:16-41](src/export.js#L16-L41) |

### 6.3 Page Object Model

**Not used.** The tool is built to run against *unknown* applications, so it cannot ship page objects. It relies on **runtime discovery** instead: functions that run inside the page (`captureInPage`, `planAnswersInPage`, `discoverInPage`, `markModalInPage`) tag elements with `data-qa-*` attributes, and Playwright then targets those tags (`[data-qa-act="n"]`, `[data-qa-click="n"]`, `[data-qa-next]`, `[data-qa-close]`). For an application-agnostic agent this is the right design choice, and the interview answer should explain it that way.

### 6.4 Test runner

There is no test runner. `src/audit.js` is a custom orchestrator called from the API. Jobs are started by `POST /api/audit` and run asynchronously. Progress is pushed through SSE ([server.js:149-174](server.js#L149-L174)).

### 6.5 Browser lifecycle management

- One Chromium instance per audit, plus a short-lived instance for PDF/PNG export ([src/agent.js:610](src/agent.js#L610), [src/export.js:163](src/export.js#L163)).
- One context per audit, with viewport, `deviceScaleFactor: 1`, `ignoreHTTPSErrors` and optional mobile emulation ([src/agent.js:612-617](src/agent.js#L612-L617)).
- `finally` blocks stop the screencast, detach CDP sessions and close the browser even on failure ([src/agent.js:692-695](src/agent.js#L692-L695), [src/export.js:179-181](src/export.js#L179-L181)).
- New tabs opened by clicks are recorded and closed immediately ([src/crawler.js:102-106](src/crawler.js#L102-L106)).
- The `page` event listener is removed after crawling ([src/crawler.js:236-238](src/crawler.js#L236-L238)).

### 6.6 State management

| State | Mechanism | Evidence |
|---|---|---|
| User session | `Map<sid, session>`, 48-character random ID in an `HttpOnly; SameSite=Lax` cookie | [server.js:22-35](server.js#L22-L35) |
| Job events | Event array plus listener set; replay for late subscribers; job removed 30 minutes after it ends | [server.js:150-172](server.js#L150-L172) |
| Crawl state | URL queue, `queued` set, visited-state fingerprints (URL + first 6,000 characters of body text), `navDone` set for navigation buttons, per-action event bucket | [src/crawler.js:81-108](src/crawler.js#L81-L108) |
| Element re-identification across reloads | `tag|name` key plus occurrence index `nth` | [src/crawler.js:44-48](src/crawler.js#L44-L48), [src/crawler.js:171](src/crawler.js#L171) |
| UI form | `localStorage` (password excluded) | [public/app.js:101](public/app.js#L101) |

### 6.7 Error handling

- **Partial results:** if a run fails after at least one screen, the captured screens are still reported with `stoppedEarly` ([src/agent.js:682-691](src/agent.js#L682-L691)).
- **Error screenshot:** saved on any failure and shown in the UI ([src/agent.js:683](src/agent.js#L683), [server.js:167](server.js#L167)).
- **Graceful degradation:** rendered-font detection, Figma image export, pixel diff and PDF export each catch their own errors and log a warning instead of failing the run ([src/agent.js:355-357](src/agent.js#L355-L357), [src/figma.js:134-136](src/figma.js#L134-L136), [src/visual.js:37-39](src/visual.js#L37-L39), [src/export.js:177-178](src/export.js#L177-L178)).
- **Actionable messages:** login and Figma errors explain what to change ([src/agent.js:146](src/agent.js#L146), [src/agent.js:169](src/agent.js#L169), [src/figma.js:28-33](src/figma.js#L28-L33)).
- **Input validation:** URL protocol, Figma host and node ID, enum whitelists, numeric clamping, step count and length limits, 1 MB JSON body limit ([server.js:19](server.js#L19), [server.js:107-147](server.js#L107-L147)).

### 6.8 Logging

- Leveled, structured events (`info`, `warn`, `success`) with timestamps, plus `stage`, `shot` and `frame` events streamed over SSE ([server.js:152-161](server.js#L152-L161)).
- The login email is masked in logs (`d***@domain`) ([src/agent.js:148](src/agent.js#L148)).
- Server-side `console.error` for failed audits and OAuth errors.
- There is no log persistence or log library.

### 6.9 Configuration management

- `.env` loaded with `process.loadEnvFile()`; `.env.example` documents `PORT`, `HOST`, `BASE_URL`, `FIGMA_CLIENT_ID`, `FIGMA_CLIENT_SECRET`, `FIGMA_OAUTH_SCOPES` ([.env.example](.env.example)). `.env` is git-ignored.
- Per-run configuration comes from the UI form (mode, checks, device, limits, selectors).
- Comparison tolerances and thresholds are code constants ([src/compare.js:2-4](src/compare.js#L2-L4)).
- The server binds to `localhost` by default ([server.js:12](server.js#L12)).

### 6.10 Multi-project support

Partial. Any target URL and any Figma file can be audited per run, and the last 30 reports are listed ([server.js:189-198](server.js#L189-L198)). There are no saved project profiles, per-project settings or workspaces. Remembered form values cover one setup only.

### 6.11 CI/CD integration

**None.** There is no `.github/workflows`, no Dockerfile, no CLI entry point and no exit-code contract. Audits can only be started from the web UI.

---

## 7. Verified Metrics

All figures below were computed during this audit from files on disk.

### 7.1 Source files and lines of code

| Area | Files | Total lines | Non-blank, non-comment lines |
|---|---|---|---|
| Server (`server.js`) | 1 | 209 | 183 |
| Engine (`src/`) | 8 | 1,956 | 1,726 |
| Web UI (`public/`) | 3 | 1,698 | 1,561 |
| Demo app (`demo/`) | 1 | 197 | 180 |
| **Total source** | **13** | **4,060** | **3,650** |
| README | 1 | 87 | n/a |

Largest module: `src/agent.js` (698 lines). Runtime dependencies: 4.

### 7.2 Test inventory

| Metric | Value | Note |
|---|---|---|
| Automated test files (unit/integration) for the tool itself | **0** | No `*.test.*`, `*.spec.*` or runner config |
| Test suites | **0** | |
| Check groups available per audit | 8 | [src/compare.js:7-16](src/compare.js#L7-L16) |
| Issue categories detectable | 30 | Same source |
| Navigation modes | 5 | Section 3.2 |
| Login modes | 3 | `two-step`, `auto`, `one-step` |
| Device modes | 3 | `auto`, `desktop`, `mobile` |
| Report formats | 5 | JSON, HTML, PDF, annotated PNG, pixel-diff PNG |
| Seeded defects in the demo app | 6 | Wrong popup font, wrong popup width, popup ignoring Esc, popup with no close control, export endpoint returning HTTP 500, button with no action ([demo/server.js:55-90](demo/server.js#L55-L90)) |

The tool generates its checks at run time. A "check" below means one comparison counted toward the design-match score, not a hand-written test case.

### 7.3 Supported browsers

| Browser | Status |
|---|---|
| Chromium (desktop viewport) | ✅ Used in every run |
| Chromium with mobile emulation (Pixel 7 user agent, touch) | ✅ Used in 1 stored run |
| Firefox, WebKit/Safari | ❌ Not supported |

### 7.4 Historical execution results

There are 12 run folders in `reports/`, from two dates, against two distinct external hosts (identities withheld). Duration is measured from the run ID timestamp (UTC start) to the last file written.

| # | Date | Mode | Viewport | Screens | Clicks | Checks | Issues (High / Med / Low) | Design match | Pixel match | Duration | Outcome |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 15 Oct | n/a | n/a | 0 | n/a | n/a | n/a | n/a | n/a | 96 s | Failed before first screen (error screenshot only) |
| 2 | 15 Oct | n/a | n/a | 0 | n/a | n/a | n/a | n/a | n/a | 73 s | Failed before first screen |
| 3 | 15 Oct | n/a | n/a | 0 | n/a | n/a | n/a | n/a | n/a | 65 s | Failed before first screen |
| 4 | 15 Oct | walk | 1710 px | 1 | n/a | 211 | 20 (0/20/0) | 91% | 97.9% | 126 s | Stopped early: invalid custom selector |
| 5 | 15 Oct | explore | 1710 px | 1 | n/a | 211 | 20 (0/20/0) | 91% | 97.9% | 59 s | Stopped early: invalid custom selector |
| 6 | 15 Oct | explore | 1710 px | 1 | n/a | 211 | 20 (0/20/0) | 91% | 97.9% | 47 s | Stopped early: invalid custom selector |
| 7 | 15 Oct | crawl | 1710 px | 1 | 0 | 242 | 20 (0/20/0) | 92% | 97.9% | 38 s | Stopped early: invalid custom selector |
| 8 | 15 Oct | crawl | 1710 px | 1 | 0 | 242 | 20 (0/20/0) | 92% | 97.9% | 42 s | Stopped early: invalid custom selector |
| 9 | 15 Oct | crawl | 1710 px | 1 | 0 | 242 | 21 (0/21/0) | 91% | 98.0% | 33 s | Stopped early: login email field not found |
| 10 | 15 Oct | crawl | 1710 px | 3 | 1 | 434 | 53 (14/39/0) | 88% | 98.2% | 40 s | **Completed** |
| 11 | 8 Dec | crawl | 1366 px | 9 | 25 | 6 | 2 (0/1/1) | 83% | 59.5% | 211 s | **Completed** |
| 12 | 8 Dec | crawl | 440 px (mobile) | 9 | 24 | 886 | 277 (49/215/13) | 69% | 69.3% | 81 s | **Completed** |

**Totals across the 9 runs that produced a report:** 27 screens captured, 50 clicks tested, 2,685 design checks evaluated, 453 differences reported (excluding informational "Not in Figma" items).

**Execution duration (runs with a report):** 33 s to 211 s; median 47 s.

**Figma frames read per run:** 33 (15 Oct), 40 (8 Dec desktop; the `MAX_FRAMES = 40` cap was reached), 3 (8 Dec mobile).

### 7.5 Passed and failed checks

The design-match score is `(checks − failed checks) / checks` ([src/compare.js:436](src/compare.js#L436)).

| Run | Checks | Failed | Passed | Score |
|---|---|---|---|---|
| 10 (15 Oct, 3 screens) | 434 | 53 | 381 | 88% |
| 11 (8 Dec, desktop) | 6 | 1 | 5 | 83% |
| 12 (8 Dec, mobile) | 886 | 277 | 609 | 69% |

**Interpretation caveats:**
- In run 11, 8 of 9 screens and in run 12, 7 of 9 screens had **no matching Figma frame**: the linked Figma file did not contain designs for most of the crawled screens. Their scores describe only 1 or 2 screens.
- The 59.5% pixel match in run 11 comes from a screen whose frame coverage was only 25%, the minimum threshold. It most likely reflects a loose frame match, not 40% broken pixels.
- Runs 4 to 9 re-audited the same single screen and produced near-identical results (20 to 21 medium issues). They are best read as repeatability evidence, not as separate coverage.

### 7.6 Confirmed defects

| Finding | Evidence | Status |
|---|---|---|
| A password-change dialog in the target app closes with its Cancel button but **not with Esc** | Reported as "Modal close" in both 8 Dec runs (desktop and mobile) | **Tool-reported and reproduced in 2 independent runs.** No triage or ticket in the repository. |
| 18 buttons per run produced no visible change and no network or JavaScript activity | "No response" in both 8 Dec runs | **Candidates only.** Could be real dead controls or expected no-op controls; needs human review. |
| 453 design differences (font family, spacing, line height, color, etc.) | Report JSON files | **Tool-reported, not triaged.** No record shows which were accepted as bugs. |

**Verified number of confirmed defects (human-triaged): not available.** Do not claim a defect count on your CV beyond "identified N design differences" unless you have triage records elsewhere.

### 7.7 Test coverage

No code-coverage tooling is configured and no coverage report exists. **Code coverage: not available.**
Application coverage per run is limited by `maxSteps` (default 10 screens) and `maxClicks` (default 80) ([server.js:135-138](server.js#L135-L138)).

### 7.8 Verified time savings

**Not available.** The repository holds no manual-QA baseline, timesheet or before/after measurement. The only verifiable figure is that automated audits finished in 33 to 211 seconds. A manual design review of nine screens would take longer, but the difference has not been measured, so do not put a percentage on your CV.

---

## 8. Engineering Challenges

### 8.1 Matching a design to a live page with no shared identifiers

**Problem:** Figma layers and DOM elements share no IDs. Copy differs slightly ("Social media" vs "Social networks"), layouts shift at other widths, and one Figma section can hold dozens of screens.
**Solution:** normalized bigram similarity with a position penalty and greedy one-to-one assignment; a second position-based pass for reworded text; per-screen frame selection by match coverage with a width penalty; a rule that a single linked frame is always used ([src/compare.js:34-129](src/compare.js#L34-L129), [src/compare.js:330-341](src/compare.js#L330-L341)).
**Business value:** one Figma link can cover a whole application, and copy changes are reported as "Text content" issues instead of breaking the match.

### 8.2 Detecting fonts that never loaded

**Problem:** CSS can declare `Inter` while the browser silently paints a fallback, so comparing computed styles alone misses the bug.
**Solution:** use CDP `CSS.getPlatformFontsForNode` to read the font family that painted the most glyphs, then distinguish "Font not loaded" (declared correctly, rendered wrongly) from "Font family" (declared wrongly) ([src/agent.js:340-360](src/agent.js#L340-L360), [src/compare.js:141-149](src/compare.js#L141-L149)).
**Business value:** catches a common production issue (missing web-font files, CSP or CORS problems) that visual review often misses.

### 8.3 Measuring text the way Figma does

**Problem:** an element's bounding box includes padding and block width, while a Figma text layer's bounds follow its line boxes. Spacing comparisons would be wrong by default.
**Solution:** build text boxes from `Range.getClientRects()` line boxes adjusted to the computed line height; compute input content boxes without padding and borders; normalize all colors to RGBA through a 1×1 canvas ([src/agent.js:206-214](src/agent.js#L206-L214), [src/agent.js:254-269](src/agent.js#L254-L269), [src/agent.js:313-319](src/agent.js#L313-L319)).
**Business value:** spacing and padding findings are accurate to ±2 px, which keeps false positives low enough that developers trust the report.

### 8.4 Logging into unknown applications

**Problem:** real login pages use two-step flows, unlabeled React inputs, off-screen password fields for password managers, inputs that ignore programmatic `fill()`, OTP screens and inline errors.
**Solution:** layered field-detection strategies; login-button ranking within the same form; `fill` with a keystroke fallback; on-screen and editable checks for the password field; polling for the password step that exits early on OTP or error text; clear stop reasons ([src/agent.js:45-199](src/agent.js#L45-L199)).
**Business value:** works on many applications without per-app scripting. When it cannot continue, it says why, which saves debugging time.

### 8.5 Crawling an application safely

**Problem:** clicking "everything" can log the agent out, delete data or spend money, and every click changes page state.
**Solution:** a denylist (delete, remove, log out, pay, checkout, unsubscribe, cancel subscription, close account and others); form submission only when explicitly allowed; page reload to reset state before each click; a `tag|name|nth` key to find the same element again after reload; navigation buttons clicked once; state fingerprints to avoid duplicate screens; budgets on screens and clicks ([src/crawler.js:8](src/crawler.js#L8), [src/crawler.js:11-51](src/crawler.js#L11-L51), [src/crawler.js:166-172](src/crawler.js#L166-L172)).
**Business value:** an unattended exploratory pass that can run against a staging account with little risk.

### 8.6 Attributing failures to the action that caused them

**Problem:** network errors and JavaScript exceptions are page-wide events. Tying them to a specific click is not trivial.
**Solution:** an event "bucket" opened just before each click and closed after it settles. Same-origin 4xx/5xx responses, `pageerror` events, XHR/fetch counts and new tabs are collected into that bucket. "No response" is reported only when nothing changed **and** no request was made ([src/crawler.js:91-106](src/crawler.js#L91-L106), [src/crawler.js:177-231](src/crawler.js#L177-L231)).
**Business value:** each functional defect names the exact control that triggered it ("Clicking 'Export data' called GET /api/export, which failed with 500").

### 8.7 Finding popups that have no ARIA markup

**Problem:** many custom modals have no `role="dialog"`, and libraries put the role on a full-screen backdrop rather than the card.
**Solution:** ARIA-first detection; descent from full-screen wrappers to the largest child card; a layout fallback (fixed position with a semi-transparent backdrop or backdrop filter, or a fixed card with shadow and z-index) that excludes off-center widgets such as chat bubbles and toasts; then tests that Esc and the close control dismiss the popup ([src/modal.js:4-103](src/modal.js#L4-L103)).
**Business value:** accessibility-relevant defects (a dialog that cannot be dismissed with the keyboard) were found in a real application. See Section 7.6.

### 8.8 Recovering from bad user input, as the run history shows

**Problem:** five stored runs from 15 October stopped early because browser autofill had typed an email address into a CSS-selector field, and Playwright rejected the selector.
**Solution:** the current code validates every custom selector before use and falls back to auto-detection with a warning ([src/agent.js:568-582](src/agent.js#L568-L582)); the UI also refuses to restore saved selector values that do not look like selectors ([public/app.js:107](public/app.js#L107)).
**Business value:** this is a documented production-to-fix cycle, a strong story for interviews.

### 8.9 Fair scoring

**Problem:** a score that counts checks the user switched off would be misleading.
**Solution:** a tally object counts checks only for enabled groups, and the score is computed from that tally ([src/compare.js:24-27](src/compare.js#L24-L27)).

### 8.10 Live visibility of an unattended agent

**Problem:** users do not trust a black box that runs for minutes.
**Solution:** a CDP screencast throttled to about 4 frames per second, streamed over SSE together with stages, logs and per-screen previews, with event replay for late subscribers ([src/agent.js:585-597](src/agent.js#L585-L597), [server.js:177-187](server.js#L177-L187)).

### 8.11 Security-conscious defaults

Figma tokens and passwords stay in server memory. The server binds to `localhost`. The session cookie is `HttpOnly` and `SameSite=Lax`. OAuth uses a `state` parameter against CSRF. Report IDs are passed through `path.basename()` to prevent path traversal. The email is masked in logs. HTML output is escaped ([server.js:12](server.js#L12), [server.js:32](server.js#L32), [server.js:83](server.js#L83), [server.js:201](server.js#L201), [src/agent.js:148](src/agent.js#L148), [src/export.js:6](src/export.js#L6)).

---

## 9. Professional Documentation

> All metrics used below come from Section 7. Nothing in this section claims AI, cross-browser, CI/CD or measured time savings, because the evidence does not support those claims.

### 9.1 Detailed project description

**Design QA Agent: automated Figma-to-production design and functional audit**

Design QA Agent is a self-hosted web tool that checks whether a live web application matches its Figma design. Given a testing URL, an optional test account and a Figma link, it reads the design through the Figma REST API, then drives Chromium with Playwright to sign in, navigate the application and capture every screen and popup. On each screen it reads the computed styles of every visible text and container, plus the font Chrome actually rendered (through the Chrome DevTools Protocol), and compares them with the matching Figma frame across 30 issue categories: typography, colors, spacing, alignment, padding, size, corner radius, copy, missing elements and popup dimensions.

Five navigation modes cover different products: a safe "click everything" crawler, a forward walk for surveys and onboarding wizards, a link explorer, user-defined steps, and a single-page check. The crawler also performs functional checks: broken links, server errors and failed requests caused by a click, JavaScript exceptions, unresponsive buttons, and popups that cannot be dismissed with Esc or their close button. Destructive actions such as delete, log out and checkout are never clicked.

Each run produces a JSON, HTML and PDF report with side-by-side annotated screenshots, a plain-language explanation of every difference, a design-match score, a pixel-match score with a diff image, and an interactive viewer with swipe, overlay and pixel-diff modes. Runs stream live to the browser through Server-Sent Events, including a real-time view of the automated browser.

**Stack:** Node.js, Express 5, Playwright, Chrome DevTools Protocol, Figma REST API and OAuth 2.0, pixelmatch, pngjs, Server-Sent Events, vanilla JavaScript/HTML/CSS.

### 9.2 Two-line CV summary

> Built a Node.js + Playwright design-QA agent that signs into web apps, crawls screens and popups, and compares live computed styles with Figma designs across 30 issue categories, producing annotated PDF/HTML reports.
> Added functional checks for broken links, server and JavaScript errors, dead buttons and non-dismissible popups; one mobile run evaluated 886 checks across 9 screens and 24 clicks in 81 seconds.

### 9.3 Six ATS-friendly achievement bullets

- Designed and built a **test automation tool** in **JavaScript (Node.js)** and **Playwright** (about 4,000 lines) that compares live web applications against **Figma** designs across **30 issue categories**, covering typography, color, spacing, alignment, sizing and content.
- Implemented a **Figma-to-DOM matching algorithm** (bigram text similarity, position scoring, automatic frame selection, page-shift compensation) that lets one Figma link cover many screens without manual mapping.
- Built a **safe autonomous crawler** that clicks buttons, tabs and menus, fills forms and records **broken links, HTTP 4xx/5xx errors, JavaScript exceptions and unresponsive controls**, with a denylist that prevents destructive actions.
- Automated **authentication workflows** for unknown applications (two-step and one-page login, React-input fallback, OTP and error detection) with clear, actionable failure messages.
- Generated **automated test reports** (JSON, HTML, PDF, annotated screenshots, **pixel-diff visual comparison** with pixelmatch) and a live dashboard streamed over **Server-Sent Events**, including a **Chrome DevTools Protocol** browser screencast.
- Ran the tool against two external applications: **9 completed audits**, **2,685 design checks**, **453 reported differences**, and a keyboard-accessibility defect in a dialog reproduced in both desktop and **mobile-emulated** runs.

### 9.4 One-page CV version

> **Design QA Agent: Figma-to-Production Test Automation Tool** | Personal project | Oct to Dec 2026
> *Node.js · Playwright · Chrome DevTools Protocol · Figma REST API · OAuth 2.0 · Express · pixelmatch · SSE*
>
> - Built a self-hosted QA tool that signs into a web app, navigates it unattended and compares every screen and popup with the Figma design across 30 issue categories.
> - Wrote a text-similarity and position-based matching engine that maps Figma layers to DOM elements and selects the right design frame automatically.
> - Added rendered-font detection through CDP to catch web fonts that silently fall back.
> - Built a safe click-everything crawler that reports broken links, server and JavaScript errors, dead buttons and non-dismissible popups, attributed to the exact control clicked.
> - Delivered annotated PDF/HTML reports, design-match and pixel-match scores, and a live dashboard with real-time browser streaming.
> - Results: 9 completed audits on 2 external apps; up to 886 checks per run; run times from 33 to 211 seconds.

### 9.5 LinkedIn project description

> **Design QA Agent: does the live app actually match the Figma design?**
>
> Designers hand over pixel-perfect Figma files, and somewhere between design and production a font falls back, a gap grows by 6px, or a button turns the wrong shade. Checking that by hand, screen by screen, is slow and rarely complete.
>
> So I built a tool that does it automatically. You give it a testing link, a test account and a Figma link. It:
> 🔐 signs in (two-step logins included, and it tells you clearly when an OTP blocks it)
> 🧭 navigates the app on its own: clicking every safe button, tab and menu, walking through forms, or following your steps
> 🔍 compares every screen and popup with the matching Figma frame: font family (including fonts that failed to load), size, weight, line height, colors, spacing, alignment, padding, sizes, corner radius and copy
> 🐞 flags broken links, server errors, JavaScript errors, dead buttons and popups you cannot close with Esc
> 📄 produces a PDF/HTML report with annotated screenshots, a design-match score and a pixel diff
>
> Under the hood: Node.js, Playwright, the Chrome DevTools Protocol, the Figma REST API and Server-Sent Events for a live view of the browser while it works.
>
> In one mobile run it evaluated 886 checks across 9 screens and 24 clicks in about 81 seconds.
>
> #QAAutomation #Playwright #TestAutomation #DesignQA #Figma #SDET #NodeJS

### 9.6 Fiverr and Upwork portfolio descriptions

**Fiverr gig: "I will audit your website against your Figma design with automated Playwright testing"**

> Is your live site really matching your Figma design? I run an automated design-QA audit with my own Playwright-based tool, which compares your web app screen by screen with your Figma frames.
>
> **You get:**
> - A PDF and HTML report with Figma and live screenshots side by side and numbered markers on every difference
> - Checks for font family (including fonts that failed to load), font size, weight, line height, colors, spacing, alignment, padding, sizes, corner radius and text content
> - Popup checks: size, corner radius, and whether it closes with Esc and its close button
> - Optional functional pass: broken links, server errors, JavaScript errors and buttons that do nothing
> - Desktop or mobile-emulated view
>
> **I need:** a staging URL, a test account (without 2-step verification) and view access to the Figma file.

**Upwork portfolio entry**

> **Title:** Automated Figma-to-Production Design QA Tool (Playwright, Node.js)
> **Role:** Sole developer
> **Description:** Built a self-hosted QA automation tool that logs into a web application, navigates it on its own and compares every screen with the Figma design through the Figma REST API. It checks typography (including rendered-font fallback through the Chrome DevTools Protocol), colors, spacing, alignment, sizes and copy across 30 issue categories, and runs a safe click-everything pass that catches broken links, HTTP errors, JavaScript errors and non-dismissible popups. Output: annotated PDF/HTML reports, design and pixel match scores, and a live dashboard.
> **Skills:** Playwright · JavaScript · Node.js · Test Automation · QA Automation · Figma API · Visual Testing · Express.js · Chrome DevTools Protocol

### 9.7 Technical skills demonstrated

| Area | Skills (with evidence) |
|---|---|
| Test automation | Playwright locators (`getByRole`, `getByLabel`, `getByText`), auto-waits and timeouts, full-page screenshots, mobile emulation, PDF generation |
| Browser internals | Chrome DevTools Protocol (CSS domain, DOM domain, Page screencast), computed styles, Range line boxes, `checkVisibility`, shadow and portal handling for modals |
| Test design | Tolerance-based assertions, severity model, check grouping, scoring, false-positive reduction (page-shift median, status-bar filtering, fixed-height text exclusion) |
| Algorithms | Bigram Dice similarity, greedy bipartite matching, lowest common ancestor in the DOM, breadth-first crawl with state fingerprinting |
| Functional QA | Broken-link detection, network failure attribution, JavaScript error capture, modal accessibility (Esc and close control) |
| API integration | Figma REST API, OAuth 2.0 authorization-code flow, error mapping for 401/403/404/429 |
| Back end | Express 5, Server-Sent Events, in-memory sessions, input validation, asynchronous job orchestration |
| Front end | Vanilla JavaScript single-page app, live log and stream view, swipe/overlay/pixel-diff viewer, keyboard navigation |
| Image processing | pixelmatch, pngjs cropping and diffing |
| Security | Secret handling, `HttpOnly` cookies, CSRF `state`, path-traversal guard, HTML escaping, localhost binding |
| Product thinking | Demo app with seeded defects, actionable error messages, partial-result recovery |

### 9.8 Freelancing service opportunities

1. **Figma-vs-live design QA audits**: a one-off or per-release report for agencies and startups before a launch.
2. **Playwright test automation setup**: building end-to-end suites with the login and navigation techniques shown here.
3. **Smoke and exploratory crawls of staging**: broken links, 5xx errors, JavaScript exceptions, dead buttons.
4. **Popup and keyboard-dismissal checks**: a narrow accessibility check for dialogs (not a full WCAG audit).
5. **Custom QA tooling**: internal dashboards and report generators (HTML/PDF) for QA teams.
6. **Visual testing consulting**: pixel-diff and tolerance strategy, cutting false positives.

### 9.9 Fifteen technical interview questions with answers

**1. How does the tool decide which Figma frame belongs to a live screen?**
It scores every frame by how many of its text layers strongly match (similarity ≥ 0.85) live texts, using `2 × strong / (figmaTexts + liveTexts)`. Frames whose width differs from the viewport by more than 50 px get half the score. If the best frame covers less than 25% of its texts, the screen is reported as unmatched and the closest frame is named. If the user linked exactly one frame, that frame is always used. (`pickFrame`, `compareDesign` in `src/compare.js`)

**2. Why not compare element bounding boxes directly with Figma text bounds?**
A block element's box includes padding and full container width, while Figma's text bounds follow the glyph lines. I build text boxes from `Range.getClientRects()`, centered on each line and sized to the computed line height, so live and Figma boxes are measured the same way.

**3. How do you detect a web font that failed to load?**
Computed `font-family` only shows what CSS asked for. Through a CDP session I call `CSS.getPlatformFontsForNode` for each captured element and take the family that rendered the most glyphs. If the declared font matches Figma but the rendered one does not, the issue is "Font not loaded"; otherwise it is "Font family".

**4. How do you avoid reporting every element as misaligned when the page is centered at a different width?**
I compute each element's horizontal offset from its Figma position (by left edge, center or right edge depending on the Figma alignment), take the median as the page-level shift, and report only elements whose offset differs from the median by more than 4 px.

**5. How does the crawler avoid destructive actions?**
A regex denylist (delete, remove, log out, unsubscribe, pay, checkout, cancel subscription, close account and others) filters both element names and link URLs. Submit buttons inside forms are skipped unless the user allows them. External links are not followed.

**6. How do you know which click caused a 500 error?**
Before each click I open a fresh "bucket", and listeners for `response`, `request` and `pageerror` write only into the current bucket. After the page settles I close it. Each failure is attached to the clicked element and to the screen where it lives.

**7. How do you click the same element again after reloading the page?**
Elements are re-discovered after each reload and identified by `tagName|accessibleName` plus the occurrence index `nth`. The in-page script tags candidates with `data-qa-click`, and Playwright clicks `[data-qa-click="i"]`.

**8. Why no Page Object Model?**
The tool targets applications it has never seen, so there are no pages to model in advance. It uses runtime discovery: functions run inside the page, classify elements by role, text and layout, and tag them with `data-qa-*` attributes for Playwright. In a project-specific suite I would use page objects.

**9. How does the login handle two-step forms and React inputs?**
It finds the email field by attributes, then label, then "@" placeholder, then the first text field. It fills the field and checks the value stuck; if not, it types keystrokes. It looks for an on-screen, editable password field. If none is present, it clicks the best login button in the same form, then polls for the password field while checking for OTP screens or error text, and stops with a specific message in either case.

**10. What is your flakiness strategy?**
There are no blind retries. A single `settle()` waits for DOM loaded, network idle (capped), `document.fonts.ready` and a short buffer. Targeted fallbacks exist for known failure modes (fill → keystrokes, click → force click, Continue → Enter). Every wait is bounded by a timeout, and a failure keeps the screens already captured.

**11. How is the design-match score computed, and why is it fair?**
Score = `(checks − failed) / checks`. Checks are counted only for the groups the user enabled, so turning off color checks removes them from both numerator and denominator. Informational "Not in Figma" items do not count as failures.

**12. When is the pixel diff valid?**
Only when the Figma export and the screenshot widths differ by 2 px or less, because the browser runs at `deviceScaleFactor: 1` with the viewport width taken from the frame. Both images are cropped to the common size and compared with pixelmatch at threshold 0.1. Otherwise the pixel diff is skipped with a warning.

**13. How do you detect modals that have no ARIA roles?**
First `dialog[open]`, `role="dialog"`, `role="alertdialog"` and `aria-modal`. If the match is full-screen, I descend to the largest visible child to reach the card. Without ARIA, I look for a fixed full-screen layer with a semi-transparent background or backdrop filter, or a fixed card with shadow and z-index, and discard anything far from the center (chat widgets, toasts).

**14. How are credentials protected?**
The Figma token and test password live only in server memory, inside a session referenced by a random `HttpOnly`, `SameSite=Lax` cookie. OAuth uses a `state` value. The server binds to localhost by default. The email is masked in logs, and the password is never written to `report.json` or `localStorage`.

**15. What would you improve next?**
Add a CLI with exit codes for CI pipelines, baseline-vs-new-run comparison for true regression testing, Firefox and WebKit support, Jira or GitHub issue export, an automated test suite for the comparison engine (it is pure functions, so easy to unit test), session expiry, and stripping user-supplied selector text from stored warnings.

---

## 10. Implementation Status

### 10.1 Fully implemented

- Figma connection by personal access token and by OAuth 2.0 ([server.js:44-101](server.js#L44-L101))
- Figma design extraction: texts, styles, auto-layout, fills, group-backed buttons, text case, frame export ([src/figma.js](src/figma.js))
- Login automation: two-step, one-step and auto modes, OTP and error detection ([src/agent.js:140-199](src/agent.js#L140-L199))
- Five navigation modes ([src/agent.js](src/agent.js), [src/crawler.js](src/crawler.js))
- Computed-style capture and rendered-font detection ([src/agent.js:202-360](src/agent.js#L202-L360))
- 30-category comparison engine with tolerances, severity and selectable check groups ([src/compare.js](src/compare.js))
- Popup detection and Esc / close-button testing ([src/modal.js](src/modal.js))
- Functional checks in crawl mode: broken links, 4xx/5xx, JavaScript errors, no response ([src/crawler.js](src/crawler.js))
- Pixel diff ([src/visual.js](src/visual.js))
- HTML, PDF, JSON and annotated PNG reports ([src/export.js](src/export.js))
- Live run view with SSE and CDP screencast; interactive report viewer ([public/app.js](public/app.js))
- Desktop and mobile-emulated viewports ([src/audit.js:21-29](src/audit.js#L21-L29))
- Demo application with seeded defects ([demo/server.js](demo/server.js))

### 10.2 Partially implemented

| Feature | What is missing |
|---|---|
| Responsive testing | One viewport per run; no breakpoint matrix |
| Visual regression | Design-vs-live only; no baseline-vs-build comparison |
| API testing | Passive response monitoring only |
| Form testing | Valid data only; no negative or boundary cases |
| Selector "self-healing" | Fallback to auto-detect, no learned repair |
| Natural-language steps | Two verbs (`open`, `click`) matched by visible text |
| Multi-project support | Any URL/Figma per run, but no saved project profiles |
| Mixed-style Figma text | Compared by base style only ([src/compare.js:163-165](src/compare.js#L163-L165)) |

### 10.3 Experimental features

No feature is flagged as experimental in code or documentation. The "Explore links" mode and the layout-based (non-ARIA) modal detection are the most heuristic parts and the most likely to need tuning per application.

### 10.4 Planned features

No roadmap, TODO list or issue tracker exists in the repository. The items in the answer to interview question 15 are **audit recommendations**, not documented plans.

### 10.5 Verified execution results

- 12 runs on disk; 9 produced reports; 3 completed without an early stop (Section 7.4).
- 27 screens captured, 50 clicks tested, 2,685 checks evaluated and 453 differences reported in total.
- Run durations: 33 to 211 seconds.
- One dialog-dismissal (Esc) defect reproduced in two runs on a real application.
- Mobile emulation exercised in one run (440 px viewport).

### 10.6 Unverified claims

| Claim | Status |
|---|---|
| The demo app's seeded defects are all detected | **Unverified.** No stored report from the demo app exists. |
| "Never clicks Delete / Log out / Pay" | Enforced by a regex denylist in code; not tested against a hostile or unusual naming scheme |
| README: "Passwords and Figma tokens are … never written to disk" | **True for passwords and tokens.** However, five stored `report.json` files contain a user email address inside a warning message, because the email had been autofilled into a selector field and the Playwright error text was saved as the warning. The login email is also remembered in browser `localStorage`. |
| Time saved versus manual QA | **Not measured** |
| Human-confirmed defect count | **Not available** |
| Code coverage | **Not available** (no tests) |
| Individual authorship | **Not provable from Git** (single bulk commit, machine-named author) |
| Any AI/ML capability | **False.** None exists in the code. |

### 10.7 Audit observations (non-blocking)

These came up during the review. They do not change the conclusions above:

- The session `Map` in `server.js` never expires, so memory grows with unique visitors. Acceptable for a localhost tool, but it needs a TTL before any shared deployment.
- `/reports` is served statically without authentication. This is fine on localhost; protect it if `HOST=0.0.0.0` is used.
- Concurrent audits are not limited. Each launches its own Chromium instance.
- The comparison engine is made of pure functions and is a good candidate for a first unit-test suite.
