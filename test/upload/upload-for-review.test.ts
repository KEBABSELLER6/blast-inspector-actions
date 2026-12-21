import assert from "node:assert/strict";
import { beforeEach, describe, it, mock } from "node:test";

import { uploadForReview } from "../../src/upload/upload-for-review.ts";

const tokenUrl = "https://runner.example/token?api-version=2";

let requests: Request[];

function respondWith(token: Response, upload: Response) {
  mock.method(globalThis, "fetch", (input: string | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push(request);
    return Promise.resolve(request.url.startsWith("https://runner.example/") ? token : upload);
  });
}

beforeEach(() => {
  requests = [];
  process.env["ACTIONS_ID_TOKEN_REQUEST_URL"] = tokenUrl;
  process.env["ACTIONS_ID_TOKEN_REQUEST_TOKEN"] = "runner-token";
  mock.method(console, "log", () => {});
  respondWith(Response.json({ value: "signed-token" }), new Response(null, { status: 202 }));
});

describe("uploadForReview", () => {
  it("asks GitHub for a token made for our API", async () => {
    await uploadForReview("terraform-plan", {});

    const url = new URL(requests[0]!.url);
    assert.equal(url.searchParams.get("audience"), "https://api.blast-inspector.dev");
    assert.equal(url.searchParams.get("api-version"), "2");
    assert.equal(requests[0]!.headers.get("Authorization"), "Bearer runner-token");
  });

  it("uploads the kind and content with that token", async () => {
    await uploadForReview("terraform-plan", { format_version: "1.2" });

    const upload = requests[1]!;
    assert.equal(upload.url, "https://api.blast-inspector.dev/v1/upload");
    assert.equal(upload.headers.get("Authorization"), "Bearer signed-token");
    assert.deepEqual(await upload.json(), {
      kind: "terraform-plan",
      content: { format_version: "1.2" },
    });
  });

  it("explains which permission is missing when the job gets no token", async () => {
    delete process.env["ACTIONS_ID_TOKEN_REQUEST_URL"];

    await assert.rejects(uploadForReview("terraform-plan", {}), /id-token: write/);
    assert.equal(requests.length, 0);
  });

  it("uploads nothing when GitHub refuses the token", async () => {
    respondWith(new Response(null, { status: 403 }), new Response(null, { status: 202 }));

    await assert.rejects(uploadForReview("terraform-plan", {}), /refused to give this job a token/);
    assert.equal(requests.length, 1);
  });

  it("passes on why the API refused the upload", async () => {
    respondWith(
      Response.json({ value: "signed-token" }),
      Response.json({ error: "the GitHub App is not installed" }, { status: 403 }),
    );

    await assert.rejects(uploadForReview("terraform-plan", {}), /403.*not installed/);
  });
});
