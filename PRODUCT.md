# PRODUCT.md — FOC Forma

## Product Identity
- **Name:** FOC Forma
- **Category:** Personal Trainer & Student Fitness Management PWA (Operate mode)
- **Language:** Português do Brasil (`pt-BR`)
- **Platform:** Mobile-first & desktop responsive PWA (installable, offline-capable for gym use)

## Users & Real Usage Scenes
1. **Personal Trainer (Personal):** Uses on desktop/tablet/phone between sessions to manage students, assemble workout splits, upload or pick animated exercise demos, conduct physical assessments (anamnesis, anthropometry, Pollock 3/7 skinfolds, authorized progress photos), and export comparative PDF reports.
2. **Aluno (Student):** Uses primarily on mobile inside a gym (often bright lighting, sweaty hands, weak signal) to view today's workout, watch animated execution guides with step-by-step instructions and common mistakes, check off sets/exercises with load tracking, use a rest timer, and follow personal evolution charts and assessments.

## Visual World & Brand Constraints (Pinned by CLAUDE.md)
- **Mode:** Operate — crisp, clinical-athletic precision, earned familiarity, zero decoration noise.
- **Palette (FOC Smart):**
  - Canvas: `#f7f8f7`
  - Elevated Surface: `#ffffff`
  - Secondary Panel Surface: `#eef1f0`
  - Primary Ink / Dark Anchor: `#16181C`
  - Brand Accent: `#35C8D8` (used on dark surfaces `#16181C`, active indicators, focus rings, chart highlights)
  - Accessible Accent Ink on Light: `#0F7A87` (>= 4.5:1 contrast on white and `#f7f8f7`)
- **Typography:** Space Grotesk (brand wordmark, page headings, display figures) + Inter (UI controls, tables, labels, forms, body with tabular numerals).
- **Hard Bans:** No emojis anywhere in UI, no neon glows, no gradient text, no eyebrow/kicker labels above headings, no pricing on public pages.

## Compliance & Privacy (LGPD)
- Health measurements and progress photos are sensitive personal data (LGPD Art. 5º II / Art. 11).
- Explicit student consent required for health data processing; separate explicit opt-in required before uploading or displaying evolution photos.
- Strict role-based isolation: Personal sees only their students; Student sees strictly their own data (enforced via Supabase RLS and mirrored in Demo Local mode).

## Assumptions (Autonomous Build)
- Supabase credentials are not yet provided; the app ships with full Supabase integration (SQL migrations + RLS + Storage + typed client) and falls back cleanly to a clearly marked Local Demo Mode (`MODO DEMO`) until `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured.
