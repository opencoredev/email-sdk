---
"@opencoredev/email-sdk": patch
---

Inbound parsing and sends with attachments or metadata use much less CPU. Results, requests, and errors are unchanged.

Measured on a 4 vCPU Linux box against the previous build, on Node 22 and Bun 1.3. The sends use a stubbed provider response, so they show SDK time without the network:

- `parseMimeMessage` on a message with a 5 MB attachment: 608 ms to 22 ms on Node, 226 ms to 5.8 ms on Bun. The parser now reads the message as bytes instead of building one large string first.
- `parseMimeMessage` on a 22 KB newsletter: 1.12 ms to 0.17 ms on Node, 0.63 ms to 0.13 ms on Bun.
- A Postmark inbound webhook with a 5 MB attachment: 360 ms to 25 ms on Node, 99 ms to 12 ms on Bun.
- `send` with a 5 MB attachment through Resend: 204 ms to 47 ms on Node, 97 ms to 32 ms on Bun.
- `sendPersonalized` to 1,000 recipients through SendGrid: 227 ms to 54 ms on Node, 68 ms to 18 ms on Bun.
- `send` with four metadata keys through Postmark: 0.49 ms to 0.14 ms on Node, 0.14 ms to 0.06 ms on Bun.

A plain send without attachments or metadata costs the same as before.
