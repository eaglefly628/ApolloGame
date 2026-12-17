# Physics / life gameplay source handoff

Portable source subset for the historical Game628/Wutong prototype, prepared for a Draft PR against codex/mainbranch.

## Another machine

After checking out this review branch, run from the repository root:

    npm ci --ignore-scripts --no-audit --no-fund
    npx tsc --noEmit -p handoffs/game628-fishing-20261126/tsconfig.json
    npx vitest run --config handoffs/game628-fishing-20261126/logic/vitest.config.mjs
    npx vitest run --config handoffs/game628-fishing-20261126/integration-data/vitest.config.mjs
    npx vitest run --config handoffs/game628-fishing-20261126/verification/vitest.config.mjs
    npx vitest run --config handoffs/game628-fishing-20261126/ui/vitest.config.mjs
    npx vite build --config handoffs/game628-fishing-20261126/session.vite.config.mjs
    npx vite --config handoffs/game628-fishing-20261126/integration.vite.config.mjs

The independent adapter serves at http://127.0.0.1:18992/. Without a verified public/prototype.json it deliberately reports missing scene configuration; it is not a playable pond. Native Electron packaging is outside this handoff, so install above skips native scripts. No raw art is needed for rule/API tests.

session.ts and INTEGRATION.md define same-page enter/action/exit, exactly-once exit receipts, ledger/checkpoint resume and cancellation without fabricated catches or escapes. The caller must remove/suspend its own street keyboard listener and restore stall pose/camera/focus. There is no payment, economy, extra solver, cross-origin or new-tab flow.

## Included source and outstanding inputs

SOURCE-MANIFEST.json records the explicit allowlist, original/exported hashes and portability transformations. MISSING-INPUTS.json gives publisher-facing relative paths, purposes, bytes, SHA256, owners and distribution limits. Specified pond/shore/float/return sources remain unknown; no alternate water is represented as the requested pond. No raw models, textures, node_modules, screenshots, build output, historical playthrough or private paths are uploaded.

Only this seat's new cloth lateral tuning/replay and attachment request are added. Older tracked cloth files from PR #8 are unchanged. Data-only cloth tests run; full replay needs cross-seat frozen runtime/models and locked Jolt 1.1.1. The cross-seat fishing motion draft and renderer plugin are excluded.

## Optional checks

    npx vitest run --config handoffs/game628-fishing-20261126/verification/session-independent-review-20261128/extra-fixed.vitest.config.mjs
    npx playwright install chromium
    python3 handoffs/game628-fishing-20261126/ui/run-audits.py

For a system browser set UI_AUDIT_CHROMIUM to its executable. The negative-control config is opt-in and must exit 1 with the mutation anchor hit exactly once:

    npx vitest run --config handoffs/game628-fishing-20261126/verification/session-independent-review-20261128/negative.vitest.config.mjs

Negative and dependency-incomplete fixtures are named .replay.ts to avoid standard positive-test collection. The historical independent report under verification/ does not certify current exported hashes, actual pond/street route, browser visuals or device performance. Current validation is recorded in REVIEW-20261129.md. Shared focus-visible limitations remain open; no full accessibility acceptance is claimed.
