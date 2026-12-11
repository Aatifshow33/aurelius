import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { requireSession } from "../server/session.ts";
import { isPublicAddress } from "../server/public-page.ts";
import { processLeadData } from "../server/ai.ts";

const realFetch = globalThis.fetch;
const originalKey = process.env.GEMINI_API_KEY;
afterEach(() => {
  globalThis.fetch = realFetch;
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
});

async function checkSession(header) {
  let result;
  const res = { status(code) { result = code; return this; }, json() {} };
  await requireSession({ get: () => header }, res, () => { result = 200; });
  return result;
}

test("missing credentials are rejected before network access", async () => {
  globalThis.fetch = () => { throw new Error("unexpected network call"); };
  assert.equal(await checkSession(), 401);
});

test("only the project lookup can approve the session", async () => {
  for (const [body, status, expected] of [
    [{}, 400, 401], [{}, 503, 503], [{ users: [] }, 200, 401],
    [{ users: [{ localId: "unit", disabled: true }] }, 200, 401],
    [{ users: [{ localId: "unit" }] }, 200, 200],
  ]) {
    globalThis.fetch = async (url, options) => {
      assert.equal(new URL(url).hostname, "identitytoolkit.googleapis.com");
      assert.deepEqual(JSON.parse(options.body), { idToken: "test-token" });
      return Response.json(body, { status });
    };
    assert.equal(await checkSession("Bearer test-token"), expected);
  }
});

test("the page reader accepts only publicly routable transport addresses", () => {
  for (const address of ["127.0.0.1", "10.0.0.1", "169.254.1.2", "198.18.0.42", "::1", "::ffff:127.0.0.1", "2001:db8::1", "fd00::1"]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
});

test("the installed model SDK processes a mocked response server-side", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  let count = 0;
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    assert.equal(new URL(req.url).hostname, "generativelanguage.googleapis.com");
    const body = await req.json();
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    count++;
    const record = { company_name: "Example", trigger_event_summary: "Sample", lead_score: 1, linkedin_url: "https://example.test/link", custom_outreach_draft: "Draft" };
    return Response.json({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(record) }] }, finishReason: "STOP" }] });
  };
  const lead = await processLeadData("A sample press release", "https://example.test/");
  assert.equal(count, 1);
  assert.equal(lead?.status, "pending");
  assert.equal(lead.company_name, "Example");
});
