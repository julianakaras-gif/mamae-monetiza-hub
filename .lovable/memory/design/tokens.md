---
name: Talento design tokens
description: Full color palette, fonts, borders, shadows for Talento (rebrand of Prospera, Dec 2026)
type: design
---

## Colors (rosé e vinho)

- creme: #FBF6F3 (app background)
- blush: #F0D9D3 (soft backgrounds, tags)
- blush-light: #F0E4E0 (borders, muted surfaces)
- rosé: #C98B86 (accents, highlights)
- vinho: #7A2E43 (primary buttons, titles, active states)
- vinho-escuro: #4F1D2C (sidebar, dark hero backgrounds)
- dourado: #B8925A (stars, favorites, small details)
- text: #3D2A2E (main text)
- text-muted: #7A6467 (secondary text)
- Tokens live in src/index.css as HSL (legacy names sage-*, gold, ivory, warm-brown now hold these rosé/vinho values).
- NEVER reintroduce the old green/sage/ivory palette (#1C3C2C, #3A5C46, #6E9876, #B6D0BE, #C6A86C, #F5F1E9).

## Fonts

- Cormorant Garamond (serif) for headings, logo "Talento", `.font-display`
- Montserrat for body text, `.font-sans`

## Phase colors

Use only tones from the palette above (vinho, rosé, dourado, blush, text-muted).

## Rules

- Background: #FBF6F3 (creme)
- Text on vinho: creme. Text on light backgrounds: #3D2A2E.
- Border radius: 12-20px cards, 40px pill buttons
- Max shadow: 0 4px 16px rgba(0,0,0,0.08)
- NEVER use em dash (--) in UI text
- All screen entries use .animate-fade-in
