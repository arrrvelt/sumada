/**
 * Expo's ambient types — the declarations that let TypeScript understand
 * non-code imports such as `global.css` and `*.module.css`.
 *
 * The dev server writes the same reference into a root `expo-env.d.ts`, but that
 * file is generated and git-ignored, so it does not exist in a fresh clone. CI
 * checks out the repository and runs `npm run typecheck` without ever starting
 * the dev server, so without this tracked copy the CSS imports in
 * `src/constants/theme.ts` and `src/components/animated-icon.web.tsx` fail to
 * resolve. Keeping our own file leaves the generated one alone; TypeScript
 * resolves the duplicate reference to the same declarations.
 *
 * Named `expo-ambient` rather than `expo-env` because `.gitignore` ignores the
 * latter name at any depth.
 */

/// <reference types="expo/types" />
