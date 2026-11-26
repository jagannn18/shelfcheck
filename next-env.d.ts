/// <reference types="next" />
/// <reference types="next/image-types/global" />

// NOTE: This file should not be edited
// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.

// Committed deliberately, unlike the create-next-app default. It is what pulls
// in Next's ambient declaration for side-effect CSS imports, so without it
// `npm run typecheck` fails on a clean clone until a build has been run once.
// Next regenerates this file on dev and build; the contents should not drift.
