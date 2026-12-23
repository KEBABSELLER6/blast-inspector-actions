type SanitizedChange = {
  address: string;
  type: string;
  change: {
    actions: string[];
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    after_unknown?: unknown;
  };
};

export type SanitizedPlan = {
  format_version: string;
  terraform_version: string;
  errored?: boolean;
  planned_values: Record<string, never>;
  resource_changes: SanitizedChange[];
};

const masked = "(sensitive)";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function maskMarked(value: unknown, marker: unknown): unknown {
  if (typeof marker === "boolean") {
    return marker ? masked : value;
  }

  if (isRecord(value) && isRecord(marker)) {
    const masked: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      masked[key] = maskMarked(item, marker[key]);
    }
    return masked;
  }

  if (!marker) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item, i) => maskMarked(item, Array.isArray(marker) ? marker[i] : undefined));
  }

  return value;
}

function allStrings(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(allStrings);
  }
  if (isRecord(value)) {
    return Object.values(value).flatMap(allStrings);
  }
  return [];
}

function collectSecrets(value: unknown, marker: unknown): string[] {
  if (marker === true) {
    return allStrings(value);
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, i) =>
      collectSecrets(item, Array.isArray(marker) ? marker[i] : undefined),
    );
  }
  if (isRecord(value) && isRecord(marker)) {
    return Object.entries(value).flatMap(([key, item]) => collectSecrets(item, marker[key]));
  }
  return [];
}

function collectPlanSecrets(resourceChanges: unknown[]): string[] {
  const secrets = resourceChanges.flatMap((resourceChange) => {
    if (!isRecord(resourceChange) || !isRecord(resourceChange.change)) {
      return [];
    }
    const { before, before_sensitive, after, after_sensitive } = resourceChange.change;
    return [...collectSecrets(before, before_sensitive), ...collectSecrets(after, after_sensitive)];
  });

  return [...new Set(secrets)]
    .filter((secret) => secret !== "")
    .toSorted((a, b) => b.length - a.length);
}

function replaceSecrets(value: unknown, secrets: string[]): unknown {
  if (typeof value === "string") {
    return secrets.reduce((text, secret) => text.replaceAll(secret, masked), value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => replaceSecrets(item, secrets));
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, replaceSecrets(item, secrets)]),
    );
  }
  return value;
}

function sanitizeChanges(
  change: unknown,
  marker: unknown,
  secrets: string[],
): Record<string, unknown> | null {
  if (change === null) {
    return null;
  }

  if (typeof marker === "boolean" && marker) {
    return {};
  }

  const sanitized = replaceSecrets(maskMarked(change, marker), secrets);

  if (isRecord(sanitized)) {
    return sanitized;
  }
  throw new Error("not a plan");
}

function sanitizeChange(_change: unknown, secrets: string[]): SanitizedChange {
  if (
    !_change ||
    typeof _change !== "object" ||
    !("address" in _change) ||
    typeof _change.address !== "string" ||
    !("type" in _change) ||
    typeof _change.type !== "string" ||
    !("change" in _change) ||
    typeof _change.change !== "object" ||
    !_change.change ||
    !("actions" in _change.change) ||
    !Array.isArray(_change.change.actions) ||
    !("before" in _change.change) ||
    !("after" in _change.change) ||
    !("before_sensitive" in _change.change) ||
    !("after_sensitive" in _change.change)
  ) {
    throw new Error("not a plan");
  }

  const before = sanitizeChanges(_change.change.before, _change.change.before_sensitive, secrets);
  const after = sanitizeChanges(_change.change.after, _change.change.after_sensitive, secrets);

  return {
    address: _change.address,
    type: _change.type,
    change: {
      actions: _change.change.actions.map(String),
      before: before,
      after: after,
      ...("after_unknown" in _change.change && {
        after_unknown: replaceSecrets(_change.change.after_unknown, secrets),
      }),
    },
  };
}

export function sanitizePlan(_plan: unknown): SanitizedPlan {
  if (
    !_plan ||
    typeof _plan !== "object" ||
    !("format_version" in _plan) ||
    typeof _plan.format_version !== "string" ||
    !("terraform_version" in _plan) ||
    typeof _plan.terraform_version !== "string" ||
    !("errored" in _plan) ||
    typeof _plan.errored !== "boolean" ||
    !("planned_values" in _plan) ||
    !isRecord(_plan.planned_values) ||
    !("resource_changes" in _plan) ||
    !Array.isArray(_plan.resource_changes)
  ) {
    throw new Error("not a plan");
  }

  const secrets = collectPlanSecrets(_plan.resource_changes);

  return {
    format_version: _plan.format_version,
    terraform_version: _plan.terraform_version,
    errored: _plan.errored,
    planned_values: {},
    resource_changes: _plan.resource_changes.map((c) => sanitizeChange(c, secrets)),
  };
}
