import assert from "node:assert/strict";
import { once } from "node:events";
import { after, test } from "node:test";

process.env.PORT = "0";
const { server } = await import("./server.mjs");
if (!server.listening) await once(server, "listening");
const url = `http://127.0.0.1:${server.address().port}/api/triage`;
after(() => new Promise((resolve, reject) => {
  server.close((error) => error ? reject(error) : resolve());
}));

async function triage(body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Connection: "close" },
    body,
  });
  return { status: response.status, body: await response.json() };
}

test("valid model output returns a topic and draft", async () => {
  const response = await triage(JSON.stringify({ text: "Когда будет доставка?" }));
  assert.deepEqual(response, {
    status: 200,
    body: {
      status: "ready",
      topic: "delivery",
      draft: "Спасибо за обращение. Уточним детали заявки.",
    },
  });
});

test("invalid input returns HTTP 400", async () => {
  for (const body of ["", "{", "null", "{}", '{"text":42}', '{"text":"  "}']) {
    assert.deepEqual(await triage(body), {
      status: 400,
      body: { status: "invalid_input" },
    }, body);
  }
});

for (const marker of ["[timeout]", "[error]", "[bad-json]", "[bad-topic]", "[empty-draft]"]) {
  test(`model failure ${marker} returns manual review`, async () => {
    const started = performance.now();
    assert.deepEqual(await triage(JSON.stringify({ text: marker })), {
      status: 200,
      body: { status: "manual_review", topic: null, draft: null },
    });
    if (marker === "[timeout]") {
      assert.ok(performance.now() - started < 1_000, "API returned before the mock's 1200 ms delay");
    }
  });
}
