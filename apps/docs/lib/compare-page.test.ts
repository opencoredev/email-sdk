import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

import { comparePairs, getComparePair, getFallbackGaps } from "./compare";
import {
  buildCompareDescription,
  buildCompareFaq,
  buildComparePageTitle,
  renderCompareMarkdown,
} from "./compare-page";

const compareContentDir = join(import.meta.dirname, "../content/compare");

function extractFallbackSection(markdown: string): string {
  const match = /## Fallback compatibility\n\n([\s\S]*?)\n\n## Same code, either provider/.exec(
    markdown,
  );

  if (!match?.[1]) throw new Error("expected Fallback compatibility section");

  return match[1];
}

describe("comparison Markdown mirrors", () => {
  test("renders a valid pair as Markdown with a canonical link", () => {
    const pair = getComparePair("resend-vs-postmark");
    expect(pair).toBeDefined();
    const markdown = renderCompareMarkdown(pair!);

    expect(markdown.startsWith("# Resend vs Postmark")).toBe(true);
    expect(markdown).toContain("Canonical page: https://email-sdk.dev/compare/resend-vs-postmark");
    expect(markdown).toContain("| Message field | Resend | Postmark |");
    expect(markdown).toContain("## Frequently asked questions");
  });

  test("fallback FAQ names repeated headers and adapter limits, not only missing fields", () => {
    const sendgridMailgun = getComparePair("sendgrid-vs-mailgun");
    const postmarkSes = getComparePair("postmark-vs-ses");

    if (!sendgridMailgun || !postmarkSes) throw new Error("expected both pairs to exist");

    const repeatedHeaders = buildCompareFaq(sendgridMailgun).at(-1)?.answer;
    expect(repeatedHeaders).toStartWith("Partially.");
    expect(repeatedHeaders).toContain(
      "from Mailgun to SendGrid for messages using repeated header names",
    );

    const oneTag = buildCompareFaq(postmarkSes).at(-1)?.answer;
    expect(oneTag).toContain("from Postmark to AWS SES for messages using Metadata");
    expect(oneTag).toContain("Postmark: Accepts one tag");
  });

  test("does not render an unknown pair", () => {
    expect(getComparePair("unknown-vs-provider")).toBeUndefined();
  });

  test("uses a pair's search copy for title, description, first FAQ and Markdown verdict", () => {
    const pair = getComparePair("resend-vs-loops");

    if (!pair?.search) throw new Error("resend-vs-loops should have search copy");

    expect(buildComparePageTitle(pair)).toBe(pair.search.title);
    expect(buildCompareDescription(pair)).toBe(pair.search.description);
    expect(buildCompareFaq(pair)[0]).toEqual({
      question: "Should I use Resend or Loops?",
      answer: pair.search.verdict,
    });
    expect(renderCompareMarkdown(pair)).toContain(`**Short answer:** ${pair.search.verdict}`);
  });

  test("keeps the template copy for pairs without search copy", () => {
    const pair = getComparePair("resend-vs-mailersend");

    if (!pair) throw new Error("resend-vs-mailersend should exist");

    expect(pair.search).toBeUndefined();
    expect(buildComparePageTitle(pair)).toBe(
      "Resend vs MailerSend: transactional email API comparison",
    );
    expect(buildCompareFaq(pair)[0]?.question).toStartWith("Can I switch from Resend");
    expect(renderCompareMarkdown(pair)).not.toContain("Short answer");
  });

  test("search copy stays unique and within snippet lengths", () => {
    const withSearch = comparePairs.flatMap((pair) => (pair.search ? [pair.search] : []));

    expect(new Set(withSearch.map((copy) => copy.title)).size).toBe(withSearch.length);

    for (const copy of withSearch) {
      expect(copy.title.length).toBeLessThanOrEqual(65);
      expect(copy.description.length).toBeLessThanOrEqual(160);
    }
  });

  test("zero-gap pairs describe normalized field checks and limits instead of lossless failover", () => {
    const zeroGapPairs = comparePairs.filter(
      (pair) =>
        getFallbackGaps(pair.a, pair.b).length === 0 &&
        getFallbackGaps(pair.b, pair.a).length === 0,
    );

    expect(zeroGapPairs.map((pair) => pair.slug)).toEqual(
      expect.arrayContaining([
        "resend-vs-mailersend",
        "sendgrid-vs-mailgun",
        "sendgrid-vs-brevo",
      ]),
    );

    for (const pair of zeroGapPairs) {
      const markdownFallback = extractFallbackSection(renderCompareMarkdown(pair));

      const mdxFallback = extractFallbackSection(
        readFileSync(join(compareContentDir, `${pair.slug}.mdx`), "utf8"),
      );

      for (const fallback of [markdownFallback, mdxFallback]) {
        expect(fallback).not.toContain("without losing data");
        expect(fallback).toContain("normalized field checks pass in either direction");
        expect(fallback).toContain("Adapter limits");
        expect(fallback).toContain("provider API caps");
        expect(fallback).toContain("idempotency");
      }
    }
  });

  test("FAQ answers avoid lossless claims and note adapter limits, caps, and idempotency", () => {
    for (const pair of comparePairs) {
      const faq = buildCompareFaq(pair);

      for (const entry of faq) {
        expect(entry.answer).not.toContain("without losing data");
        expect(entry.answer).not.toContain("nothing is lost");
        expect(entry.answer).not.toContain("nothing is silently dropped");
      }

      const switchAnswer = faq.find((entry) => entry.question.startsWith("Can I switch from"))?.answer;
      expect(switchAnswer).toContain("normalized field");
      expect(switchAnswer).toContain("adapter limits");
      expect(switchAnswer).toContain("provider API caps");
      expect(switchAnswer).toContain("idempotency");

      if (getFallbackGaps(pair.a, pair.b).length === 0) {
        const fieldsAnswer = faq.find((entry) =>
          entry.question.startsWith("Which message fields does"),
        )?.answer;

        expect(fieldsAnswer).toContain("normalized field checks pass");
        expect(fieldsAnswer).toContain("Adapter limits");
        expect(fieldsAnswer).toContain("provider API caps");
        expect(fieldsAnswer).toContain("idempotency");
      }

      const fallbackAnswer = faq.find((entry) =>
        entry.question.startsWith("Can I use "),
      )?.answer;

      expect(fallbackAnswer).toContain("provider API caps");
      expect(fallbackAnswer).toContain("idempotency");
    }
  });
});
