# ADR-021: Frontend Design System and UX Principles

## Status

Accepted

## Context

BRAINZ is an enterprise AI knowledge platform used daily by organizations. The product is not a marketing website, not a consumer app, and not an AI chat product. AI is a capability of the platform; it is not the visual identity.

Frontend work is about to begin. Before any UI implementation, the product needs a durable UX and design philosophy that every future screen, interaction, and visual decision can be judged against — independent of framework, styling library, or component toolkit.

Without this foundation, the UI risks drifting toward flashy AI aesthetics, dashboard theater, or enterprise clutter. This record establishes the visual identity, product personality, and design principles that prevent that drift.

## Decision

BRAINZ frontend UX follows **Quiet Confidence**.

The product must communicate stability, professionalism, clarity, consistency, quality, and confidence. It must never try to impress through flashy UI. The intended first impression is:

> This feels like software built by a company with 100+ engineers.

Not:

> Wow, flashy AI.

This ADR defines principles only. It does not define colors, spacing tokens, components, or implementation technology. Those decisions must follow these principles — and remain replaceable if the stack changes.

## Product personality

BRAINZ balances four traits. Enterprise is dominant.

| Trait | Role |
| --- | --- |
| **Enterprise** | Primary. Trust, structure, predictability, and operational seriousness. |
| **Premium** | Comes from attention to detail — spacing, hierarchy, empty states, error copy — not decoration. |
| **Modern startup** | Efficient, contemporary, and fast to understand. No legacy enterprise heaviness. |
| **AI** | Expressed through workflows (processing, proposals, review) — never through visual gimmicks. |

Personality test: if removing AI-themed visuals would make the product feel incomplete, the identity is wrong. If the product still feels complete as serious knowledge software, the identity is right.

## Inspiration

### Primary

- **Slack** — workspace-first navigation, clear hierarchy, daily-driver density, multi-workspace switching without ceremony.
- **Linear** — quiet precision, restrained motion, strong information hierarchy, and a sense that every pixel earned its place.
- **GitHub** — review as a first-class workflow; tables, diffs, and status as tools for professional judgment rather than entertainment.

### Secondary

- **Stripe Dashboard** — operational clarity; money-grade seriousness applied to lists, details, and next actions.
- **Vercel** — modern restraint; confident emptiness; polish without noise.

### Explicitly avoided

| Avoid | Why |
| --- | --- |
| **Jira** | High cognitive load, dense chrome, and navigation that fights the work. |
| **Salesforce** | Over-configured enterprise sprawl; screens that feel assembled rather than designed. |
| **Oracle** | Legacy enterprise heaviness; form-first visuals that signal age, not trust. |
| **Typical AI-first products** | Glow, gradients-as-identity, chatbot-as-home, and novelty over workflow. |

Inspiration means borrowing judgment, not copying skins.

## Navigation philosophy

Navigation is **workspace-first**.

Hierarchy:

```text
Organization
    ↓
Brain
    ↓
Feature
```

**Brain** is the primary navigation unit because knowledge work is scoped to a Brain: sources, processing, proposals, memories, and access all live there. Organization is the tenancy and switching context; features are tools inside the active Brain.

Sidebar model (Slack-like):

- Persistent sidebar for orientation.
- Support for multiple organizations and multiple brains.
- Switching organization or brain must feel deliberate and cheap — never buried behind multi-step settings flows.
- Feature navigation is secondary to Brain context; users should always know which Brain they are working in.

Deep links and browser history must preserve this hierarchy. A feature screen without Brain context is a design failure.

## Dashboard philosophy

The dashboard is a **workspace**, not a BI dashboard.

Users opening a Brain should immediately understand:

1. What requires attention
2. What AI is currently doing
3. Recent activity
4. What can be done next

Avoid graph-heavy dashboards, vanity metrics, and decorative charts. Prefer actionable lists, status, and clear next steps. Charts are allowed only when they directly support a decision; they are never the centerpiece.

The dashboard exists to reduce time-to-useful-action, not to display analytics theater.

## Density

Target **medium density**.

- More information than Linear (BRAINZ is operational knowledge work, not issue triage alone).
- Less dense than Jira (cognitive load is a product bug).

Information density matters because professionals scan for status, ownership, and next action. Too sparse wastes attention; too dense hides judgment. Screens should reward scanning: clear rows, restrained chrome, and hierarchy that survives a full day of use.

## AI UX philosophy

AI is a **collaborator**, not a chatbot.

Canonical workflow:

```text
Source
    ↓
Processing
    ↓
Knowledge Proposal
    ↓
Human Review
    ↓
Memory
```

Review resembles **GitHub pull requests**, not ChatGPT conversations:

- Proposals are artifacts with status, authorship (system), and review actions.
- Humans approve, reject, or request change — they do not “chat the knowledge into existence.”
- Progress is visible as pipeline state, not as a scrolling dialogue.
- Trust comes from inspectability and control, not from anthropomorphic UI.

Chat may exist later as a capability. It must never become the product’s primary metaphor or home experience.

## Motion

Animation exists only to:

- Confirm actions
- Communicate state changes
- Guide attention

