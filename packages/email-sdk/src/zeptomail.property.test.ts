import { describe, expect, test } from "bun:test";
import fc from "fast-check";

import { context, messageWithoutProviderSpecificFields } from "../test-support/adapter-fixtures.js";
import { stubFetch } from "../test-support/fetch.js";
import { EmailValidationError } from "./errors.js";
import { zeptomail } from "./zeptomail.js";

const TOKEN_PREFIX = "Zoho-enczapikey ";

const nonStringTokens = fc.oneof(
  fc.integer(),
  fc.double(),
  fc.bigInt(),
  fc.boolean(),
  fc.constant(undefined),
  fc.constant(null),
  fc.constant(""),
  fc.array(fc.string(), { maxLength: 3 }),
  fc.dictionary(fc.string({ maxLength: 8 }), fc.string({ maxLength: 8 }), { maxKeys: 3 }),
  fc.string({ maxLength: 16 }).map((value) => Promise.resolve(value)),
);

const tokens = fc.stringMatching(/^[A-Za-z0-9+/=._-]{1,48}$/);

describe("fix 57d9da0 (#343): non-string ZeptoMail tokens are rejected with EmailValidationError", () => {
  test("any token that is not a non-empty string throws EmailValidationError at construction", () => {
    fc.assert(
      fc.property(nonStringTokens, (token) => {
        // SAFETY: deliberately wrong runtime type; this checks the runtime guard behind the string type.
        const build = () => zeptomail({ token: token as string });

        expect(build).toThrow(EmailValidationError);
      }),
      { numRuns: 200 },
    );
  });

  test("any non-empty string token sends one prefixed Authorization header", async () => {
    await fc.assert(
      fc.asyncProperty(tokens, fc.boolean(), async (token, prefixed) => {
        const authorizations: Array<string | null> = [];

        const fetch = stubFetch(async (_input, init) => {
          authorizations.push(new Headers(init?.headers).get("authorization"));

          return Response.json({ request_id: "zoho_1" });
        });

        await zeptomail({ token: prefixed ? `${TOKEN_PREFIX}${token}` : token, fetch }).send(
          messageWithoutProviderSpecificFields,
          context,
        );

        expect(authorizations).toEqual([`${TOKEN_PREFIX}${token}`]);
      }),
      { numRuns: 100 },
    );
  });
});
