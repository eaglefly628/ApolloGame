# Lateral-motion cloth source subset

This is the physics/life seat's tuning and replay handoff, not a complete runtime or visual acceptance. Earlier cloth files from merged PR #8 are unchanged.

Candidate bendCompliance is 0.028; normal/low tiers use 8 iterations. Body fit data still describes the old cape and is not automatically valid for a small life-game attachment. Unchanged solver/body values are distinguished from normalized canonicalContract.path metadata by original/exported hashes in the fishing SOURCE-MANIFEST.json.

Portable data checks (repository root):

    npx vitest run handoffs/game628-cape-runtime-cloth-20261120/lateral-motion-20261122/profiles-portable.test.ts

Full replay is explicitly opt-in:

    LATERAL_PROFILE=candidate-profile.json npx vitest run --config handoffs/game628-cape-runtime-cloth-20261120/lateral-motion-20261122/vitest.config.mjs

It requires the owning seats' frozen fit-preview runtime import closure, avatar fixtures and a properly locked jolt-physics@1.1.1 dependency. These inputs are absent from the verified remote base. See the fishing MISSING-INPUTS.json for paths, purposes, sizes, SHA256 and provenance limits. Do not replace the frozen runtime with a different implementation and label it the same experiment. Replay evidence directories are created when run and excluded from Git. .replay.ts avoids accidental standard-test discovery until dependencies are supplied. Historical geometric/self-contact limits and browser/device performance are not accepted by the portable data tests.
