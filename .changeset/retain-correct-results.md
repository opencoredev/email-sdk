---
"@opencoredev/email-sdk": patch
"@opencoredev/convex-email": patch
---

Respect cancellation during retries and fallback, report rejected recipients accurately, and preserve display names and empty inbound headers. Workflow retries now respect their due time. Convex can link an early bounce on redelivery and finish cleaning up long event histories.
