---
name: "DEVNOTES — Design System"
description: "Editorial SaaS design system for DEVNOTES, a technology and engineering knowledge platform with an integrated Admin Studio CMS."
---

## Overview

**DEVNOTES** (_"Ideas. Knowledge. Engineering."_) is a dual-surface technology and engineering knowledge platform combining a calm, high-legibility public publication with a precision Admin Studio CMS.

- **Brand Identity:** Minimal geometric blue-to-purple angle brackets `<>` icon paired with a bold uppercase **DEVNOTES** wordmark (`#171923`). The public header displays the 10px muted subtitle _"Ideas. Knowledge. Engineering."_ (`#697386`) beneath the wordmark; the admin sidebar displays an _"ADMIN STUDIO"_ pill badge (9px uppercase, `#5665F5` on `#EEF0FF`).
- **Aesthetic Direction:** Premium editorial SaaS combining Stripe and Linear precision with Medium and Notion warmth. Clean whitespace, sharp 1px structural borders, realistic engineering content, zero lorem ipsum, zero browser frames, and zero clutter.
- **Theme Polarity:** Light-first (`#FAFAFC` canvas, `#FFFFFF` elevated cards) with a dedicated `#171923` dark surface for syntax-highlighted code blocks and full dark-mode token support for the theme toggle.

## Colors

All brand, surface, text, and status hex values are strictly enforced across both the public reading experience and the Admin Studio CMS.

- **Canvas & Surfaces:** `#FAFAFC` primary canvas background, `#FFFFFF` elevated cards and sticky navigation bars, and `#F1F3F8` secondary/subtle surfaces.
- **Text Hierarchy:** `#171923` deep charcoal-navy for primary headings and body copy; `#697386` for muted metadata, subtitles, and secondary labels.
- **Accents:** `#5665F5` Electric Blue for primary buttons, active tabs, active links, and active states. `#9166EE` Purple is paired with `#5665F5` **only** for highlighted hero headline gradients and secondary chart series. `#22B8CF` Cyan is reserved for secondary category and metric icons.
- **Semantic Status:** `#20A779` Success Green (`#ECFDF5` soft bg) for published badges and positive trends; `#F59E0B` Warning Orange (`#FFFBEB` soft bg) for needs-improvement states; `#EF4444` Error Red (`#FEF2F2` soft bg) for destructive actions and danger zones.
- **Code & Borders:** `#171923` dark surface for syntax-highlighted code blocks; `#E7E9F0` 1px solid for all borders and dividers.

```yaml
colors:
  electric-blue: "#5665F5"
  accent-purple: "#9166EE"
  cyan-accent: "#22B8CF"
  pill-bg: "#EEF0FF"
  pill-text: "#5665F5"
  code-surface: "#171923"
  success: "#20A779"
  on-success: "#002114"
  success-soft: "#ECFDF5"
  on-success-soft: "#005138"
  warning: "#F59E0B"
  on-warning: "#2A1700"
  warning-soft: "#FFFBEB"
  on-warning-soft: "#653E00"
  error: "#EF4444"
  on-error: "#410004"
  error-soft: "#FEF2F2"
  on-error-soft: "#930013"
  light:
    primary: "#5665F5"
    on-primary: "#FFFFFF"
    primary-container: "#EEF0FF"
    on-primary-container: "#1E2EC5"
    secondary: "#9166EE"
    on-secondary: "#200052"
    background: "#FAFAFC"
    on-background: "#171923"
    surface: "#FFFFFF"
    on-surface: "#171923"
    surface-subtle: "#F1F3F8"
    on-surface-subtle: "#171923"
    muted: "#697386"
    outline: "#E7E9F0"
    outline-variant: "#E7E9F0"
  dark:
    primary: "#7985FF"
    on-primary: "#000766"
    primary-container: "#1E2EC5"
    on-primary-container: "#DFE0FF"
    secondary: "#B99AFF"
    on-secondary: "#24005B"
    background: "#10121A"
    on-background: "#F1F3F8"
    surface: "#171923"
    on-surface: "#FFFFFF"
    surface-subtle: "#1E212E"
    on-surface-subtle: "#F1F3F8"
    muted: "#949AA8"
    outline: "#2E303B"
    outline-variant: "#2E303B"
```

