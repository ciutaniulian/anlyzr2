# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: React, TypeScript, and Vite for a frontend-first implementation with typed mock services. Backend, authentication, search, AI, and persistence integrations are intentionally deferred.

## Users

Primary users are founders, operators, venture builders, and product teams evaluating early business ideas. They arrive with an incomplete idea and a target market, then need a research-grade workspace that helps them assess viability, risks, competitors, and evidence without feeling like a chat transcript.

## Product Purpose

Analyzr is an AI-powered business idea validation workspace. Users enter a rough business idea and target market, then receive structured validation output: SWOT analysis, real-looking competitor profiles with websites and summaries, citations or sources where available, and a persisted history of prior analyses.

## Positioning

Analyzr turns messy idea input into a professional validation report workspace. The product should feel like a premium research instrument: structured, evidence-aware, revisit-able, and decision-oriented rather than conversational or generic-dashboard driven.

## Operating Context

Users work in focused research sessions where they compare strategic signals, open competitors, inspect cited sources, and return to previous analyses. The interface must support compact scanning, credible mock data, reopened history, loading and error states, and responsive layouts that remain useful on laptop, tablet, and mobile widths.

## Capabilities and Constraints

- Build frontend-first only in this phase.
- Do not integrate Spring Boot, JWT, Tavily, OpenAI, or a database yet.
- Use realistic typed mock data and mock services so important interactions can be exercised in-browser.
- Initial implementation target is one polished main analysis workspace screen.
- Required surfaces represented in the mock experience: app shell/sidebar, new-analysis entry, loading/progress or completed report, SWOT, competitors, sources, history/reopen, empty/loading/error states, and responsive behavior.

## Brand Commitments

Preserve the Analyzr name and product identity as a serious AI business validation workspace. Visual execution should be calm, premium, technical, precise, medium-high density, and neutral-first with restrained accent usage.

## Evidence on Hand

- Primary requested reference path `D:/claim-flow-analyzer` was unavailable in this environment.
- Nearest local reference inspected: `D:/claim-flow-opus`.
- Screenshot references found and inspected:
  - `C:/Users/ciuta/Pictures/Screenshots/Screenshot 2026-08-26 173420.png`
  - `C:/Users/ciuta/Pictures/Screenshots/Screenshot 2026-08-26 173437.png`
  - `C:/Users/ciuta/Pictures/Screenshots/Screenshot 2026-08-26 183656.png`
- Screenshot reference `/mnt/data/image.png` was not found after searching common workspace, screenshot, download, temp, and Codex locations.
- No real customer claims, benchmarks, testimonials, or production data are available; mock data must remain clearly synthetic in code and documentation.

## Product Principles

- Research workspace over chatbot: structure the output into durable analysis surfaces, not a message feed.
- Evidence is part of the interface: competitors, sources, and confidence cues must be inspectable.
- Premium means restraint: dense, aligned, quiet, and precise beats decorative.
- Mock now, integrate later: preserve frontend architecture boundaries so real services can replace mock services cleanly.
- History matters: prior analyses should feel like saved research assets, not transient prompts.

## Accessibility & Inclusion

The web interface should preserve keyboard access, visible focus, readable contrast, responsive text, and clear states for loading, empty, disabled, and error conditions.
