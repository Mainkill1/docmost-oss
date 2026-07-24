# AGPL-3.0 Redistribution Compliance Report

Fork: internal-wiki (Docmost 0.95.0 clean-room, de-EE'd OSS fork)
Branch: `cleanroom/ee-reimpl`
Date: 2026-07-24

This report records the AGPL-3.0 redistribution-readiness checks run before
re-uploading the fork. Commands are reproducible from the repo root.

---

## 1. License

- `LICENSE` is the **GNU Affero General Public License v3, 19 November 2007**.
- Canonical and **unaltered**: 661 lines, includes the AGPL-specific
  §13 "Remote Network Interaction" (line 540) and the full `TERMS AND
  CONDITIONS` … `END OF TERMS AND CONDITIONS` body plus the standard
  "How to Apply" appendix.

```
$ head -1 LICENSE                # GNU AFFERO GENERAL PUBLIC LICENSE
$ grep -n "Remote Network Interaction" LICENSE   # 540: 13. Remote Network Interaction...
$ wc -l LICENSE                  # 661
```

Status: **PASS** — license present and intact.

---

## 2. No proprietary Enterprise (EE) code in the tracked tree

Docmost's `apps/*/src/ee/**` is verbatim upstream Enterprise code under the
proprietary Docmost Enterprise License (redistribution forbidden). It is kept
on disk for local dev but must never be tracked/published. Verified:

**a. No `@/ee/` imports in tracked files outside `ee/`:**
```
$ git grep -nE "from ['\"]@/ee/|from ['\"]@ee/|require\(['\"]@/ee/" -- ':!apps/*/src/ee/*'
(no output — exit 1)
```

**b. No tracked files under `src/ee/` or `packages/ee`:**
```
$ git ls-files | grep -E 'src/ee/|packages/ee'
(no output — exit 1)
```

**c. No proprietary EE file headers ("forbidden to copy") in tracked tree:**
```
$ git grep -niE "forbidden to copy" -- ':!LICENSE'
(no output — exit 1)
```

**d. `ee/` is gitignored and present only as untracked on-disk code:**
```
$ grep -nE "ee/" .gitignore
50:/apps/client/src/ee/
51:/apps/server/src/ee/
$ git status --short apps/client/src/ee apps/server/src/ee
(no output — untracked & ignored, absent on clean checkout)
```

**Note on residual "enterprise license" string matches.** A broader grep for
`Enterprise License` / `Docmost Enterprise` matches only *benign, non-code*
occurrences — none are proprietary EE source:
- `.gitignore` / `.dockerignore` comments documenting the EE exclusion.
- i18n UI strings in `apps/client/public/locales/*/translation.json`
  (e.g. "Available with an enterprise license") — upstream base UI text.
- One server error message in
  `apps/server/src/integrations/import/services/import.service.ts`
  ("This feature requires a valid enterprise license.") — upstream AGPL core
  feature gate, not EE code.
- Our own process docs under `docs/reimpl/`.
- `README.md` (see action item R2 — a stale upstream reference).

Status: **PASS** — no proprietary EE code, imports, or file headers are
tracked. The on-disk `ee/` tree is correctly gitignored and absent from a
clean checkout.

---

## 3. Upstream attribution

- `README.md` currently attributes upstream Docmost (project title, website
  and docs links, and "Docmost core is licensed under the open-source AGPL 3.0
  license").
- **No standalone `NOTICE` / `AUTHORS` / `COPYRIGHT` file exists.** Attribution
  therefore lives only in the README, which is being rewritten separately.

Status: **NEEDS ACTION** — see R1. AGPL requires preserving upstream copyright
notices; attribution must survive the README rewrite (preferably via a
dedicated `NOTICE` file so it does not depend on README prose).

---

## 4. Corresponding-Source offer (AGPL §5(d) / §13)

- No "Get source" / source-code link is presented in the running program's UI.
```
$ git grep -niE "get source|corresponding source|view source" -- 'apps/client/src/**' ':!apps/*/src/ee/*'
(no UI match — only AGPL code comments in features/base)
```

Because this is a network-served application, AGPL §13 makes offering the
Corresponding Source to remote users a substantive obligation, and §5(d) asks
interactive UIs to display Appropriate Legal Notices.

Status: **NEEDS ACTION** — see R3. Recommend adding a prominent, always-visible
source link (repository URL) — e.g. in the settings/About footer, the login
page footer, or an "About" entry — so remote users can reach the Corresponding
Source.

---

## 5. Residual action items

| ID | Severity | Item |
|----|----------|------|
| R1 | Required | Preserve upstream Docmost copyright/attribution across the README rewrite; recommend adding a dedicated `NOTICE` file. *(Owner: README author.)* |
| R2 | Cleanup  | `README.md` line ~54 references `packages/ee/License`, which does not exist in this fork (stale upstream text). Remove/replace during the rewrite. *(Owner: README author.)* |
| R3 | Should   | Add a Corresponding-Source link in the running UI (AGPL §5(d)/§13). Suggested location: settings/About footer or login-page footer. |
| R4 | Minor    | Package metadata: `apps/server/package.json` has empty `"license"`/`"author"`; root `package.json` has no `"license"` field. Set `"license": "AGPL-3.0-only"` for clarity. |

Items R1/R2 are for the README author (attribution + stale EE reference).
R3/R4 are optional polish; neither blocks the core "no proprietary code in the
tree" redistribution gate, which passes.

---

## Summary

| Check | Result |
|-------|--------|
| LICENSE is AGPL-3.0, unaltered | PASS |
| No EE imports / files / headers tracked | PASS |
| `ee/` gitignored & untracked | PASS |
| Upstream attribution present | Partial (README only; see R1) |
| Source-offer notice in UI | Missing (see R3) |

The tracked tree is clean of proprietary Enterprise code and safe to
redistribute under AGPL-3.0. Remaining items are attribution durability (R1),
a stale README reference (R2), and the in-app source offer (R3).
