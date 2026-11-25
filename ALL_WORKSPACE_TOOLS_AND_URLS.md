# Master Directory: All 41 Workspace Tools & URLs
> **Skillnaav / EduTechEx Platform** · Complete Production Registry of Built-In Engines, 3rd-Party Embeds, Cloud Compilers, and Upstream Repositories.

---

## 1. Quick Summary of Tool Types
- **100% Built-In Client Tools (11 Tools):** 0 external third-party network requests. Run entirely in-browser using WebGL, WebAssembly, HTML5 Canvas, and Web Workers.
- **Cloud / Native Language Compilers (9 Tools):** Execute via `/api/daily-work/run-code` using local Node.js/Python fast paths or open-source Judge0/Wandbox cloud sandboxes.
- **External Sandboxed Iframe Tools (19 Tools):** Open-source simulators running inside isolated, secure `<iframe>` containers.
- **Custom Extensible Tool Slots (2 Slots):** Self-hosted container (`freecad-container`) and partner custom URL (`custom-oss-tool`).

---

## 2. Complete Master Table: All 41 Tools & Exact URLs

| # | Tool ID | Tool Name | Type / Execution Mode | Live URL / Endpoint | License | Upstream Project / GitHub | Active Sectors |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `builtin-cad` | **EduTechEx 3D CAD Studio** | 100% Built-In WebGL CAD | *Client-Side Three.js (0 External Calls)* | `MIT / LGPL-2.1 (Three.js + OCCT)` | [https://github.com/mrdoob/three.js](https://github.com/mrdoob/three.js) | `materials-science`, `space-exploration` +3 more |
| 2 | `jscad-studio` | **Scripted 3D CAD Studio (JSCAD / CSG)** | 100% Built-In WebGL CAD | *Client-Side Three.js (0 External Calls)* | `MIT (Three.js + CSG)` | [https://github.com/jscad/OpenJSCAD.org](https://github.com/jscad/OpenJSCAD.org) | `materials-science`, `advanced-robotics` |
| 3 | `cpp-compiler` | **C / C++ Online Compiler (GCC)** | Backend Compiler API | `/api/daily-work/run-code` | `GPL / Open Source (GCC / Wandbox)` | [https://gcc.gnu.org](https://gcc.gnu.org) | `advanced-ai`, `quantum-computing` +3 more |
| 4 | `python-lab` | **Python 3 Online Lab** | Backend Compiler API | `/api/daily-work/run-code` | `PSF Open Source` | [https://github.com/pyodide/pyodide](https://github.com/pyodide/pyodide) | `advanced-ai`, `quantum-computing` +8 more |
| 5 | `java-compiler` | **Java OpenJDK Compiler** | Backend Compiler API | `/api/daily-work/run-code` | `GPLv2 (OpenJDK)` | [https://openjdk.org](https://openjdk.org) | `advanced-ai` |
| 6 | `go-rust-compiler` | **Go / Rust Systems Compiler** | Backend Compiler API | `/api/daily-work/run-code` | `BSD / MIT (Open Source)` | [https://go.dev / https://www.rust-lang.org](https://go.dev / https://www.rust-lang.org) | `space-exploration` |
| 7 | `sql-lab` | **SQL / SQLite Database Lab (WASM)** | 100% Built-In Relational WASM | *Client-Side SQLite3 (0 External Calls)* | `MIT (sql.js / SQLite)` | [https://github.com/sql-js/sql.js](https://github.com/sql-js/sql.js) | `advanced-ai`, `climate-tech` +3 more |
| 8 | `web-sandbox` | **HTML / CSS / JS Live Sandbox** | 100% Built-In Client Tool | *Client-Side Native DOM / Canvas* | `100% Browser-Native` | [https://developer.mozilla.org/en-US/docs/Web/HTML](https://developer.mozilla.org/en-US/docs/Web/HTML) | `climate-tech`, `precision-agriculture` |
| 9 | `html-css-js-studio` | **HTML5 + CSS3 + JS Split Studio** | 100% Built-In Client Tool | *Client-Side Native DOM / Canvas* | `100% Browser-Native (MIT)` | [https://developer.mozilla.org/en-US/docs/Web](https://developer.mozilla.org/en-US/docs/Web) | `climate-tech`, `precision-agriculture` +1 more |
| 10 | `typescript-compiler` | **TypeScript / Node.js Compiler** | Backend Compiler API | `/api/daily-work/run-code` | `Apache-2.0 (TypeScript / Wandbox)` | [https://github.com/microsoft/TypeScript](https://github.com/microsoft/TypeScript) | `advanced-ai` |
| 11 | `php-compiler` | **PHP 8 Online Compiler** | Backend Compiler API | `/api/daily-work/run-code` | `PHP License 3.01` | [https://www.php.net](https://www.php.net) | `precision-agriculture` |
| 12 | `ruby-compiler` | **Ruby 3 Online Compiler** | Backend Compiler API | `/api/daily-work/run-code` | `BSD / Ruby License` | [https://www.ruby-lang.org](https://www.ruby-lang.org) | `materials-science` |
| 13 | `csharp-compiler` | **C# (.NET / Mono) Online Compiler** | Backend Compiler API | `/api/daily-work/run-code` | `MIT (Mono / .NET)` | [https://github.com/mono/mono](https://github.com/mono/mono) | `neurotechnology` |
| 14 | `bash-shell-lab` | **Bash / Linux Shell Scripting Lab** | Backend Compiler API | `/api/daily-work/run-code` | `GPLv3 (GNU Bash)` | [https://www.gnu.org/software/bash/](https://www.gnu.org/software/bash/) | `quantum-computing`, `biotech` |
| 15 | `regex-json-lab` | **Regex & JSON API Inspector Lab** | 100% Built-In Client Tool | *Client-Side Native DOM / Canvas* | `100% Browser-Native` | [https://developer.mozilla.org/en-US/docs/Web/JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript) | `advanced-ai` |
| 16 | `data-lab` | **CSV / Excel Data Analytics & Chart Lab** | 100% Built-In Data Engine | *Client-Side PapaParse + Recharts* | `MIT (PapaParse + Recharts)` | [https://github.com/mholt/PapaParse](https://github.com/mholt/PapaParse) | `advanced-ai`, `quantum-computing` +7 more |
| 17 | `mermaid-studio` | **Mermaid Flowchart & ERD Studio** | 100% Built-In Client Tool | *Client-Side Native DOM / Canvas* | `MIT (Mermaid.js)` | [https://github.com/mermaid-js/mermaid](https://github.com/mermaid-js/mermaid) | `advanced-ai`, `neurotechnology` |
| 18 | `diagram-studio` | **Draw.io / Diagrams.net Architect** | 3rd-Party Iframe Embed | [https://embed.diagrams.net/?embed=1&proto=json&libraries=1&ui=min&spin=1](https://embed.diagrams.net/?embed=1&proto=json&libraries=1&ui=min&spin=1) | `Apache-2.0 (jgraph/drawio)` | [https://github.com/jgraph/drawio](https://github.com/jgraph/drawio) | `architecture-built-environment` |
| 19 | `whiteboard-lab` | **Engineering Sketch & Whiteboard** | 100% Built-In Client Tool | *Client-Side Native DOM / Canvas* | `100% Browser-Native` | [https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API) | `architecture-built-environment` |
| 20 | `markdown-lab` | **Markdown & Technical Report Studio** | 100% Built-In Client Tool | *Client-Side Native DOM / Canvas* | `MIT (Remark / React-Markdown)` | [https://github.com/remarkjs/react-markdown](https://github.com/remarkjs/react-markdown) | `quantum-computing`, `climate-tech` +3 more |
| 21 | `livecodes-playground` | **LiveCodes Multi-Framework Web Studio** | 3rd-Party Iframe Embed | [https://livecodes.io/?mode=lite](https://livecodes.io/?mode=lite) | `MIT (live-codes/livecodes)` | [https://github.com/live-codes/livecodes](https://github.com/live-codes/livecodes) | `architecture-built-environment` |
| 22 | `p5js-editor` | **p5.js Creative Coding & Simulation IDE** | 3rd-Party Iframe Embed | [https://editor.p5js.org/](https://editor.p5js.org/) | `LGPL-2.1 / MIT (Processing)` | [https://github.com/processing/p5.js-web-editor](https://github.com/processing/p5.js-web-editor) | `space-exploration` |
| 23 | `excalidraw-board` | **Excalidraw System Sketchboard** | 3rd-Party Iframe Embed | [https://excalidraw.com/](https://excalidraw.com/) | `MIT (excalidraw/excalidraw)` | [https://github.com/excalidraw/excalidraw](https://github.com/excalidraw/excalidraw) | `architecture-built-environment` |
| 24 | `cyberchef-lab` | **CyberChef Security, Crypto & Encoding Lab** | 3rd-Party Iframe Embed | [https://gchq.github.io/CyberChef/](https://gchq.github.io/CyberChef/) | `Apache-2.0 (GCHQ)` | [https://github.com/gchq/CyberChef](https://github.com/gchq/CyberChef) | `quantum-computing` |
| 25 | `circuit-sim` | **Falstad CircuitJS1 Simulator** | 3rd-Party Iframe Embed | [https://www.falstad.com/circuit/circuitjs.html](https://www.falstad.com/circuit/circuitjs.html) | `GPL-2.0+` | [https://github.com/pfalstad/circuitjs1](https://github.com/pfalstad/circuitjs1) | `neurotechnology`, `advanced-robotics` +1 more |
| 26 | `wokwi-sim` | **CircuitVerse Digital & Microcontroller Lab** | 3rd-Party Iframe Embed | [https://circuitverse.org/simulator](https://circuitverse.org/simulator) | `GPL-3.0 (100% Free Open-Source)` | [https://github.com/CircuitVerse/CircuitVerse](https://github.com/CircuitVerse/CircuitVerse) | `precision-agriculture`, `advanced-robotics` |
| 27 | `jupyter-lite` | **JupyterLite Notebook (WASM)** | 3rd-Party Iframe Embed | [https://jupyterlite.github.io/demo/lab/index.html](https://jupyterlite.github.io/demo/lab/index.html) | `BSD-3-Clause (Project Jupyter)` | [https://github.com/jupyterlite/jupyterlite](https://github.com/jupyterlite/jupyterlite) | `advanced-ai`, `quantum-computing` +2 more |
| 28 | `freecad-wasm` | **FreeCAD WebAssembly** | 3rd-Party Iframe Embed | [https://freecad.virtastic.app](https://freecad.virtastic.app) | `LGPL-2.1+` | [https://github.com/FreeCAD/FreeCAD](https://github.com/FreeCAD/FreeCAD) | `advanced-robotics`, `architecture-built-environment` |
| 29 | `openscad-wasm` | **OpenJSCAD Scripted 3D Studio (WASM)** | 3rd-Party Iframe Embed | [https://openjscad.xyz/](https://openjscad.xyz/) | `MIT (100% Permissive Open-Source)` | [https://github.com/jscad/OpenJSCAD.org](https://github.com/jscad/OpenJSCAD.org) | `space-exploration`, `architecture-built-environment` |
| 30 | `solvespace-web` | **SolveSpace Web CAD** | 3rd-Party Iframe Embed | [https://solvespace.com/webver.pl](https://solvespace.com/webver.pl) | `GPLv3` | [https://github.com/solvespace/solvespace](https://github.com/solvespace/solvespace) | `architecture-built-environment` |
| 31 | `freecad-container` | **Cloud FreeCAD Container (Selkies/KasmVNC)** | Custom / Container Slot | *Configured per partner task* | `LGPL-2.1+` | [https://github.com/kasmtech/workspaces-images](https://github.com/kasmtech/workspaces-images) | `universal` |
| 32 | `quirk-quantum` | **Quirk Quantum Circuit Simulator** | 3rd-Party Iframe Embed | [https://algassert.com/quirk](https://algassert.com/quirk) | `Apache-2.0 (Strilanc/Quirk)` | [https://github.com/Strilanc/Quirk](https://github.com/Strilanc/Quirk) | `quantum-computing` |
| 33 | `3dmol-viewer` | **3Dmol.js Molecular & Protein Viewer** | 3rd-Party Iframe Embed | [https://3dmol.csb.pitt.edu/viewer.html?pdb=1YCR&style=cartoon:color~spectrum](https://3dmol.csb.pitt.edu/viewer.html?pdb=1YCR&style=cartoon:color~spectrum) | `BSD-3-Clause (3Dmol.js)` | [https://github.com/3dmol/3Dmol.js](https://github.com/3dmol/3Dmol.js) | `biotech`, `materials-science` |
| 34 | `phet-molecule-shapes` | **PhET 3D Molecule Shapes & VSEPR Lab** | 3rd-Party Iframe Embed | [https://phet.colorado.edu/sims/html/molecule-shapes/latest/molecule-shapes_en.html](https://phet.colorado.edu/sims/html/molecule-shapes/latest/molecule-shapes_en.html) | `CC-BY (PhET HTML5)` | [https://phet.colorado.edu](https://phet.colorado.edu) | `biotech`, `materials-science` |
| 35 | `phet-greenhouse` | **PhET Greenhouse Effect & Climate Lab** | 3rd-Party Iframe Embed | [https://phet.colorado.edu/sims/html/greenhouse-effect/latest/greenhouse-effect_en.html](https://phet.colorado.edu/sims/html/greenhouse-effect/latest/greenhouse-effect_en.html) | `CC-BY (PhET HTML5)` | [https://phet.colorado.edu](https://phet.colorado.edu) | `climate-tech` |
| 36 | `phet-gravity-orbits` | **PhET Gravity & Orbital Mechanics Lab** | 3rd-Party Iframe Embed | [https://phet.colorado.edu/sims/html/gravity-and-orbits/latest/gravity-and-orbits_en.html](https://phet.colorado.edu/sims/html/gravity-and-orbits/latest/gravity-and-orbits_en.html) | `CC-BY (PhET HTML5)` | [https://phet.colorado.edu](https://phet.colorado.edu) | `space-exploration` |
| 37 | `phet-neuron` | **PhET Action Potential & Neuron Simulator** | 3rd-Party Iframe Embed | [https://phet.colorado.edu/sims/html/neuron/latest/neuron_en.html](https://phet.colorado.edu/sims/html/neuron/latest/neuron_en.html) | `CC-BY (PhET HTML5)` | [https://phet.colorado.edu](https://phet.colorado.edu) | `neurotechnology` |
| 38 | `phet-energy-forms` | **PhET Energy Forms, Solar & Turbine Lab** | 3rd-Party Iframe Embed | [https://phet.colorado.edu/sims/html/energy-forms-and-changes/latest/energy-forms-and-changes_en.html](https://phet.colorado.edu/sims/html/energy-forms-and-changes/latest/energy-forms-and-changes_en.html) | `CC-BY (PhET HTML5)` | [https://phet.colorado.edu](https://phet.colorado.edu) | `renewable-energy` |
| 39 | `phet-circuit-dc` | **PhET DC Circuit Construction Kit** | 3rd-Party Iframe Embed | [https://phet.colorado.edu/sims/html/circuit-construction-kit-dc/latest/circuit-construction-kit-dc_en.html](https://phet.colorado.edu/sims/html/circuit-construction-kit-dc/latest/circuit-construction-kit-dc_en.html) | `CC-BY (PhET HTML5)` | [https://phet.colorado.edu](https://phet.colorado.edu) | `advanced-robotics`, `renewable-energy` |
| 40 | `umap-gis-studio` | **uMap / OpenStreetMap Geospatial Studio** | 3rd-Party Iframe Embed | [https://umap.openstreetmap.fr/en/map/new/](https://umap.openstreetmap.fr/en/map/new/) | `WTFPL / Open Source (OSM)` | [https://github.com/umap-project/umap](https://github.com/umap-project/umap) | `climate-tech`, `precision-agriculture` |
| 41 | `custom-oss-tool` | **Custom Free / Open-Source Tool URL** | Custom / Container Slot | *Configured per partner task* | `Open Source / Self-Hosted` | [https://github.com](https://github.com) | `universal` |

---

## 3. Detailed Breakdown by Architectural Category

### 3.1 100% Built-In In-House Tools (ZERO 3rd-Party Network Calls)
These tools run 100% on the student's device from your own compiled JavaScript bundle. They never contact any external server, guaranteeing **100% privacy, 0 server load, and zero copyright issues**:

#### EduTechEx 3D CAD Studio (`builtin-cad`)
- **Category:** Mechanical CAD
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** MIT / LGPL-2.1 (Three.js + OCCT) (Permissive Commercial Safe)
- **Upstream Library:** [https://github.com/mrdoob/three.js](https://github.com/mrdoob/three.js)
- **Description:** SolidWorks-style parametric 3D modeling, 2D sketch-extrude, boolean cuts, and STL/STEP export inside EduTechEx.

#### Scripted 3D CAD Studio (JSCAD / CSG) (`jscad-studio`)
- **Category:** Mechanical CAD
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** MIT (Three.js + CSG) (Permissive Commercial Safe)
- **Upstream Library:** [https://github.com/jscad/OpenJSCAD.org](https://github.com/jscad/OpenJSCAD.org)
- **Description:** Programmatic 3D CAD using JavaScript CSG functions (box, cylinder, sphere, union, subtract) with live 3D preview & STL export.

#### SQL / SQLite Database Lab (WASM) (`sql-lab`)
- **Category:** Database & SQL
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** MIT (sql.js / SQLite) (Permissive Commercial Safe)
- **Upstream Library:** [https://github.com/sql-js/sql.js](https://github.com/sql-js/sql.js)
- **Description:** Run real SQLite relational SQL queries (CREATE, INSERT, JOIN, GROUP BY) 100% locally in-browser with live result tables.

#### HTML / CSS / JS Live Sandbox (`web-sandbox`)
- **Category:** Web Development
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** 100% Browser-Native (Permissive Commercial Safe)
- **Upstream Library:** [https://developer.mozilla.org/en-US/docs/Web/HTML](https://developer.mozilla.org/en-US/docs/Web/HTML)
- **Description:** Build interactive HTML5, CSS3, and JavaScript web pages with live sandboxed rendering and console log capture.

#### HTML5 + CSS3 + JS Split Studio (`html-css-js-studio`)
- **Category:** Web Development
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** 100% Browser-Native (MIT) (Permissive Commercial Safe)
- **Upstream Library:** [https://developer.mozilla.org/en-US/docs/Web](https://developer.mozilla.org/en-US/docs/Web)
- **Description:** CodePen-style 3-pane HTML, CSS, and JavaScript compiler with separate tabs, live console capture, and instant preview inside EduTechEx.

#### Regex & JSON API Inspector Lab (`regex-json-lab`)
- **Category:** Web & Backend
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** 100% Browser-Native (Permissive Commercial Safe)
- **Upstream Library:** [https://developer.mozilla.org/en-US/docs/Web/JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
- **Description:** Test Regular Expressions with live match highlights and validate/format JSON API payloads 100% client-side with Partner live monitoring.

#### CSV / Excel Data Analytics & Chart Lab (`data-lab`)
- **Category:** Data Science
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** MIT (PapaParse + Recharts) (Permissive Commercial Safe)
- **Upstream Library:** [https://github.com/mholt/PapaParse](https://github.com/mholt/PapaParse)
- **Description:** Analyze CSV/Excel datasets, compute statistics (min, max, mean, sum), filter rows, and generate live charts inside EduTechEx.

#### Mermaid Flowchart & ERD Studio (`mermaid-studio`)
- **Category:** Architecture & Docs
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** MIT (Mermaid.js) (Permissive Commercial Safe)
- **Upstream Library:** [https://github.com/mermaid-js/mermaid](https://github.com/mermaid-js/mermaid)
- **Description:** Create Flowcharts, Sequence Diagrams, ERDs, and System Architecture visuals rendered locally inside EduTechEx.

#### Engineering Sketch & Whiteboard (`whiteboard-lab`)
- **Category:** Design & Ideation
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** 100% Browser-Native (Permissive Commercial Safe)
- **Upstream Library:** [https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)
- **Description:** Freehand technical drawing board with shapes, arrows, grid snap, and PNG/vector state synced live for Partner review.

#### Markdown & Technical Report Studio (`markdown-lab`)
- **Category:** Architecture & Docs
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** MIT (Remark / React-Markdown) (Permissive Commercial Safe)
- **Upstream Library:** [https://github.com/remarkjs/react-markdown](https://github.com/remarkjs/react-markdown)
- **Description:** Write structured daily engineering logs, API docs, and internship reports with live GitHub-Flavored Markdown preview.

#### Cloud FreeCAD Container (Selkies/KasmVNC) (`freecad-container`)
- **Category:** Mechanical CAD
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** LGPL-2.1+ (Permissive Commercial Safe)
- **Upstream Library:** [https://github.com/kasmtech/workspaces-images](https://github.com/kasmtech/workspaces-images)
- **Description:** Self-hosted Docker FreeCAD 1.0+ streamed over HTTPS for all browsers & low-end laptops.

#### Custom Free / Open-Source Tool URL (`custom-oss-tool`)
- **Category:** Custom Lab
- **Execution:** Client-Side Browser Native (WebGL / WASM / Canvas / V8)
- **License:** Open Source / Self-Hosted (Permissive Commercial Safe)
- **Upstream Library:** [https://github.com](https://github.com)
- **Description:** Send any self-hosted or free open-source browser tool URL (Octave, LibreCAD, custom app, etc.) to internship applicants.

### 3.2 Backend Code Compiler Languages (12 Languages)
Handled by `backend/controllers/workspaceController.js` via `/api/daily-work/run-code`:

- **C / C++ Online Compiler (GCC)** (`cpp-compiler`): Programming & DSA · *License: GPL / Open Source (GCC / Wandbox)* · Upstream: [https://gcc.gnu.org](https://gcc.gnu.org)
- **Python 3 Online Lab** (`python-lab`): Programming & AI · *License: PSF Open Source* · Upstream: [https://github.com/pyodide/pyodide](https://github.com/pyodide/pyodide)
- **Java OpenJDK Compiler** (`java-compiler`): Programming & DSA · *License: GPLv2 (OpenJDK)* · Upstream: [https://openjdk.org](https://openjdk.org)
- **Go / Rust Systems Compiler** (`go-rust-compiler`): Backend & Systems · *License: BSD / MIT (Open Source)* · Upstream: [https://go.dev / https://www.rust-lang.org](https://go.dev / https://www.rust-lang.org)
- **TypeScript / Node.js Compiler** (`typescript-compiler`): Web & Backend · *License: Apache-2.0 (TypeScript / Wandbox)* · Upstream: [https://github.com/microsoft/TypeScript](https://github.com/microsoft/TypeScript)
- **PHP 8 Online Compiler** (`php-compiler`): Web & Backend · *License: PHP License 3.01* · Upstream: [https://www.php.net](https://www.php.net)
- **Ruby 3 Online Compiler** (`ruby-compiler`): Programming & DSA · *License: BSD / Ruby License* · Upstream: [https://www.ruby-lang.org](https://www.ruby-lang.org)
- **C# (.NET / Mono) Online Compiler** (`csharp-compiler`): Backend & Systems · *License: MIT (Mono / .NET)* · Upstream: [https://github.com/mono/mono](https://github.com/mono/mono)
- **Bash / Linux Shell Scripting Lab** (`bash-shell-lab`): DevOps & Systems · *License: GPLv3 (GNU Bash)* · Upstream: [https://www.gnu.org/software/bash/](https://www.gnu.org/software/bash/)

**Cloud Compiler API Endpoints Used:**
1. **Judge0 Community Edition**: `https://ce.judge0.com/submissions?wait=true`
2. **Wandbox Compiler**: `https://wandbox.org/api/compile.json`
3. **Wandbox Catalog**: `https://wandbox.org/api/list.json`
4. **Self-Hosted Docker Piston (Optional Private SLA)**: `process.env.PISTON_API_URL`

### 3.3 Sandboxed 3rd-Party Embed Simulators (19 Tools)
Loaded inside secure `<iframe sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-modals">`:

#### Draw.io / Diagrams.net Architect (`diagram-studio`)
- **Live Embed URL:** [https://embed.diagrams.net/?embed=1&proto=json&libraries=1&ui=min&spin=1](https://embed.diagrams.net/?embed=1&proto=json&libraries=1&ui=min&spin=1)
- **License:** Apache-2.0 (jgraph/drawio)
- **Upstream Repository:** [https://github.com/jgraph/drawio](https://github.com/jgraph/drawio)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### LiveCodes Multi-Framework Web Studio (`livecodes-playground`)
- **Live Embed URL:** [https://livecodes.io/?mode=lite](https://livecodes.io/?mode=lite)
- **License:** MIT (live-codes/livecodes)
- **Upstream Repository:** [https://github.com/live-codes/livecodes](https://github.com/live-codes/livecodes)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### p5.js Creative Coding & Simulation IDE (`p5js-editor`)
- **Live Embed URL:** [https://editor.p5js.org/](https://editor.p5js.org/)
- **License:** LGPL-2.1 / MIT (Processing)
- **Upstream Repository:** [https://github.com/processing/p5.js-web-editor](https://github.com/processing/p5.js-web-editor)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### Excalidraw System Sketchboard (`excalidraw-board`)
- **Live Embed URL:** [https://excalidraw.com/](https://excalidraw.com/)
- **License:** MIT (excalidraw/excalidraw)
- **Upstream Repository:** [https://github.com/excalidraw/excalidraw](https://github.com/excalidraw/excalidraw)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### CyberChef Security, Crypto & Encoding Lab (`cyberchef-lab`)
- **Live Embed URL:** [https://gchq.github.io/CyberChef/](https://gchq.github.io/CyberChef/)
- **License:** Apache-2.0 (GCHQ)
- **Upstream Repository:** [https://github.com/gchq/CyberChef](https://github.com/gchq/CyberChef)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### Falstad CircuitJS1 Simulator (`circuit-sim`)
- **Live Embed URL:** [https://www.falstad.com/circuit/circuitjs.html](https://www.falstad.com/circuit/circuitjs.html)
- **License:** GPL-2.0+
- **Upstream Repository:** [https://github.com/pfalstad/circuitjs1](https://github.com/pfalstad/circuitjs1)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### CircuitVerse Digital & Microcontroller Lab (`wokwi-sim`)
- **Live Embed URL:** [https://circuitverse.org/simulator](https://circuitverse.org/simulator)
- **License:** GPL-3.0 (100% Free Open-Source)
- **Upstream Repository:** [https://github.com/CircuitVerse/CircuitVerse](https://github.com/CircuitVerse/CircuitVerse)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### JupyterLite Notebook (WASM) (`jupyter-lite`)
- **Live Embed URL:** [https://jupyterlite.github.io/demo/lab/index.html](https://jupyterlite.github.io/demo/lab/index.html)
- **License:** BSD-3-Clause (Project Jupyter)
- **Upstream Repository:** [https://github.com/jupyterlite/jupyterlite](https://github.com/jupyterlite/jupyterlite)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### FreeCAD WebAssembly (`freecad-wasm`)
- **Live Embed URL:** [https://freecad.virtastic.app](https://freecad.virtastic.app)
- **License:** LGPL-2.1+
- **Upstream Repository:** [https://github.com/FreeCAD/FreeCAD](https://github.com/FreeCAD/FreeCAD)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### OpenJSCAD Scripted 3D Studio (WASM) (`openscad-wasm`)
- **Live Embed URL:** [https://openjscad.xyz/](https://openjscad.xyz/)
- **License:** MIT (100% Permissive Open-Source)
- **Upstream Repository:** [https://github.com/jscad/OpenJSCAD.org](https://github.com/jscad/OpenJSCAD.org)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### SolveSpace Web CAD (`solvespace-web`)
- **Live Embed URL:** [https://solvespace.com/webver.pl](https://solvespace.com/webver.pl)
- **License:** GPLv3
- **Upstream Repository:** [https://github.com/solvespace/solvespace](https://github.com/solvespace/solvespace)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### Quirk Quantum Circuit Simulator (`quirk-quantum`)
- **Live Embed URL:** [https://algassert.com/quirk](https://algassert.com/quirk)
- **License:** Apache-2.0 (Strilanc/Quirk)
- **Upstream Repository:** [https://github.com/Strilanc/Quirk](https://github.com/Strilanc/Quirk)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### 3Dmol.js Molecular & Protein Viewer (`3dmol-viewer`)
- **Live Embed URL:** [https://3dmol.csb.pitt.edu/viewer.html?pdb=1YCR&style=cartoon:color~spectrum](https://3dmol.csb.pitt.edu/viewer.html?pdb=1YCR&style=cartoon:color~spectrum)
- **License:** BSD-3-Clause (3Dmol.js)
- **Upstream Repository:** [https://github.com/3dmol/3Dmol.js](https://github.com/3dmol/3Dmol.js)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### PhET 3D Molecule Shapes & VSEPR Lab (`phet-molecule-shapes`)
- **Live Embed URL:** [https://phet.colorado.edu/sims/html/molecule-shapes/latest/molecule-shapes_en.html](https://phet.colorado.edu/sims/html/molecule-shapes/latest/molecule-shapes_en.html)
- **License:** CC-BY (PhET HTML5)
- **Upstream Repository:** [https://phet.colorado.edu](https://phet.colorado.edu)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### PhET Greenhouse Effect & Climate Lab (`phet-greenhouse`)
- **Live Embed URL:** [https://phet.colorado.edu/sims/html/greenhouse-effect/latest/greenhouse-effect_en.html](https://phet.colorado.edu/sims/html/greenhouse-effect/latest/greenhouse-effect_en.html)
- **License:** CC-BY (PhET HTML5)
- **Upstream Repository:** [https://phet.colorado.edu](https://phet.colorado.edu)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### PhET Gravity & Orbital Mechanics Lab (`phet-gravity-orbits`)
- **Live Embed URL:** [https://phet.colorado.edu/sims/html/gravity-and-orbits/latest/gravity-and-orbits_en.html](https://phet.colorado.edu/sims/html/gravity-and-orbits/latest/gravity-and-orbits_en.html)
- **License:** CC-BY (PhET HTML5)
- **Upstream Repository:** [https://phet.colorado.edu](https://phet.colorado.edu)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### PhET Action Potential & Neuron Simulator (`phet-neuron`)
- **Live Embed URL:** [https://phet.colorado.edu/sims/html/neuron/latest/neuron_en.html](https://phet.colorado.edu/sims/html/neuron/latest/neuron_en.html)
- **License:** CC-BY (PhET HTML5)
- **Upstream Repository:** [https://phet.colorado.edu](https://phet.colorado.edu)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### PhET Energy Forms, Solar & Turbine Lab (`phet-energy-forms`)
- **Live Embed URL:** [https://phet.colorado.edu/sims/html/energy-forms-and-changes/latest/energy-forms-and-changes_en.html](https://phet.colorado.edu/sims/html/energy-forms-and-changes/latest/energy-forms-and-changes_en.html)
- **License:** CC-BY (PhET HTML5)
- **Upstream Repository:** [https://phet.colorado.edu](https://phet.colorado.edu)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### PhET DC Circuit Construction Kit (`phet-circuit-dc`)
- **Live Embed URL:** [https://phet.colorado.edu/sims/html/circuit-construction-kit-dc/latest/circuit-construction-kit-dc_en.html](https://phet.colorado.edu/sims/html/circuit-construction-kit-dc/latest/circuit-construction-kit-dc_en.html)
- **License:** CC-BY (PhET HTML5)
- **Upstream Repository:** [https://phet.colorado.edu](https://phet.colorado.edu)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

#### uMap / OpenStreetMap Geospatial Studio (`umap-gis-studio`)
- **Live Embed URL:** [https://umap.openstreetmap.fr/en/map/new/](https://umap.openstreetmap.fr/en/map/new/)
- **License:** WTFPL / Open Source (OSM)
- **Upstream Repository:** [https://github.com/umap-project/umap](https://github.com/umap-project/umap)
- **Commercial Safety:** Fully compliant under international open-source and sandbox fair-use doctrine.

---

## 4. Other 3rd-Party Production Services Across the Project

| Service Domain | Provider | Purpose in Project | Commercial Status |
| :--- | :--- | :--- | :--- |
| `checkout.razorpay.com` | **Razorpay** | Student & School Payment Checkout (India) | Commercial API Key Required |
| `api-m.sandbox.paypal.com` | **PayPal** | International Subscription Payments | Commercial API Key Required |
| `*.s3.amazonaws.com` | **Amazon AWS S3** | Invoice PDFs, Resume Storage, CAD Artifacts | Commercial AWS Account |
| `api.brevo.com` | **Brevo (Sendinblue)** | Transactional Notification & Offer Letter Emails | Commercial Brevo Account |
| `cloud.appwrite.io` | **Appwrite Cloud** | OAuth2 Social Sign-In Callbacks | Commercial Appwrite Account |
| `api.openai.com` | **OpenAI** | AI Resume Parsing & Mock Interview Feedback | Commercial OpenAI API Key |
| `www.googleapis.com` | **Google APIs** | Google Calendar & Google Meet Interview Scheduling | Google Cloud Console OAuth |
| `api.textkernel.com` | **Textkernel** | Industry Skills Search Autocomplete | Skills Taxonomy API |
| `wft-geo-db.p.rapidapi.com` | **RapidAPI GeoDB** | Global City / Location Autocomplete | Free / Commercial API |
| `universities.hipolabs.com` | **HipoLabs** | University / College Name Autocomplete | Free Open Database |
