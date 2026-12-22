---
"@opencoredev/email-sdk": patch
---

HTTP adapters and authenticated inbound requests no longer follow redirects, which could pass credentials and message content to another host or report an unsent email as sent. A redirected send now fails with `delivery: "unknown"`. If your `baseUrl` relies on a redirect, point it at the final URL.

Mailchimp Transactional only falls back to another adapter when it reports a rejection for every recipient, so a partial response no longer emails the other recipients twice.
