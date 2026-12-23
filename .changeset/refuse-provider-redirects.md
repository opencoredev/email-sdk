---
"@opencoredev/email-sdk": patch
---

HTTP adapters and authenticated inbound requests no longer follow redirects, which could pass credentials and message content to another host or report an unsent email as sent. A redirected send now fails with `delivery: "unknown"`. If your `baseUrl` relies on a redirect, point it at the final URL.

Mailchimp Transactional checks rejections against the addresses actually submitted, including replacements in `native.mailchimp.body.message`. By default, a complete refusal allows fallback to the original recipients. An incomplete rejection report stops fallback.

Mailtrap inbound message requests report a redirect immediately without waiting for its response body.
