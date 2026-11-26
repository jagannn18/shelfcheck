/// <reference types="next" />
/// <reference types="next/image-types/global" />

// Why this file exists when Next already generates next-env.d.ts:
//
// next-env.d.ts is written by `next dev` and `next build`, and is gitignored,
// so it is missing on a clean clone and in CI before the build step runs.
// Without it, `tsc --noEmit` fails on the side-effect CSS import in
// src/app/layout.tsx, because nothing declares the "*.css" module.
//
// Committing the generated file instead does not work either: Next adds a
// reference to ./.next/types/routes.d.ts, a build artifact, which would make
// typechecking depend on having already built.
//
// These two lines are the part of it that is stable and build-independent, so
// they live here and next-env.d.ts stays ignored.