## Typography

A crisp geometric sans-serif pairing (**Plus Jakarta Sans** for display/section headings and **Inter** for UI controls and long-form engineering prose) anchored by **JetBrains Mono** for code blocks and keyboard shortcuts (`⌘K` / `Ctrl + K`).

- **Iconography:** Crisp `1.5px` stroke **Lucide** outline icons throughout navigation, cards, and admin controls.

Icons: Lucide

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 56px
    letterSpacing: -0.96px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.64px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.42px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.22px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.18px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.66px
  label-xs:
    fontFamily: "Inter"
    fontSize: 10px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.1px
  label-badge:
    fontFamily: "Inter"
    fontSize: 9px
    fontWeight: 600
    lineHeight: 12px
    letterSpacing: 0.72px
  code-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  code-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0px
```

## Layout & Spacing

Three purpose-built application shells share a strict `8px` spacing grid (with `4px` micro-steps):

- **Public Shell (1440px Desktop):** `1200px` centered container, sticky `64px` `#FFFFFF` top navbar (Logo left; _Home, Explore, Programming, Engineering, Projects, Life Lessons_ center; `⌘K` Search bar, _Write_ button, _Sign In_ button, Theme toggle right), and a 4-column editorial footer with a newsletter banner directly above it.
- **Admin Studio Shell (1440px Desktop):** Fixed `240px` `#FFFFFF` left sidebar with a `1px solid #E7E9F0` right border, compact `60px` top bar (search, notifications, theme toggle, _View Website_ button, creator avatar), and a scrollable `#FAFAFC` main workspace.
- **Mobile Shell (375px):** Independently designed responsive layout with zero horizontal overflow, stacked cards, collapsible drawer menus, horizontally scrollable category chips/tabs, and `16px` readable body text.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
  section: 64px
```

## Elevation & Depth

Hierarchy relies on crisp `1px solid #E7E9F0` structural borders and tonal separation between `#FAFAFC` canvas and `#FFFFFF` cards. Elevated surfaces use an ultra-subtle shadow (`0 1px 3px rgba(23, 25, 35, 0.04)`) rather than heavy drop shadows. Overlays and command palettes (`⌘K`) use a soft scrim with a clean `1px` border.

## Shapes

Consistent, restrained corner radii separate interactive controls from content containers:

- **Buttons & Inputs:** `8px` (`DEFAULT`) for a sharp, technical feel.
- **Standard Cards:** `12px` (`md`).
- **Featured Banners & Newsletter Callouts:** `16px` (`lg`).
- **Pills, Badges & Avatars:** `9999px` (`full`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and understated, matching Linear/Stripe responsiveness. Interactive state changes (hover, active tab indicator, toggle switch) complete in `100ms`; drawers and command palettes enter in `200ms` with smooth deceleration and exit in `150ms`. Nothing loops or animates purely for decoration, and `prefers-reduced-motion` is respected.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Authoritative, clear, and collegial—written by engineers for engineers. Avoid marketing fluff, exclamation-heavy copy, and placeholder text.
- **Capitalization:** Sentence case for article titles, form labels, and descriptions; Title Case for top-level navigation items and primary CTA buttons (_Write_, _Sign In_, _View Website_); uppercase (`11px` / `9px`) exclusively for micro category pills and the `ADMIN STUDIO` badge.
- **Realistic Content:** Always populate examples with authentic engineering topics (distributed systems, TypeScript compilers, Kubernetes autoscaling, PostgreSQL indexing, engineering leadership) and real metrics—never lorem ipsum.
- **Empty & Error States:** State clearly what is missing or failed and provide a direct recovery action (e.g., _"No drafts match 'raft-consensus'. Clear filters"_).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
