# Design Tokens

Canonical guide for the BRAINZ visual token system. Architecture rules live in [frontend-architecture-blueprint.md](./frontend-architecture-blueprint.md) (§21–22) and [ADR-021](../decisions/ADR-021-frontend-design-system-and-ux-principles.md).

## Where tokens live

| File | Role |
| --- | --- |
| `apps/web/src/app/styles/tokens.css` | **Source of truth** — CSS custom properties for light, dark, and system |
| `apps/web/src/app/styles/theme.css` | Maps tokens into Tailwind v4 via `@theme inline` |
| `apps/web/src/app/styles/base.css` | Global foundations (a11y, mobile, typography defaults) |
| `apps/web/src/app/styles/index.css` | Entry import used by the app |

Concrete color values belong **only** in `tokens.css` (and equivalent token definition files). Feature modules must not define competing palettes, type scales, or breakpoint systems.

## How Tailwind consumes tokens

1. CSS variables are defined on `:root` / `.light` / `[data-theme="light"]` and `.dark` / `[data-theme="dark"]`.
2. `@theme inline` exposes them as Tailwind theme keys, e.g. `--color-primary: var(--primary)`.
3. Components use **semantic utilities**:

```txt
bg-background
bg-surface
text-foreground
text-muted-foreground
text-text-primary
border-border
bg-primary
text-primary-foreground
bg-destructive
```

`@theme inline` (not plain `@theme`) is required so dark/light overrides stay live at runtime.

## How shadcn consumes tokens

`apps/web/components.json` points at `src/app/styles/index.css` with `cssVariables: true` and an empty Tailwind config (v4 CSS-first).

shadcn-expected tokens are mapped in `tokens.css` / `theme.css`:

- `background`, `foreground`
- `card`, `card-foreground`
- `popover`, `popover-foreground`
- `primary`, `primary-foreground`
- `secondary`, `secondary-foreground`
- `muted`, `muted-foreground`
- `accent`, `accent-foreground`
- `destructive` (+ BRAINZ `destructive-foreground` / `destructive-subtle`)
- `border`, `input`, `ring`
- `sidebar-*`, `chart-1`…`chart-5`

Generated components under `src/ui/` should keep using these semantic class names. Do not rewrite generated components to palette classes.

## Dark and light themes

- **Dark is the product default** (`<html class="dark" data-theme="dark">`).
- **Light is intentionally authored** in the same file — not an automatic inversion.
- **System** is supported via `data-theme="system"` plus `prefers-color-scheme`, with class sync helpers in `src/shared/lib/theme.ts`.

Supported preferences: `dark` | `light` | `system`.

Theme preference is **not persisted** yet. Apply at runtime with `applyThemePreference()`.

Dev verification: `/dev/tokens` (internal route; not a product surface).

## Brand palette changes (for designers)

To change brand identity without touching feature code:

1. Edit `--primary`, `--primary-hover`, `--primary-active`, `--primary-foreground` in **both** light and dark sections of `tokens.css`.
2. Adjust related accents if needed (`--accent`, `--sidebar-accent`, `--ring`, `--focus`, chart series).
3. Verify contrast on `primary` / `primary-foreground` in both themes.
4. Open `/?dev=tokens` and check actions, focus rings, and sidebar accents.
5. Do **not** search-and-replace feature files for color classes.

Neutrals: adjust `--background`, `--surface*`, `--border*`, `--text-*`.
Radii / elevation / type: adjust `--radius*`, `--shadow*`, `--font-*`, `--text-body`, etc. in `tokens.css`.

## When a new token is justified

Add a token only when there is a **named role** reused across screens (e.g. a new status or surface level). Do not add tokens for one-off decoration.

Process: add CSS variable → map in `@theme inline` → use semantic utility → document here if it is a new category.

## Token categories

- Core surfaces (`background`, `surface`, `surface-subtle`, `surface-elevated`, `surface-overlay`)
- Text (`text-primary` … `text-inverse`, plus shadcn `foreground` / `muted-foreground`)
- Borders & interaction (`border*`, `input`, `ring`, `focus`)
- Brand & actions (`primary*`, `secondary*`, `accent*`)
- Semantic states (`success*`, `warning*`, `destructive*`, `info*`)
- Navigation (`sidebar*`)
- Charts (`chart-1` … `chart-5`)
- Radius, shadows, typography, page/layout spacing

## Preferred spacing (Tailwind scale + layout tokens)

Prefer Tailwind spacing for local gaps. Prefer layout tokens for page chrome:

| Use | Prefer |
| --- | --- |
| Page padding | `page-padding` utility / `--page-padding-x|y` (responsive) |
| Section gaps | `--section-gap` / `section-stack` |
| Card padding | `--card-padding` |
| Control gaps | `--control-gap` |
| Dense tables | `--table-cell-padding-*` |

## Allowed vs prohibited usage

**Allowed**

```tsx
<button className="bg-primary text-primary-foreground hover:bg-primary-hover">
  Save
</button>

<div className="bg-surface border border-border text-text-secondary">
  Meta
</div>
```

**Prohibited**

```tsx
<button className="bg-blue-600 text-white">Save</button>

<div className="bg-zinc-900 text-emerald-400" style={{ color: "#22c55e" }}>
  Meta
</div>
```

Hardcoded `hex` / `rgb` / `hsl` / `oklch` and Tailwind palette classes belong only in centralized token files — never in feature modules (unless a documented exceptional case).

## Visual ownership stack

```text
Global tokens          → define the visual language
shadcn components      → consume tokens
UI wrappers / variants → standardize behavior
Feature components     → compose UI only (no concrete palette)
```
