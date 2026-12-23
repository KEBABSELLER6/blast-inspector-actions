import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { sanitizePlan } from "../../src/terraform-plan/sanitize-plan.ts";

import planWithSecrets from "./fixtures/plan-with-secrets.json" with { type: "json" };

const masked = "(sensitive)";

function planWithChange(change: object) {
  return {
    format_version: "1.2",
    terraform_version: "1.13.12",
    errored: false,
    planned_values: { root_module: {} },
    resource_changes: [
      {
        address: "example.main",
        type: "example",
        change: {
          actions: ["create"],
          before: null,
          after: null,
          before_sensitive: false,
          after_sensitive: false,
          ...change,
        },
      },
    ],
  };
}

function sanitizedAfter(after: object, after_sensitive: unknown) {
  const { resource_changes } = sanitizePlan(planWithChange({ after, after_sensitive }));
  return resource_changes[0]!.change.after;
}

describe("a real OpenTofu plan", () => {
  it("contains none of the planted secrets afterwards", () => {
    assert.doesNotMatch(JSON.stringify(sanitizePlan(planWithSecrets)), /planted/);
  });

  it("keeps only what the risk engine reads", () => {
    const plan = sanitizePlan(planWithSecrets);

    assert.deepEqual(Object.keys(plan).toSorted(), [
      "errored",
      "format_version",
      "planned_values",
      "resource_changes",
      "terraform_version",
    ]);
    for (const resourceChange of plan.resource_changes) {
      assert.deepEqual(Object.keys(resourceChange).toSorted(), ["address", "change", "type"]);
      assert.deepEqual(Object.keys(resourceChange.change).toSorted(), [
        "actions",
        "after",
        "after_unknown",
        "before",
      ]);
    }
  });

  it("keeps the values that are not secret", () => {
    const { address, change } = sanitizePlan(planWithSecrets).resource_changes[0]!;

    assert.equal(address, "terraform_data.nested");
    assert.deepEqual(change.actions, ["update"]);
    assert.deepEqual(change.after?.["input"], {
      addresses: ["10.0.0.1", masked],
      cidr: "0.0.0.0/0",
      password: masked,
      servers: [{ name: "web", token: masked }],
    });
  });
});

describe("planned values", () => {
  it("sends them empty, because they repeat every value unmasked", () => {
    assert.deepEqual(sanitizePlan(planWithSecrets).planned_values, {});
  });

  it("refuses a file without them", () => {
    const { planned_values, ...withoutPlannedValues } = planWithChange({});

    assert.throws(() => sanitizePlan(withoutPlannedValues), /not a plan/i);
  });
});

describe("values only known when the plan is applied", () => {
  it("keeps which ones they are", () => {
    const after_unknown = { id: true, ingress: [{ cidr_blocks: true }] };
    const { resource_changes } = sanitizePlan(planWithChange({ after: {}, after_unknown }));

    assert.deepEqual(resource_changes[0]!.change.after_unknown, after_unknown);
  });
});

describe("marked values", () => {
  it("masks a whole block that is marked", () => {
    assert.deepEqual(sanitizedAfter({ login: { user: "admin", port: 5432 } }, { login: true }), {
      login: masked,
    });
  });

  it("keeps nothing of a resource that is marked as a whole", () => {
    assert.deepEqual(sanitizedAfter({ password: "planted" }, true), {});
  });

  it("keeps the missing side of a created or deleted resource", () => {
    const { resource_changes } = sanitizePlan(planWithChange({ after: { name: "web" } }));

    assert.equal(resource_changes[0]!.change.before, null);
  });
});

describe("copies of a marked value", () => {
  it("masks an unmarked copy", () => {
    assert.deepEqual(sanitizedAfter({ password: "planted", copy: "planted" }, { password: true }), {
      password: masked,
      copy: masked,
    });
  });

  it("masks a copy inside a longer text", () => {
    const after = {
      password: "planted",
      url: "postgres://admin:planted@db:5432",
    };

    assert.deepEqual(sanitizedAfter(after, { password: true }), {
      password: masked,
      url: `postgres://admin:${masked}@db:5432`,
    });
  });

  it("masks a copy in another resource", () => {
    const marked = planWithChange({
      after: { password: "planted" },
      after_sensitive: { password: true },
    });
    const copy = planWithChange({ after: { output: "planted" } });
    const plan = {
      ...marked,
      resource_changes: [...copy.resource_changes, ...marked.resource_changes],
    };

    assert.doesNotMatch(JSON.stringify(sanitizePlan(plan)), /planted/);
  });

  it("ignores an empty marked value", () => {
    assert.deepEqual(sanitizedAfter({ password: "", name: "web" }, { password: true }), {
      password: masked,
      name: "web",
    });
  });
});

describe("invalid plans", () => {
  for (const plan of [null, "plan", {}, { format_version: "1.2", resource_changes: "none" }]) {
    it(`refuses ${JSON.stringify(plan)}`, () => {
      assert.throws(() => sanitizePlan(plan), /not a plan/i);
    });
  }
});