Never for decoration. Prefer short, purposeful transitions. If motion does not change understanding, remove it.

## Color philosophy

Target distribution of visual weight:

| Share | Role |
| --- | --- |
| **~70%** | Neutral surfaces, text, borders, and structure |
| **~20%** | Brand accent used for identity and primary actions |
| **~10%** | Semantic color for meaning |

**Semantic colors** communicate status and outcome: success, warning, danger, information, and in-progress/processing. They must be reserved for meaning — never used as decorative accents.

Brand color must not dominate. A brand-saturated interface reads as marketing or AI novelty. Neutrals carry the work; brand confirms identity; semantic color earns attention when something matters.

Concrete palettes and tokens are deferred. This record only constrains their role.

## Typography

- One font family for the product UI.
- Clear hierarchy (page title, section, body, meta) with minimal levels.
- Optimize for readability during long working sessions.
- Minimize cognitive load: no expressive display type competing with content.

Typography should feel invisible in the best sense: users read the work, not the typeface.

## Iconography

Use **Lucide** icons.

Icons must communicate meaning. Never decorative. Prefer icons that reinforce labels for scanability; avoid icon-only actions unless the meaning is universal and a text alternative exists for accessibility.

## Tables

Tables are the **primary working surface** of BRAINZ.

Every substantial list (sources, processing runs, proposals, memories, members) should assume table semantics unless a stronger pattern is proven.

Tables must support, as applicable:

| Concern | Expectation |
| --- | --- |
| **Sorting** | Predictable, visible active sort |
| **Filtering** | Fast to apply and clear; filters must be visible when active |
| **Sticky headers** | Orientation preserved while scrolling |
| **Bulk actions** | Explicit selection; actions enabled only when valid |
| **Keyboard navigation** | Row focus, activation, and shortcuts where density warrants |
| **Empty states** | Explain emptiness and next action |
| **Loading** | Preserve layout; avoid content jump |
| **Error states** | Actionable recovery, not dead ends |

A table that only displays data without supporting judgment and action is incomplete.

## Empty states

Every empty state must explain:

1. Why it is empty
2. What the user should do next

Avoid decorative illustrations. Prefer concise copy and a clear primary action when one exists. Empty is a moment of guidance, not a blank canvas.

## Error states

Errors must be actionable.

- Avoid technical jargon in user-facing copy.
- Always suggest a next step (retry, fix input, contact admin, wait for processing).
- Preserve user context where possible; do not wipe forms without reason.
- Distinguish validation errors, permission errors, and system failures in tone and recovery.

## Accessibility

Accessibility is part of quality, not a late checklist.

- **Keyboard-first** — all primary workflows operable without a pointer.
- **Focus visibility** — never remove focus rings without an equal replacement.
- **Contrast** — text and interactive elements meet strong contrast expectations.
- **Screen readers** — meaningful names, roles, and status announcements for async work (processing, review outcomes).

Quiet Confidence includes inclusivity: software that only works for mouse users is unfinished.

## Design principles

Use this checklist before implementing any screen:

1. **Design for Quiet Confidence** — prefer calm clarity over spectacle.
2. **Enterprise first, AI second** — workflows may be intelligent; the chrome must stay professional.
3. **Brain is the workspace** — never orphan features from Brain context.
4. **Show the work, not the widgets** — prioritize status, content, and next action over chrome.
5. **Tables earn their place as the default** — choose another pattern only with a stronger reason.
6. **Answer “what next?” on every screen** — if users must hunt for the next step, the screen failed.
7. **Review over conversation** — knowledge changes through inspectable proposals, not chat theater.
8. **Motion must mean something** — confirm, communicate state, or guide; otherwise remove.
9. **Neutrals carry the UI** — brand accents identity; semantic color signals meaning.
10. **Consistency beats novelty** — reuse established patterns; invent only when the problem is new.
11. **Empty and error are designed states** — explain why, prescribe what next, avoid ornament.
12. **Accessible by default** — keyboard, focus, contrast, and semantics are product requirements.

## Non-goals

This ADR does **not**:

- Choose a frontend framework or styling approach
- Define color hex values, spacing scales, or design tokens
- Specify component inventories or library choices (beyond Lucide as the icon language)
- Design individual screens or marketing surfaces

Follow-up ADRs or design specs may define tokens and components; they must remain consistent with this record.

## Success criteria

The design system and UX principles are successful when:

1. A new screen can be reviewed against the design principles checklist without inventing a new visual language.
2. Users can identify their Organization → Brain → Feature context within seconds of landing.
3. The Brain home communicates attention, AI activity, recent work, and next actions without chart-first layout.
4. Knowledge review feels like a professional approval workflow (PR-like), not a chatbot session.
5. Tables support sorting, filtering, selection, and resilient empty/loading/error states as a norm, not an exception.
6. Motion, color, and icons are explainable in terms of meaning; decorative usage is rare and rejected in review.
7. Keyboard users can complete primary workflows; focus and contrast are visibly intentional.
8. External observers describe the product as serious, stable software — culminating in the reaction:

> This feels like software built by a company with 100+ engineers.
