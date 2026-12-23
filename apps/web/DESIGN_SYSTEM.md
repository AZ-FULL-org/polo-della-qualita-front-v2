# Polo della Qualità design system

## Foundation
- Reuse the existing Montserrat and Playfair Display font variables, Tailwind CSS v4 setup, and brand tokens in `src/app/globals.css`.
- Private area surfaces use a light neutral canvas, white cards, navy navigation, and restrained gold accents. KPI semantic colors are blue, green, and orange.
- Use existing CSS/Tailwind primitives. Do not add a component or icon dependency without a concrete need; no shadcn/ui or Lucide package currently exists in this app.

## Component guidance
- Prefer small, typed components with semantic HTML, keyboard accessible controls, visible focus, and appropriate labels.
- Keep server components as the default. Add `"use client"` only for interaction such as sidebar and profile menus.
- Keep data access and credentials on the server. Never pass access tokens to browser components.
- KPI cards accept a label, semantic tone, icon, and a real optional value; support unavailable and communication error states without placeholder numbers.

## Agent workflow
- Before changing App Router behavior, read the installed Next.js guide under `node_modules/next/dist/docs/app/`.
- Preserve public site styling and routes. Add private area changes under `src/app/area-riservata` and `src/components/private-area`.
- Do not add business authorization rules in the frontend. Backend and Keycloak remain authoritative.
