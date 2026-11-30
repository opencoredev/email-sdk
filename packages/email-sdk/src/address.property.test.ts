import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { emailAddressOf } from "./utils.js";

const alphanumeric = "abcdefghijklmnopqrstuvwxyz0123456789".split("");

const word = fc
  .array(fc.constantFrom(...alphanumeric), { minLength: 1, maxLength: 8 })
  .map((characters) => characters.join(""));

const localPart = fc
  .array(fc.oneof(word, fc.constantFrom(".", "+", "-", "_")), { minLength: 1, maxLength: 4 })
  .map((parts) => `x${parts.join("")}`);

const domain = fc
  .array(word, { minLength: 1, maxLength: 3 })
  .map((labels) => `${labels.join(".")}.test`);

const address = fc.tuple(localPart, domain).map(([local, host]) => `${local}@${host}`);

// Display-name text that looks like an angle-addr, a list, or a comment when read naively.
const decoyText = fc
  .array(
    fc.oneof(
      word,
      fc.constantFrom(" ", "<", ">", ",", ";", ":", "@", "[", "]"),
      fc.tuple(word, domain).map(([local, host]) => `<${local}@${host}>`),
    ),
    { minLength: 1, maxLength: 6 },
  )
  .map((parts) => parts.join(""));

// RFC 5322 quoted string: any text, with \ and " escaped.
const quotedName = fc
  .array(fc.oneof(decoyText, fc.constantFrom('"', "\\", "(", ")")), { minLength: 1, maxLength: 4 })
  .map((parts) => `"${parts.join("").replaceAll(/["\\]/g, (character) => `\\${character}`)}"`);

// RFC 5322 comment without nesting or backslashes, which Nodemailer would read differently.
const comment = decoyText.map((text) => `(${text})`);

const plainName = fc.array(word, { minLength: 1, maxLength: 3 }).map((words) => words.join(" "));

const displayName = fc.oneof(
  quotedName,
  comment,
  fc.tuple(plainName, comment).map(([name, note]) => `${name} ${note}`),
  fc.tuple(quotedName, comment).map(([name, note]) => `${name}${note}`),
);

const trailingComment = fc.option(
  comment.map((note) => ` ${note}`),
  { nil: "" },
);

describe("fix ceceea2 (#285): the mailbox resolves past quoted names and comments", () => {
  test("a name-addr resolves to its angle-addr whatever the name and comments hold", () => {
    fc.assert(
      fc.property(displayName, address, trailingComment, (name, mailbox, trailing) => {
        expect(emailAddressOf(`${name} <${mailbox}>${trailing}`)).toBe(mailbox);
      }),
      { numRuns: 500 },
    );
  });

  test("a bare address followed by a comment resolves to the address", () => {
    fc.assert(
      fc.property(address, comment, (mailbox, note) => {
        expect(emailAddressOf(`${mailbox} ${note}`)).toBe(mailbox);
      }),
      { numRuns: 300 },
    );
  });
});
