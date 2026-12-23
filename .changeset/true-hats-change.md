---
"@opencoredev/email-sdk": patch
---

Clients and adapters loaded with a mix of `import` and `require` now share SDK error classes. A definite rejection such as HTTP 401 can trigger configured fallback, while ambiguous delivery still stops fallback by default.

Personalized sends through SendGrid avoid copying attachment bytes for each recipient during validation. HTTP adapters discard non-JSON error pages while preserving structured provider diagnostics.
