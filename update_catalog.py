# -*- coding: utf-8 -*-
import json

script = '''
/**
 * EduTechEx / Skillnaav Workspace Master Tool Catalog
 * 
 * SPEC COMPLIANCE:
 * - 11 Sectors, 41 Verified Tools
 * - Pinned Versions & Official Upstream Repositories
 * - Commercial SaaS Compliance (Strict Self-Hosted Priority)
 * - PhET Simulations Gated behind REACT_APP_PHET_COMMERCIAL_LICENSE
 * - Zero Proprietary Restrictive Embeds (CircuitVerse MIT, OpenJSCAD MIT)
 */

export const isPhetLicensed = () => {
  if (typeof window !== "undefined") {
    if (window.__PHET_COMMERCIAL_LICENSE__ === true) return true;
    if (process.env.REACT_APP_PHET_COMMERCIAL_LICENSE === "true") return true;
  }
  return false;
};

export const WORK_SPACE_SECTORS = [
  { id: "advanced-ai", name: "AI & Autonomous" },
  { id: "quantum-computing", name: "Quantum Computing" },
  { id: "climate-tech", name: "Climate Tech" },
  { id: "biotech", name: "Biotech" },
  { id: "materials-science", name: "Materials Science" },
  { id: "space-exploration", name: "Space Exploration" },
  { id: "neurotechnology", name: "Neurotechnology" },
  { id: "precision-agriculture", name: "Precision Agriculture" },
  { id: "advanced-robotics", name: "Advanced Robotics" },
  { id: "renewable-energy", name: "Renewable Energy" },
  { id: "architecture-built-environment", name: "Architecture & Built Env" },
];

export const FREE_TOOL_CATALOG = [
  {
    id: "builtin-cad",
    name: "EduTechEx 3D CAD Studio",
    shortLabel: "3D CAD Studio",
    category: "Mechanical CAD",
    license: "MIT / LGPL-2.1",
    version: "r170 / v2.0.0-beta",
    upstreamUrl: "https://github.com/mrdoob/three.js",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/builtin-cad",
    mode: "cad",
    liveMonitored: true,
    description:
      "SolidWorks-style parametric 3D modeling, 2D sketch-extrude, boolean cuts, and STL/STEP export running client-side with Three.js and OpenCascade.js.",
  },
  {
    id: "jscad-studio",
    name: "Scripted 3D CAD Studio (JSCAD / CSG)",
    shortLabel: "Scripted CAD",
    category: "Mechanical CAD",
    license: "MIT",
    version: "v2.12.0",
    upstreamUrl: "https://github.com/jscad/OpenJSCAD.org",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/jscad",
    mode: "jscad",
    language: "javascript",
    liveMonitored: true,
    description:
      "Programmatic 3D CAD using JavaScript CSG functions (box, cylinder, sphere, union, subtract) with live 3D preview & STL export.",
    defaultCode: `// Scripted 3D CAD Studio (JSCAD)
function main() {
  const cube = CSG.cube({ radius: [20, 20, 10] });
  const cylinder = CSG.cylinder({ start: [0, 0, -15], end: [0, 0, 15], radius: 8 });
  return cube.subtract(cylinder);
}
return main();`,
  },
  {
    id: "cpp-compiler",
    name: "C / C++ Online Compiler (GCC)",
    shortLabel: "C/C++ GCC",
    category: "Programming & DSA",
    license: "GPL-3.0 (GCC Runtime Exception)",
    version: "14.1.0",
    upstreamUrl: "https://gcc.gnu.org",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/api/daily-work/run-code",
    mode: "code",
    language: "cpp",
    liveMonitored: true,
    description:
      "Write, compile, and execute C++20 or C17 programs via self-hosted Piston / Judge0 CE with 12-slot FIFO queue and compiler diagnostics.",
    defaultCode: `#include <iostream>
#include <vector>
#include <numeric>

int main() {
    std::cout << "=== EduTechEx C++20 Engineering Studio ===" << std::endl;
    std::vector<double> sensor_readings = {24.2, 25.1, 24.8, 26.0, 23.9};
    double sum = std::accumulate(sensor_readings.begin(), sensor_readings.end(), 0.0);
    std::cout << "Average Sensor Telemetry: " << sum / sensor_readings.size() << " C" << std::endl;
    return 0;
}`,
  },
  {
    id: "python-lab",
    name: "Python 3 Online Lab",
    shortLabel: "Python 3 Lab",
    category: "Programming & AI",
    license: "MPL-2.0 (Pyodide) / PSF",
    version: "v0.26.4 / Python 3.12",
    upstreamUrl: "https://github.com/pyodide/pyodide",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/pyodide",
    mode: "code",
    language: "python",
    liveMonitored: true,
    description:
      "Run Python 3 scripts 100% locally in-browser via self-hosted Pyodide WebAssembly worker with zero server load.",
    defaultCode: `# Python 3 Engineering & AI Lab (Self-Hosted Pyodide WASM)
import math

def calculate_kinematics(v0, angle_deg, t):
    rad = math.radians(angle_deg)
    g = 9.81
    x = v0 * math.cos(rad) * t
    y = v0 * math.sin(rad) * t - 0.5 * g * (t ** 2)
    return round(x, 2), round(max(0, y), 2)

x, y = calculate_kinematics(25.0, 45.0, 2.0)
print(f"Trajectory at t=2.0s -> Distance: {x}m, Height: {y}m")`,
  },
  {
    id: "java-compiler",
    name: "Java OpenJDK Compiler",
    shortLabel: "Java OpenJDK",
    category: "Programming & DSA",
    license: "GPLv2 (with Classpath Exception)",
    version: "17.0.6 LTS",
    upstreamUrl: "https://openjdk.org",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/api/daily-work/run-code",
    mode: "code",
    language: "java",
    liveMonitored: true,
    description:
      "Compile and execute Java object-oriented enterprise programs via self-hosted compiler runner with stdin support.",
    defaultCode: `public class Main {
    public static void main(String[] args) {
        System.out.println("=== EduTechEx Java Enterprise Studio ===");
        String[] modules = {"TelemetryService", "RateLimiter", "AuthGateway"};
        for (String m : modules) {
            System.out.println("[BOOT] Initialized Module: " + m);
        }
    }
}`,
  },
  {
    id: "go-rust-compiler",
    name: "Go / Rust Systems Compiler",
    shortLabel: "Go / Rust",
    category: "Backend & Systems",
    license: "BSD-3-Clause / MIT",
    version: "Go 1.23.5 / Rust 1.85.0",
    upstreamUrl: "https://github.com/golang/go",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/api/daily-work/run-code",
    mode: "code",
    language: "go",
    liveMonitored: true,
    description:
      "Write and run Go or Rust high-performance systems programs directly on self-hosted compiler engine.",
    defaultCode: `package main

import "fmt"

func main() {
    fmt.Println("=== EduTechEx Go Systems Compiler ===")
    pipeline := []string{"Ingest", "Transform", "Filter", "Persist"}
    for i, stage := range pipeline {
        fmt.Printf("Stage %d: %s [OK]\\n", i+1, stage)
    }
}`,
  },
  {
    id: "sql-lab",
    name: "SQL / SQLite Database Lab (WASM)",
    shortLabel: "SQL Lab (WASM)",
    category: "Database & SQL",
    license: "MIT (SQLite Public Domain)",
    version: "v1.12.0 / SQLite 3.46",
    upstreamUrl: "https://github.com/sql-js/sql.js",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/sqljs",
    mode: "sql",
    language: "sql",
    liveMonitored: true,
    description:
      "Run real SQLite relational queries (CREATE, INSERT, JOIN, GROUP BY) 100% locally in-browser via sql.js WebAssembly.",
    defaultCode: `-- EduTechEx In-Browser SQL Lab (SQLite3 WASM)
CREATE TABLE sensors (
    id INTEGER PRIMARY KEY,
    location TEXT NOT NULL,
    temperature REAL,
    status TEXT
);

INSERT INTO sensors (location, temperature, status) VALUES 
('Greenhouse Alpha', 24.5, 'OPTIMAL'),
('Hydroponic Bay 2', 26.8, 'WARNING'),
('Solar Inverter 1', 31.2, 'OPTIMAL');

SELECT location, temperature, status FROM sensors WHERE temperature > 25.0;`,
  },
  {
    id: "web-sandbox",
    name: "HTML / CSS / JS Live Sandbox",
    shortLabel: "Web Sandbox",
    category: "Web Development",
    license: "MIT",
    version: "v0.52.0 (Monaco Engine)",
    upstreamUrl: "https://github.com/microsoft/monaco-editor",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/web-sandbox",
    mode: "web",
    language: "html",
    liveMonitored: true,
    description:
      "Build interactive HTML5, CSS3, and JavaScript web pages with live sandboxed rendering and console log capture.",
    defaultCode: `<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: system-ui, sans-serif; padding: 24px; background: #f8fafc; }
    .card { background: white; padding: 20px; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,.08); }
    h2 { color: #4338ca; margin-top: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h2>EduTechEx Web Sandbox</h2>
    <p>Live, client-side web application sandbox.</p>
    <button onclick="alert('Hello from EduTechEx!')" style="padding: 8px 16px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer;">Test Script</button>
  </div>
</body>
</html>`,
  },
  {
    id: "html-css-js-studio",
    name: "HTML5 + CSS3 + JS Split Studio",
    shortLabel: "3-Pane Web Studio",
    category: "Web Development",
    license: "MIT",
    version: "v1.0.0",
    upstreamUrl: "https://developer.mozilla.org/en-US/docs/Web",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/split-studio",
    mode: "web",
    language: "html",
    liveMonitored: true,
    description:
      "CodePen-style 3-pane HTML, CSS, and JavaScript compiler with separate tabs, live console capture, and instant preview.",
    defaultCode: JSON.stringify({
      html: `<div class="hero">
  <h1>EduTechEx Interactive UI</h1>
  <p id="status">Click the button below to test JavaScript.</p>
  <button id="btn">Run Action</button>
</div>`,
      css: `body {
  font-family: Inter, system-ui, sans-serif;
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #1e1b4b, #312e81);
  color: #fff;
}
.hero {
  text-align: center;
  padding: 32px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  backdrop-filter: blur(8px);
}
button {
  background: #6366f1;
  color: white;
  border: none;
  padding: 10px 20px;
  font-weight: 600;
  border-radius: 8px;
  cursor: pointer;
}`,
      js: `document.getElementById('btn').addEventListener('click', () => {
  const status = document.getElementById('status');
  status.textContent = 'Action executed successfully at ' + new Date().toLocaleTimeString();
  console.log('User clicked interactive button.');
});`
    }),
  },
  {
    id: "typescript-compiler",
    name: "TypeScript / Node.js Compiler",
    shortLabel: "TypeScript / Node",
    category: "Web & Backend",
    license: "Apache-2.0",
    version: "v5.6.2",
    upstreamUrl: "https://github.com/microsoft/TypeScript",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/api/daily-work/run-code",
    mode: "code",
    language: "typescript",
    liveMonitored: true,
    description:
      "Write, type-check, and run TypeScript and Node.js server scripts with stdin support and compiler diagnostics.",
    defaultCode: `interface TelemetryFrame {
  deviceId: string;
  timestamp: number;
  temperature: number;
  vibration: number;
}

function processFrame(frame: TelemetryFrame): string {
  const status = frame.temperature > 50 ? "CRITICAL" : "NORMAL";
  return \`[\${frame.deviceId}] Status: \${status} | Temp: \${frame.temperature}C\`;
}

const frame: TelemetryFrame = {
  deviceId: "ROBOT-ARM-04",
  timestamp: Date.now(),
  temperature: 42.8,
  vibration: 0.12,
};

console.log(processFrame(frame));`,
  },
  {
    id: "php-compiler",
    name: "PHP 8 Online Compiler",
    shortLabel: "PHP 8 Compiler",
    category: "Web & Backend",
    license: "PHP-3.01",
    version: "v8.3.11",
    upstreamUrl: "https://github.com/php/php-src",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/api/daily-work/run-code",
    mode: "code",
    language: "php",
    liveMonitored: true,
    description:
      "Execute PHP 8 backend scripts, array transformations, JSON handling, and CLI programs directly inside EduTechEx.",
    defaultCode: `<?php
echo "=== EduTechEx PHP 8 Backend Studio ===\\n";
$sensorData = [
    ["sensor" => "Soil_Moisture_1", "val" => 48, "status" => "OPTIMAL"],
    ["sensor" => "Nitrogen_Probe_A", "val" => 12, "status" => "LOW"],
];

foreach ($sensorData as $reading) {
    echo sprintf("[%s] Level: %d%% (%s)\\n", $reading['sensor'], $reading['val'], $reading['status']);
}`,
  },
  {
    id: "ruby-compiler",
    name: "Ruby 3 Online Compiler",
    shortLabel: "Ruby 3 Compiler",
    category: "Programming & DSA",
    license: "BSD-2-Clause",
    version: "v3.3.11",
    upstreamUrl: "https://github.com/ruby/ruby",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/api/daily-work/run-code",
    mode: "code",
    language: "ruby",
    liveMonitored: true,
    description:
      "Write and execute Ruby scripts for scripting, algorithms, and backend automation inside EduTechEx.",
    defaultCode: `puts "=== EduTechEx Ruby 3 Studio ==="
materials = {
  "Graphene" => { tensile_strength: 130, density: 2.2 },
  "Titanium Grade 5" => { tensile_strength: 1.1, density: 4.43 },
  "Carbon Fiber" => { tensile_strength: 3.5, density: 1.6 }
}

materials.each do |name, props|
  puts "#{name}: Strength=#{props[:tensile_strength]} GPa, Density=#{props[:density]} g/cm3"
end`,
  },
  {
    id: "csharp-compiler",
    name: "C# (.NET / Mono) Online Compiler",
    shortLabel: "C# (.NET / Mono)",
    category: "Backend & Systems",
    license: "MIT",
    version: "v6.6.0.161",
    upstreamUrl: "https://github.com/mono/mono",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/api/daily-work/run-code",
    mode: "code",
    language: "csharp",
    liveMonitored: true,
    description:
      "Compile and execute object-oriented C# programs using the open-source Mono / .NET compiler inside EduTechEx.",
    defaultCode: `using System;
using System.Collections.Generic;

class Program {
    static void Main() {
        Console.WriteLine("=== EduTechEx C# (.NET) Studio ===");
        var signalSpikes = new List<double> { 0.2, 0.45, 1.2, 0.1, 0.95 };
        foreach (var spike in signalSpikes) {
            string flag = spike > 0.8 ? "ACTION_POTENTIAL_TRIGGERED" : "SUBTHRESHOLD";
            Console.WriteLine($"Amplitude: {spike:F2} mV -> {flag}");
        }
    }
}`,
  },
  {
    id: "bash-shell-lab",
    name: "Bash / Linux Shell Scripting Lab",
    shortLabel: "Bash Shell Lab",
    category: "DevOps & Systems",
    license: "GPL-3.0+",
    version: "v5.0.0",
    upstreamUrl: "https://git.savannah.gnu.org/cgit/bash.git",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/api/daily-work/run-code",
    mode: "code",
    language: "bash",
    liveMonitored: true,
    description:
      "Practice Linux shell commands, pipelines, loops, text processing (awk/sed/grep), and DevOps scripts.",
    defaultCode: `#!/bin/bash
echo "=== EduTechEx Bash Shell & DevOps Lab ==="
echo "Node Host: $(hostname)"
echo "Active Shell: $BASH_VERSION"
echo "Date: $(date -u)"

for service in "auth-proxy" "telemetry-worker" "postgres-pool"; do
  echo "[HEALTHCHECK] Service '$service': OK (Latency 4ms)"
done`,
  },
  {
    id: "regex-json-lab",
    name: "Regex & JSON API Inspector Lab",
    shortLabel: "Regex / JSON Lab",
    category: "Web & Backend",
    license: "MIT",
    version: "v1.0.0",
    upstreamUrl: "https://v8.dev",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/regex-json",
    mode: "regex",
    language: "json",
    liveMonitored: true,
    description:
      "Test Regular Expressions with live match highlights and validate/format JSON API payloads 100% client-side with Partner live monitoring.",
    defaultCode: JSON.stringify({
      pattern: "^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$",
      flags: "gm",
      testText: `user.test@edutechex.com\ninvalid-email@\nlead.engineer_2026@domain.co.in`,
      jsonPayload: {
        sessionId: "SESSION_A192B",
        userRole: "AI_Intern",
        quotaUsed: 42.5,
        isActive: true
      }
    }),
  },
  {
    id: "data-lab",
    name: "CSV / Excel Data Analytics & Chart Lab",
    shortLabel: "CSV Data Lab",
    category: "Data Science",
    license: "MIT",
    version: "v5.4.1 / v2.12.7",
    upstreamUrl: "https://github.com/mholt/PapaParse",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/data-lab",
    mode: "data",
    language: "csv",
    liveMonitored: true,
    description:
      "Analyze CSV/Excel datasets, compute statistics (min, max, mean, sum), filter rows, and generate live charts inside EduTechEx.",
    defaultCode: `Timestamp,SolarIrradiance,BatteryLevel,PowerOutputKw
08:00,320,72,1.8
10:00,680,84,3.9
12:00,940,98,5.4
14:00,890,99,5.1
16:00,540,92,3.2
18:00,180,86,1.1`,
  },
  {
    id: "mermaid-studio",
    name: "Mermaid Flowchart & ERD Studio",
    shortLabel: "Mermaid Studio",
    category: "Architecture & Docs",
    license: "MIT",
    version: "v11.4.0",
    upstreamUrl: "https://github.com/mermaid-js/mermaid",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/mermaid",
    mode: "diagram",
    language: "mermaid",
    liveMonitored: true,
    description:
      "Create Flowcharts, Sequence Diagrams, ERDs, and System Architecture visuals rendered locally inside EduTechEx.",
    defaultCode: `flowchart TD
  A[Student Opens Daily Tool] --> B[Work Saved Live]
  B --> C{Partner Inspects}
  C -->|Live Monitor| D[Review Code / 3D / Diagram]
  C -->|Grade| E[Rubric Feedback]
  E --> F[Internship Certified]`,
  },
  {
    id: "diagram-studio",
    name: "Draw.io / Diagrams.net Architect",
    shortLabel: "Draw.io Architect",
    category: "Architecture & Docs",
    license: "Apache-2.0",
    version: "v24.7.17",
    upstreamUrl: "https://github.com/jgraph/drawio",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/drawio/index.html",
    fallbackUrl: "https://embed.diagrams.net/?embed=1&proto=json&libraries=1&ui=min&spin=1",
    mode: "iframe",
    embedUrl: "/tools/drawio/index.html",
    liveMonitored: true,
    description:
      "Full UML, Block Diagram, Network, and Schematic Editor embedded via official Apache-2.0 Draw.io postMessage protocol.",
  },
  {
    id: "whiteboard-lab",
    name: "Engineering Sketch & Whiteboard",
    shortLabel: "Whiteboard Lab",
    category: "Design & Ideation",
    license: "MIT",
    version: "v1.0.0",
    upstreamUrl: "https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/whiteboard",
    mode: "whiteboard",
    liveMonitored: true,
    description:
      "Freehand technical drawing board with shapes, arrows, grid snap, and PNG/vector state synced live for Partner review.",
  },
  {
    id: "markdown-lab",
    name: "Markdown & Technical Report Studio",
    shortLabel: "Markdown Studio",
    category: "Architecture & Docs",
    license: "MIT",
    version: "v9.0.1",
    upstreamUrl: "https://github.com/remarkjs/react-markdown",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/workspace/markdown",
    mode: "markdown",
    language: "markdown",
    liveMonitored: true,
    description:
      "Write structured daily engineering logs, API docs, and internship reports with live GitHub-Flavored Markdown preview.",
    defaultCode: `# Daily Internship Engineering Log

## 1. Objective
Summarize today's build, calculations, or testing goals.

## 2. Implementation Notes
- Modularized telemetry ingest functions
- Added unit tests for edge case validation
- Verified throughput under concurrent requests

## 3. Formulas & Results
Calculation of peak power efficiency:
$$\\eta = \\frac{P_{out}}{P_{in}} \\times 100\\%$$

## 4. Next Steps
Coordinate with team mentor for code review.`,
  },
  {
    id: "livecodes-playground",
    name: "LiveCodes Multi-Framework Web Studio",
    shortLabel: "LiveCodes Studio",
    category: "Web Development",
    license: "MIT",
    version: "v0.9.0",
    upstreamUrl: "https://github.com/live-codes/livecodes",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/livecodes/index.html",
    fallbackUrl: "https://livecodes.io/?mode=lite",
    mode: "iframe",
    embedUrl: "/tools/livecodes/index.html",
    liveMonitored: false,
    description:
      "Client-side open-source IDE supporting HTML, CSS, JS, TypeScript, React, Vue, Tailwind & 80+ languages inside EduTechEx.",
  },
  {
    id: "p5js-editor",
    name: "p5.js Creative Coding & Simulation IDE",
    shortLabel: "p5.js Editor",
    category: "Web & Graphics",
    license: "LGPL-2.1",
    version: "v1.11.1",
    upstreamUrl: "https://github.com/processing/p5.js-web-editor",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/p5js/index.html",
    fallbackUrl: "https://editor.p5js.org/",
    mode: "iframe",
    embedUrl: "/tools/p5js/index.html",
    liveMonitored: false,
    description:
      "Interactive HTML5 Canvas visual coding, physics simulations, and UI animation IDE embedded in browser.",
  },
  {
    id: "excalidraw-board",
    name: "Excalidraw System Sketchboard",
    shortLabel: "Excalidraw",
    category: "Design & Ideation",
    license: "MIT",
    version: "v0.17.6",
    upstreamUrl: "https://github.com/excalidraw/excalidraw",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/excalidraw/index.html",
    fallbackUrl: "https://excalidraw.com/",
    mode: "iframe",
    embedUrl: "/tools/excalidraw/index.html",
    liveMonitored: false,
    description:
      "Open-source virtual whiteboard for system architecture, UI wireframes, and ER sketches.",
  },
  {
    id: "cyberchef-lab",
    name: "CyberChef Security, Crypto & Encoding Lab",
    shortLabel: "CyberChef Lab",
    category: "Cybersecurity & Data",
    license: "Apache-2.0",
    version: "v10.19.4",
    upstreamUrl: "https://github.com/gchq/CyberChef",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/cyberchef/index.html",
    fallbackUrl: "https://gchq.github.io/CyberChef/",
    mode: "iframe",
    embedUrl: "/tools/cyberchef/index.html",
    liveMonitored: false,
    description:
      "100% client-side cybersecurity Swiss Army Knife for Base64, AES/RSA hashing, JWT inspection, and data parsing.",
  },
  {
    id: "circuit-sim",
    name: "Falstad CircuitJS1 Simulator",
    shortLabel: "CircuitJS1",
    category: "Electronics & Circuits",
    license: "GPL-2.0+",
    version: "v2.9.2js",
    upstreamUrl: "https://github.com/pfalstad/circuitjs1",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/circuitjs1/circuitjs.html",
    fallbackUrl: "https://www.falstad.com/circuit/circuitjs.html",
    mode: "iframe",
    embedUrl: "/tools/circuitjs1/circuitjs.html",
    liveMonitored: false,
    description:
      "Interactive open-source analog & digital electronics simulator running in a self-hosted client-side container.",
  },
  {
    id: "wokwi-sim",
    name: "CircuitVerse Digital & Microcontroller Lab",
    shortLabel: "CircuitVerse",
    category: "Electronics & Circuits",
    license: "MIT",
    version: "v1.9.0",
    upstreamUrl: "https://github.com/CircuitVerse/CircuitVerse",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/circuitverse/index.html",
    fallbackUrl: "https://circuitverse.org/simulator",
    mode: "iframe",
    embedUrl: "/tools/circuitverse/index.html",
    liveMonitored: false,
    description:
      "Open-source online digital circuit simulator and logic designer built by the CircuitVerse community under the MIT license.",
  },
  {
    id: "jupyter-lite",
    name: "JupyterLite Notebook (WASM)",
    shortLabel: "JupyterLite",
    category: "Data Science",
    license: "BSD-3-Clause",
    version: "v0.4.4",
    upstreamUrl: "https://github.com/jupyterlite/jupyterlite",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/jupyterlite/lab/index.html",
    fallbackUrl: "https://jupyterlite.github.io/demo/lab/index.html",
    mode: "iframe",
    embedUrl: "/tools/jupyterlite/lab/index.html",
    liveMonitored: false,
    description:
      "Interactive JupyterLab Python notebooks powered completely by WebAssembly inside the browser.",
  },
  {
    id: "freecad-wasm",
    name: "FreeCAD WebAssembly",
    shortLabel: "FreeCAD WASM",
    category: "Mechanical CAD",
    license: "LGPL-2.1+",
    version: "v1.0.0",
    upstreamUrl: "https://github.com/FreeCAD/FreeCAD",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/freecad/index.html",
    fallbackUrl: "https://freecad.virtastic.app",
    mode: "iframe",
    embedUrl: "/tools/freecad/index.html",
    liveMonitored: false,
    description:
      "Desktop-class FreeCAD running via WebAssembly in a self-hosted container for advanced assemblies & TechDraw.",
  },
  {
    id: "openscad-wasm",
    name: "OpenJSCAD Scripted 3D Studio (WASM)",
    shortLabel: "OpenJSCAD Web",
    category: "Scripted 3D CAD",
    license: "MIT",
    version: "v2.12.0",
    upstreamUrl: "https://github.com/jscad/OpenJSCAD.org",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/jscad/index.html",
    fallbackUrl: "https://openjscad.xyz/",
    mode: "iframe",
    embedUrl: "/tools/jscad/index.html",
    liveMonitored: false,
    description:
      "Official open-source programmatic 3D CAD modeling suite powered by OpenJSCAD WebAssembly and Three.js.",
  },
  {
    id: "solvespace-web",
    name: "SolveSpace Web CAD",
    shortLabel: "SolveSpace Web",
    category: "Mechanical CAD",
    license: "GPL-3.0",
    version: "v3.1",
    upstreamUrl: "https://github.com/solvespace/solvespace",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/solvespace/index.html",
    fallbackUrl: "https://solvespace.com/webver.pl",
    mode: "iframe",
    embedUrl: "/tools/solvespace/index.html",
    liveMonitored: false,
    description:
      "Lightweight constraint-based 2D/3D parametric mechanical CAD compiled to WebAssembly (source code available via upstream repository).",
  },
  {
    id: "freecad-container",
    name: "Cloud FreeCAD Container (Selkies/KasmVNC)",
    shortLabel: "Cloud FreeCAD",
    category: "Mechanical CAD",
    license: "LGPL-2.1+",
    version: "v1.0.0",
    upstreamUrl: "https://github.com/FreeCAD/FreeCAD",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "",
    mode: "iframe",
    embedUrl: "",
    liveMonitored: false,
    description:
      "Self-hosted Docker FreeCAD 1.0+ streamed over HTTPS for all browsers & low-end laptops.",
  },
  {
    id: "quirk-quantum",
    name: "Quirk Quantum Circuit Simulator",
    shortLabel: "Quirk Quantum",
    category: "Quantum Computing",
    license: "Apache-2.0",
    version: "v0.12.0",
    upstreamUrl: "https://github.com/Strilanc/Quirk",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/quirk/index.html",
    fallbackUrl: "https://algassert.com/quirk",
    mode: "iframe",
    embedUrl: "/tools/quirk/index.html",
    liveMonitored: false,
    description:
      "Drag-and-drop up to 16-qubit open-source quantum circuit simulator with real-time Bloch spheres and state-vector amplitudes.",
  },
  {
    id: "3dmol-viewer",
    name: "3Dmol.js Molecular & Protein Viewer",
    shortLabel: "3Dmol Viewer",
    category: "Biotech & Materials",
    license: "BSD-3-Clause / MIT",
    version: "v2.4.2 / Mol* v4.9.0",
    upstreamUrl: "https://github.com/3dmol/3Dmol.js",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "/tools/3dmol/index.html",
    fallbackUrl: "https://3dmol.csb.pitt.edu/viewer.html?pdb=1YCR&style=cartoon:color~spectrum",
    mode: "iframe",
    embedUrl: "/tools/3dmol/index.html",
    liveMonitored: false,
    description:
      "Hardware-accelerated WebGL 3D molecular, protein PDB, and crystal structure explorer powered by 3Dmol.js and Mol*.",
  },
  {
    id: "phet-molecule-shapes",
    name: "PhET 3D Molecule Shapes & VSEPR Lab",
    shortLabel: "Molecule Shapes",
    category: "Biotech & Materials",
    license: "CC-BY-4.0 (Commercial Agreement Required)",
    version: "v1.4.28",
    upstreamUrl: "https://phet.colorado.edu",
    commercialStatus: "Gated (Commercial License Required)",
    commercialGated: true,
    gateFlag: "REACT_APP_PHET_COMMERCIAL_LICENSE",
    nativeAlternativeAvailable: true,
    selfHosted: false,
    selfHostedUrl: "/tools/phet/molecule-shapes_en.html",
    fallbackUrl: "https://phet.colorado.edu/sims/html/molecule-shapes/latest/molecule-shapes_en.html",
    mode: "iframe",
    embedUrl: "/tools/phet/molecule-shapes_en.html",
    liveMonitored: false,
    description:
      "Interactive 3D molecular bonding geometry and VSEPR simulation. Gated behind commercial license; built-in Three.js visualizer active by default.",
  },
  {
    id: "phet-greenhouse",
    name: "PhET Greenhouse Effect & Climate Lab",
    shortLabel: "Climate Lab",
    category: "Climate & Earth",
    license: "CC-BY-4.0 (Commercial Agreement Required)",
    version: "v1.1.20",
    upstreamUrl: "https://phet.colorado.edu",
    commercialStatus: "Gated (Commercial License Required)",
    commercialGated: true,
    gateFlag: "REACT_APP_PHET_COMMERCIAL_LICENSE",
    nativeAlternativeAvailable: true,
    selfHosted: false,
    selfHostedUrl: "/tools/phet/greenhouse-effect_en.html",
    fallbackUrl: "https://phet.colorado.edu/sims/html/greenhouse-effect/latest/greenhouse-effect_en.html",
    mode: "iframe",
    embedUrl: "/tools/phet/greenhouse-effect_en.html",
    liveMonitored: false,
    description:
      "Simulate atmospheric greenhouse gas concentrations and radiative balance. Gated behind commercial license; built-in Pyodide model active by default.",
  },
  {
    id: "phet-gravity-orbits",
    name: "PhET Gravity & Orbital Mechanics Lab",
    shortLabel: "Gravity & Orbits",
    category: "Space & Aerospace",
    license: "CC-BY-4.0 (Commercial Agreement Required)",
    version: "v1.2.14",
    upstreamUrl: "https://phet.colorado.edu",
    commercialStatus: "Gated (Commercial License Required)",
    commercialGated: true,
    gateFlag: "REACT_APP_PHET_COMMERCIAL_LICENSE",
    nativeAlternativeAvailable: true,
    selfHosted: false,
    selfHostedUrl: "/tools/phet/gravity-and-orbits_en.html",
    fallbackUrl: "https://phet.colorado.edu/sims/html/gravity-and-orbits/latest/gravity-and-orbits_en.html",
    mode: "iframe",
    embedUrl: "/tools/phet/gravity-and-orbits_en.html",
    liveMonitored: false,
    description:
      "Interactive orbital mechanics, gravitational vectors, and satellite trajectories. Gated behind commercial license; built-in p5.js simulator active by default.",
  },
  {
    id: "phet-neuron",
    name: "PhET Action Potential & Neuron Simulator",
    shortLabel: "Neuron Simulator",
    category: "Neurotechnology",
    license: "CC-BY-4.0 (Commercial Agreement Required)",
    version: "v1.1.25",
    upstreamUrl: "https://phet.colorado.edu",
    commercialStatus: "Gated (Commercial License Required)",
    commercialGated: true,
    gateFlag: "REACT_APP_PHET_COMMERCIAL_LICENSE",
    nativeAlternativeAvailable: true,
    selfHosted: false,
    selfHostedUrl: "/tools/phet/neuron_en.html",
    fallbackUrl: "https://phet.colorado.edu/sims/html/neuron/latest/neuron_en.html",
    mode: "iframe",
    embedUrl: "/tools/phet/neuron_en.html",
    liveMonitored: false,
    description:
      "Simulate axonal ion channels and action potential propagation. Gated behind commercial license; built-in Hodgkin-Huxley simulator active by default.",
  },
  {
    id: "phet-energy-forms",
    name: "PhET Energy Forms, Solar & Turbine Lab",
    shortLabel: "Energy & Solar Lab",
    category: "Renewable Energy",
    license: "CC-BY-4.0 (Commercial Agreement Required)",
    version: "v1.3.18",
    upstreamUrl: "https://phet.colorado.edu",
    commercialStatus: "Gated (Commercial License Required)",
    commercialGated: true,
    gateFlag: "REACT_APP_PHET_COMMERCIAL_LICENSE",
    nativeAlternativeAvailable: true,
    selfHosted: false,
    selfHostedUrl: "/tools/phet/energy-forms-and-changes_en.html",
    fallbackUrl: "https://phet.colorado.edu/sims/html/energy-forms-and-changes/latest/energy-forms-and-changes_en.html",
    mode: "iframe",
    embedUrl: "/tools/phet/energy-forms-and-changes_en.html",
    liveMonitored: false,
    description:
      "Model solar panels, hydro/steam turbines, and thermal energy conversion. Gated behind commercial license; built-in thermal simulator active by default.",
  },
  {
    id: "phet-circuit-dc",
    name: "PhET DC Circuit Construction Kit",
    shortLabel: "DC Circuit Lab",
    category: "Electronics & Energy",
    license: "CC-BY-4.0 (Commercial Agreement Required)",
    version: "v1.3.16",
    upstreamUrl: "https://phet.colorado.edu",
    commercialStatus: "Gated (Commercial License Required)",
    commercialGated: true,
    gateFlag: "REACT_APP_PHET_COMMERCIAL_LICENSE",
    nativeAlternativeAvailable: true,
    selfHosted: false,
    selfHostedUrl: "/tools/phet/circuit-construction-kit-dc_en.html",
    fallbackUrl: "https://phet.colorado.edu/sims/html/circuit-construction-kit-dc/latest/circuit-construction-kit-dc_en.html",
    mode: "iframe",
    embedUrl: "/tools/phet/circuit-construction-kit-dc_en.html",
    liveMonitored: false,
    description:
      "Build DC circuits with batteries, resistors, and ammeters. Gated behind commercial license; CircuitVerse / CircuitJS1 active by default.",
  },
  {
    id: "umap-gis-studio",
    name: "MapLibre GL & Geospatial GIS Studio",
    shortLabel: "MapLibre GIS",
    category: "GIS & Precision Agri",
    license: "BSD-3-Clause",
    version: "v4.7.1",
    upstreamUrl: "https://github.com/maplibre/maplibre-gl-js",
    commercialStatus: "Permitted with Attribution",
    attributionNotice: "© OpenStreetMap contributors (ODbL) | MapLibre GL JS (BSD-3)",
    attributionLink: "https://www.openstreetmap.org/copyright",
    selfHosted: true,
    selfHostedUrl: "/tools/maplibre/index.html",
    fallbackUrl: "https://umap.openstreetmap.fr/en/map/new/",
    mode: "iframe",
    embedUrl: "/tools/maplibre/index.html",
    liveMonitored: false,
    description:
      "Interactive geospatial vector mapping powered by MapLibre GL JS and Protomaps PMTiles with mandatory OpenStreetMap attribution.",
  },
  {
    id: "custom-oss-tool",
    name: "Custom Free / Open-Source Tool URL",
    shortLabel: "Custom OSS Tool",
    category: "Custom Lab",
    license: "Open Source / Verified Self-Hosted",
    version: "User-Specified",
    upstreamUrl: "https://github.com",
    commercialStatus: "Permitted",
    selfHosted: true,
    selfHostedUrl: "",
    mode: "iframe",
    embedUrl: "",
    liveMonitored: false,
    description:
      "Attach any verified self-hosted or commercially compliant open-source browser tool URL to internship assignments.",
  },
];

export const SECTOR_TOOL_MAP = {
  "advanced-ai": [
    "python-lab",
    "jupyter-lite",
    "sql-lab",
    "data-lab",
    "cpp-compiler",
    "typescript-compiler",
    "java-compiler",
    "regex-json-lab",
    "mermaid-studio",
  ],
  "quantum-computing": [
    "quirk-quantum",
    "python-lab",
    "jupyter-lite",
    "cpp-compiler",
    "data-lab",
    "cyberchef-lab",
    "bash-shell-lab",
    "markdown-lab",
  ],
  "climate-tech": [
    "phet-greenhouse",
    "umap-gis-studio",
    "data-lab",
    "python-lab",
    "sql-lab",
    "web-sandbox",
    "html-css-js-studio",
    "markdown-lab",
  ],
  biotech: [
    "3dmol-viewer",
    "phet-molecule-shapes",
    "python-lab",
    "jupyter-lite",
    "data-lab",
    "sql-lab",
    "bash-shell-lab",
    "markdown-lab",
  ],
  "materials-science": [
    "phet-molecule-shapes",
    "3dmol-viewer",
    "builtin-cad",
    "jscad-studio",
    "data-lab",
    "python-lab",
    "ruby-compiler",
    "markdown-lab",
  ],
  "space-exploration": [
    "phet-gravity-orbits",
    "builtin-cad",
    "openscad-wasm",
    "cpp-compiler",
    "python-lab",
    "go-rust-compiler",
    "data-lab",
    "p5js-editor",
  ],
  neurotechnology: [
    "phet-neuron",
    "python-lab",
    "jupyter-lite",
    "data-lab",
    "circuit-sim",
    "cpp-compiler",
    "csharp-compiler",
    "mermaid-studio",
  ],
  "precision-agriculture": [
    "umap-gis-studio",
    "wokwi-sim",
    "data-lab",
    "sql-lab",
    "python-lab",
    "php-compiler",
    "web-sandbox",
    "html-css-js-studio",
  ],
  "advanced-robotics": [
    "wokwi-sim",
    "circuit-sim",
    "phet-circuit-dc",
    "builtin-cad",
    "jscad-studio",
    "cpp-compiler",
    "python-lab",
    "freecad-wasm",
  ],
  "renewable-energy": [
    "phet-energy-forms",
    "phet-circuit-dc",
    "circuit-sim",
    "data-lab",
    "builtin-cad",
    "python-lab",
    "sql-lab",
    "markdown-lab",
  ],
  "architecture-built-environment": [
    "builtin-cad",
    "openscad-wasm",
    "freecad-wasm",
    "solvespace-web",
    "diagram-studio",
    "excalidraw-board",
    "whiteboard-lab",
    "html-css-js-studio",
    "livecodes-playground",
  ],
};

export function getToolsForSector(sectorId) {
  const toolIds = SECTOR_TOOL_MAP[sectorId] || [];
  return toolIds
    .map((id) => FREE_TOOL_CATALOG.find((t) => t.id === id))
    .filter(Boolean);
}

export function getToolMeta(toolId) {
  const found = FREE_TOOL_CATALOG.find((t) => t.id === toolId);
  if (found) return found;
  return {
    id: toolId || "builtin-cad",
    name: "3D CAD Studio",
    shortLabel: "CAD",
    category: "Mechanical CAD",
    license: "MIT / LGPL-2.1",
    version: "r170",
    upstreamUrl: "https://github.com/mrdoob/three.js",
    commercialStatus: "Permitted",
    selfHosted: true,
    mode: "cad",
    liveMonitored: false,
    description: "SolidWorks-style parametric 3D CAD modeling inside EduTechEx.",
  };
}

export default FREE_TOOL_CATALOG;
'''

with open('frontend/src/components/WorkSpace/toolCatalog.js', 'w', encoding='utf-8') as f:
    f.write(script.strip() + '\n')

print("Updated toolCatalog.js successfully.")
