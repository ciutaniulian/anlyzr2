# DESIGN.md

# Design System: Apple Light Silver Aluminum & VisionOS Glassmorphism

<!-- impeccable:design-schema 1 -->

## Design Thesis

Anlyzr is an Apple-crafted business validation OS. It rejects heavy dark gradients and cluttered SaaS dashboards in favor of crisp silver aluminum (`#f5f5f7`), VisionOS translucent frosted glass, razor-thin hairline borders, and San Francisco typography.

## Color System

### Palette Roles
- **Background Canvas (`--bg`)**: `#eef2f9` base with vibrant multi-node chromatic mesh (`rgba(0, 122, 255, 0.32)` Azure, `rgba(175, 82, 222, 0.30)` Orchid, `rgba(48, 209, 88, 0.26)` Emerald, `rgba(255, 149, 0, 0.26)` Amber, and `rgba(0, 199, 217, 0.28)` Cyan)
- **Glass Panel Surface (`--surface`)**: `rgba(255, 255, 255, 0.78)` with `backdrop-filter: blur(24px) saturate(200%)` and top specular rim
- **Solid White Surface (`--surface-solid`)**: `#ffffff`
- **Subtle Surface (`--surface-subtle`)**: `rgba(0, 0, 0, 0.025)`
- **Strong Surface (`--surface-strong`)**: `rgba(0, 0, 0, 0.05)`
- **Ink / Body Text (`--ink`)**: `#1d1d1f` (High-contrast Apple Dark Slate)
- **Muted Text (`--muted`)**: `#86868b` (Apple secondary gray)
- **Faint Text (`--faint`)**: `#a1a1a6` (Apple tertiary gray)
- **Hairline Border (`--line`)**: `rgba(0, 0, 0, 0.08)`
- **Strong Border (`--line-strong`)**: `rgba(0, 0, 0, 0.16)`

### Accent & Status Accents
- **Primary Accent (`--accent`)**: `#0071e3` (Apple San Francisco Blue)
- **Accent Soft (`--accent-soft`)**: `rgba(0, 113, 227, 0.08)`
- **Success (`--good`)**: `#34c759` (Apple System Green)
- **Success Soft (`--good-soft`)**: `rgba(52, 199, 89, 0.12)`
- **Warning (`--warn`)**: `#ff9500` (Apple System Orange)
- **Warning Soft (`--warn-soft`)**: `rgba(255, 149, 0, 0.12)`
- **Bad / Danger (`--bad`)**: `#ff3b30` (Apple System Red)
- **Bad Soft (`--bad-soft`)**: `rgba(255, 59, 48, 0.12)`

## Typography

- **Font Family (`--font-sans`)**: `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "SF Pro", "Plus Jakarta Sans", system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`
- **Monospace Family (`--font-mono`)**: `ui-monospace, SFMono-Regular, "SF Mono", Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`
- **Type Scale & Optical Tracking**:
  - **Display / XL (3.25rem / 52px)**: `font-weight: 700; line-height: 1.05; letter-spacing: -0.035em;`
  - **Title LG (2.25rem / 36px)**: `font-weight: 650; line-height: 1.10; letter-spacing: -0.028em;`
  - **Title MD (1.5rem / 24px)**: `font-weight: 600; line-height: 1.20; letter-spacing: -0.022em;`
  - **Title SM (1.125rem / 18px)**: `font-weight: 600; line-height: 1.30; letter-spacing: -0.015em;`
  - **Body (1rem / 16px)**: `font-weight: 400; line-height: 1.55; letter-spacing: -0.005em;`
  - **Metadata (0.8125rem / 13px)**: `font-weight: 500; line-height: 1.40; letter-spacing: 0.005em;`
  - **Caption (0.75rem / 12px)**: `font-weight: 500; line-height: 1.35; letter-spacing: 0.012em;`
  - **Eyebrow / Badges**: `font-weight: 650; font-size: 0.6875rem; letter-spacing: 0.06em; text-transform: uppercase;`
- **Tabular Data & Metrics**: `font-variant-numeric: tabular-nums; font-feature-settings: "tnum"` on all scores, percentages, metrics, and dates.

## Materials & Elevation

- **VisionOS Frosted Glass**: `background: rgba(255, 255, 255, 0.78)`, `backdrop-filter: blur(20px) saturate(180%)`, `box-shadow: 0 4px 24px rgba(0, 0, 0, 0.04), inset 0 1px 1px rgba(255, 255, 255, 0.85)`
- **Border Radii**:
  - Small Controls / Badges: `8px` / `980px` (pill)
  - Standard Cards: `12px`
  - Large Panels: `18px`
  - Modal / Spotlight Cards: `20px`

## Component Guidelines

### Buttons & Interactive Controls
- **Primary Pill Action**: `background: #0071e3`, `color: #ffffff`, `border-radius: 980px`, `box-shadow: 0 4px 14px rgba(0, 113, 227, 0.22)`
- **Segmented Control (Tab Bar)**: `background: rgba(0, 0, 0, 0.04)`, `border-radius: 10px`, active button: `background: #ffffff`, `box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1)`
- **Status Pills**: `border-radius: 980px`, translucent tinted backgrounds with high-contrast text.

### Spotlight Palette (Command Modal)
- `background: rgba(255, 255, 255, 0.88)`, `backdrop-filter: blur(32px) saturate(190%)`, `border: 1px solid rgba(255, 255, 255, 0.9)`, `box-shadow: 0 24px 60px rgba(0, 0, 0, 0.18)`
