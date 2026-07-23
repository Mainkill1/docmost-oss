# Clean-room reimplementation — process & provenance

This repo's enterprise-tier features were previously carried as **verbatim upstream
Docmost Enterprise Edition code** (Docmost Enterprise License — redistribution
forbidden). That code has been removed from version control and is being replaced
with independent, clean-room implementations so the repository can be published.

## Method (Chinese wall + multi-system synthesis)

1. **Behavior reference (Docmost).** A "spec" author reads the upstream feature and
   writes a *behavior-only* specification: purpose, user-facing behavior, UI/UX flow,
   the HTTP API it consumes, data shapes, DB schema/migrations, permission rules,
   config/env, and integration points in **our** codebase.
   **Explicitly excluded:** source code, pseudo-code that mirrors upstream structure,
   comments, and upstream identifier/file-layout choices. Only non-protectable facts
   and interfaces are recorded. Docmost is treated as **one reference among several.**
2. **Competitive synthesis.** We survey the leading wiki/documentation systems and
   merge feature ideas, so each feature is designed as *our own* synthesis — not a
   reproduction of Docmost's specific approach. The design doc records which ideas
   came from where and how our version deliberately differs from Docmost.
3. **Isolated implementation.** A *different* author writes fresh code from the
   design/spec **only**, never reading the upstream source (or the on-disk `ee/`
   copy). Our own structure, naming, data model, and UX.
4. **Similarity audit.** After implementation, the new files are diffed against
   upstream to confirm low textual similarity and catch accidental convergence.
   Results recorded below.

## Provenance ledger

| Feature | Spec | Implemented | Similarity audit | Notes |
|---|---|---|---|---|
| personal-space | done | done | clean · 35% substantive overlap, 0 copied blocks, 0 shared comments/names | small; differentiation: dedicated "Yours" account-menu zone + reusable private-by-default badge |
| api-key | done | done | clean (idiom) · 51% raw / ≤~40% subst; longest copied run 4–12 boilerplate lines, no copied logic | client CRUD + existing server API |
| pdf-export | done | done | clean (idiom) · 32%; only 1 file in 25–40 band, framework idioms | small |
| resolve-comment | done | done | clean · 21%; <25% everywhere | small |
| template | done | done | clean (idiom) · 35% substantive; convergent skeletons, no copied logic | medium |
| audit | done | done | clean (remediated) · 60 labels + UI copy re-authored (130→71 shared = event keys + domain nouns only); residual = wire-contract fields | medium; cross-cutting |
| page-verification | done | done | clean (remediated) · strings reworded, types regrouped; residual 51% on types.ts = contract field names only | builds on page-permission |
| page-permission | done | done | clean (remediated) · strings reworded, types regrouped; residual = endpoint-path contract + generic CSS (4 lines, 0 shared selectors) | authz-wide |
| base + base-formula | — | — | — | XL; database/grid/kanban + formula engine (separate sub-project) |

**Process lesson:** behavior specs must NOT transcribe user-facing strings/labels (creative
expression) — only event keys, endpoint paths, and field names (contract). The audit/page-*
specs leaked UI copy, which the walled-off implementers faithfully reproduced. Remediation
re-authors all user-facing text independently; contract keys/paths/fields are kept.

Stripped (not reimplemented): mfa, scim, security (SSO/SAML/LDAP), ai/ai-chat,
billing, cloud, entitlement, licence.
