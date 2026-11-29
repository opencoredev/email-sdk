---
"@opencoredev/email-sdk": patch
---

The published package is about 41% smaller unpacked (4.3 MB to 2.6 MB). Each CommonJS entry point used to bundle its own copy of the shared code it reached (core, the adapter helpers and, for `/smtp`, Nodemailer). CommonJS now ships one module per source file that an export reaches, in the same layout as the ESM build, and requires Nodemailer from the installed dependency as the ESM build already did. The emitted JavaScript also drops source comments, which cuts the files loaded by `import { createEmailClient } from "@opencoredev/email-sdk"` from 53.6 KB to 39.6 KB gzipped. Type declarations and every export are unchanged.

CommonJS now matches the ESM build in three places. One telemetry state serves every entry point, so `disableTelemetry()` from the root also covers clients created from `/compat`. Error telemetry names the module a frame came from (for example `attempts`) instead of the entry bundle. And `/react` components use `react/jsx-runtime` instead of `react/jsx-dev-runtime`, whose production build has no callable `jsxDEV`.
