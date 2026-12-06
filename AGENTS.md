# Coding guide

Read `README.md` for setup and current capabilities.

## Code conventions

- Use Node 24, npm and the committed lockfile, React, and strict TypeScript.
- Put UI in `src/components/`, pure navigation logic in `src/engine/`, authored
  inputs in `src/data/`, and shared CSS in `src/styles/`. `App.tsx` composes the UI;
  `main.tsx` mounts it.
- Keep the engine independent of React, UI imports, and browser APIs. Its existing
  axial `q/r` coordinates are not displayed subsector column/row addresses.
- Use named exports and this component structure:

  ```text
  ComponentName/
    ComponentName.tsx
    ComponentName.test.tsx
    ComponentName.module.css
    index.ts
  ```

- Nest subcomponents inside their parent directory using the same structure.
  Use barrel exports; expose shared components through `src/components/index.ts`
  and keep internal subcomponents private.
- Use CSS Modules for component styles, `clsx` for conditional classes, and
  `motion/react` for animation. Preserve keyboard access and reduced-motion support.

## Testing and development

- Colocate tests with the code they exercise. Vitest runs engine tests in Node
  and UI tests in jsdom with React Testing Library. Import test APIs explicitly.
- Keep Playwright tests in `e2e/`; they build and test the production preview.
  Browser installation instructions are in the README.
- Prettier owns code formatting. ESLint uses the recommended JavaScript,
  TypeScript, React Hooks, and Fast Refresh rules; keep formatting rules in Prettier.
- Run checks relevant to the change: Prettier and ESLint on changed files,
  `npm run typecheck` for TypeScript changes, and affected tests via
  `npm test -- <test-file>` or `npm run test:e2e -- <spec-file>`.
  Build locally when changes affect bundling or production behavior.
- For documentation-only changes, check formatting and any changed local links.
  Rely on GitHub Actions for full formatting, lint, type, test, and build checks;
  do not routinely run the full suite locally. Report what was checked and any blockers.
- Keep changes focused. New dependencies or frameworks need a demonstrated need
  and should fit the existing architecture; avoid speculative infrastructure.
- Keep documentation factual and concise. Update the relevant existing document
  when behavior or decisions change; avoid duplication and speculative guidance.
- Do not publish, change repository visibility, or deploy without an explicit request.

## Code review rules

These rules apply only when acting as a code reviewer.
They do not restrict implementation or remediation tasks.

### General review policy

Perform an independent, adversarial engineering review. Assess whether the implementation is correct, complete, robust, maintainable, and consistent with its intended requirements.

- Verify the implementation against the stated requirements, acceptance criteria, and established contracts. Missing required behavior is an actionable defect even when the submitted code is internally correct.
- Examine relevant callers, consumers, and execution paths beyond the changed lines. Consider downstream consequences of changes to shared interfaces and foundational models.
- Verify that domain models and interfaces can represent all required valid states and reject invalid states.
- Actively attempt to disprove correctness through concrete counterexamples, invalid inputs, boundary conditions, and unexpected operation sequences.
- Examine applicable data integrity, security, concurrency, failure recovery, compatibility, performance, and accessibility requirements.
- Identify unnecessary complexity, duplicated responsibilities, conflicting sources of truth, and consequential architectural problems.
- Evaluate test adequacy independently of CI results. Identify concrete defects that could exist while all submitted tests still pass.
- Challenge tautological assertions, identical-input comparisons, and tests that fail to exercise the behavior they claim to verify.
- Verify consequential intermediate state transitions, not merely final results.
- Require meaningful regression coverage for behavioral changes and bug fixes.
- Respect the scope of the change. Do not require unrelated functionality or defer requirements that explicitly belong to the current change.
- Follow applicable repository security requirements.

Prioritize actionable correctness, requirements completeness, security, data integrity, accessibility, and behavioral regressions over subjective preferences.

### Jumpwake-specific review rules

Apply these invariants where relevant to the change.

- Objective world facts remain stable during ordinary player interaction. Acquiring knowledge, recording reports, and declaring locations must not implicitly create or modify objective facts.
- Objective identities and player-known identities are distinct. Provisional subjects must be representable without objective counterparts. Matching names must not silently establish identity.
- Knowledge changes must validate identifiers, references, and structural invariants while preserving prior evidence.
- Contradictory reports, corrections, uncertainty, and provenance must remain representable without silently converting claims into objective truth.
- Player-facing surfaces consume player-safe projections. Hidden facts must not influence visible content, layout, geometry, counts, camera bounds, selection targets, search results, or accessibility output.
- Equivalent acquired knowledge and eligible local disclosures must produce equivalent player-facing views despite differences in hidden objective state.
- Declared location, inspected entity, and camera state are independent. Browsing and camera interaction must not implicitly acquire knowledge.
- Unknown positions must not produce invented spatial precision. The index and inspector must remain usable without graphics.
- Generation must be deterministic for equivalent seeds and generator versions. Established materialized facts must not be regenerated during browsing or restoration.
- Persistence must preserve coherent revisions and protect valid data against interrupted writes, concurrent changes, and invalid imports.
- Preserve the defined product scope, required legal notices, and separation between private research and tracked files.

### Review reporting

Provide a substantive assessment even when no actionable findings are identified.

Where supported by the review interface, include:

- Reviewed commit SHA.
- Implementation summary and scope assessment.
- Acceptance criteria assessed as met, unmet, or unverified.
- Consequential architectural decisions and correctness invariants examined.
- Counterexamples and edge cases considered.
- Test adequacy and verification evidence.
- Actionable findings with severity, affected code, impact, and recommended correction.
- Residual risks and limitations.
- Verdict: ready to merge, changes required, or unable to verify.

Distinguish verified behavior from assumptions. Explicitly identify unavailable requirements or evidence.

Do not manufacture findings or inflate their severity. A clean review is acceptable, but passing CI and the absence of findings do not independently establish implementation completeness.

Do not claim to have executed tests that were not executed.

When acting as a code reviewer, do not modify the
implementation, approve or merge the pull request,
or change issue status.
