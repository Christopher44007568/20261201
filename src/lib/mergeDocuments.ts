import {
  ENVIRONMENT_IDS,
  type ApiEndpoint,
  type ApiParameter,
  type EnvironmentId,
  type EnvironmentSnapshot,
  type MergeConflict,
  type MergeSummary,
  type MergedEndpoint,
  type MergedExample,
  type MergedParameter,
  type MergedWorkspace,
} from "../types";

type SnapshotMap = Partial<Record<EnvironmentId, EnvironmentSnapshot>>;

interface EndpointMatch {
  endpoint: ApiEndpoint;
  environment: EnvironmentId;
}

function normalizeEndpointPath(path: string): string {
  if (path === "/") return path;
  return path.replace(/\/+$/, "");
}

function endpointKey(endpoint: Pick<ApiEndpoint, "method" | "path">): string {
  return `${endpoint.method.toUpperCase()} ${normalizeEndpointPath(endpoint.path)}`;
}

function uniqueValues<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function presentValues<T>(
  values: Partial<Record<EnvironmentId, T>>,
): { environment: EnvironmentId; value: T }[] {
  return ENVIRONMENT_IDS.flatMap((environment) => {
    const value = values[environment];
    return value === undefined ? [] : [{ environment, value }];
  });
}

function buildConflict(
  endpoint: MergedEndpoint,
  parameterName: string,
  kind: MergeConflict["kind"],
  values: MergeConflict["values"],
): MergeConflict {
  const labels: Record<MergeConflict["kind"], string> = {
    "parameter-type": "参数类型冲突",
    "parameter-description": "参数说明冲突",
    "parameter-required": "必填规则冲突",
  };
  return {
    id: `${endpoint.id}::${parameterName}::${kind}`,
    kind,
    endpointId: endpoint.id,
    endpointLabel: `${endpoint.method} ${endpoint.path}`,
    parameterName,
    title: labels[kind],
    values,
  };
}

function mergeParameters(
  endpoint: MergedEndpoint,
  parametersByEnvironment: Partial<Record<EnvironmentId, ApiParameter[]>>,
): MergedParameter[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const environment of ENVIRONMENT_IDS) {
    for (const parameter of parametersByEnvironment[environment] ?? []) {
      if (!seen.has(parameter.name)) {
        seen.add(parameter.name);
        names.push(parameter.name);
      }
    }
  }

  return names.map((name) => {
    const values: MergedParameter["values"] = {};
    for (const environment of ENVIRONMENT_IDS) {
      const found = parametersByEnvironment[environment]?.find(
        (parameter) => parameter.name === name,
      );
      if (found) values[environment] = found;
    }

    const typeValues = presentValues(values).map(({ value }) => value.type);
    const descriptionValues = presentValues(values).map(
      ({ value }) => value.description,
    );
    const requiredValues = presentValues(values).map(
      ({ value }) => value.required,
    );
    const typeChanged = uniqueValues(typeValues).length > 1;
    const descriptionChanged = uniqueValues(descriptionValues).length > 1;
    const requiredChanged = uniqueValues(requiredValues).length > 1;
    const conflicts: MergeConflict[] = [];

    if (typeChanged) {
      conflicts.push(
        buildConflict(
          endpoint,
          name,
          "parameter-type",
          presentValues(values).map(({ environment, value }) => ({
            environment,
            value: value.type,
          })),
        ),
      );
    }
    if (descriptionChanged) {
      conflicts.push(
        buildConflict(
          endpoint,
          name,
          "parameter-description",
          presentValues(values).map(({ environment, value }) => ({
            environment,
            value: value.description,
          })),
        ),
      );
    }
    if (requiredChanged) {
      conflicts.push(
        buildConflict(
          endpoint,
          name,
          "parameter-required",
          presentValues(values).map(({ environment, value }) => ({
            environment,
            value: value.required,
          })),
        ),
      );
    }

    return {
      name,
      values,
      typeChanged,
      descriptionChanged,
      requiredChanged,
      conflicts,
    };
  });
}

function exampleKeyMap(endpoint: ApiEndpoint): Map<string, ApiEndpoint["examples"]> {
  const groups = new Map<string, ApiEndpoint["examples"]>();
  const occurrences = new Map<string, number>();
  for (const example of endpoint.examples) {
    const base = example.label.trim().toLowerCase() || "example";
    const occurrence = (occurrences.get(base) ?? 0) + 1;
    occurrences.set(base, occurrence);
    const key = `${base}::${occurrence}`;
    const group = groups.get(key) ?? [];
    group.push(example);
    groups.set(key, group);
  }
  return groups;
}

function mergeExamples(
  endpointsByEnvironment: Partial<Record<EnvironmentId, ApiEndpoint>>,
): MergedExample[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  const maps: Partial<
    Record<EnvironmentId, Map<string, ApiEndpoint["examples"]>>
  > = {};

  for (const environment of ENVIRONMENT_IDS) {
    const endpoint = endpointsByEnvironment[environment];
    if (!endpoint) continue;
    const map = exampleKeyMap(endpoint);
    maps[environment] = map;
    for (const key of map.keys()) {
      if (!seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }
  }

  return keys.map((key) => {
    const values: MergedExample["values"] = {};
    let label = "示例";
    for (const environment of ENVIRONMENT_IDS) {
      const example = maps[environment]?.get(key)?.[0];
      if (example) {
        values[environment] = example;
        label = example.label;
      }
    }
    const distinctCode = uniqueValues(
      presentValues(values).map(({ value }) => value.code),
    );
    return {
      key,
      label,
      values,
      changed: distinctCode.length > 1,
    };
  });
}

export function mergeDocuments(
  snapshots: SnapshotMap,
): MergedWorkspace {
  const endpointIndex = new Map<string, EndpointMatch[]>();
  const endpointOrder: string[] = [];

  for (const environment of ENVIRONMENT_IDS) {
    const document = snapshots[environment]?.document;
    if (!document) continue;
    for (const endpoint of document.endpoints) {
      const key = endpointKey(endpoint);
      if (!endpointIndex.has(key)) {
        endpointIndex.set(key, []);
        endpointOrder.push(key);
      }
      endpointIndex.get(key)!.push({ endpoint, environment });
    }
  }

  const endpoints: MergedEndpoint[] = endpointOrder.map((key) => {
    const matches = endpointIndex.get(key) ?? [];
    const first = matches[0].endpoint;
    const endpointsByEnvironment: Partial<
      Record<EnvironmentId, ApiEndpoint>
    > = {};
    const descriptions: MergedEndpoint["descriptions"] = {};
    const parametersByEnvironment: Partial<
      Record<EnvironmentId, ApiParameter[]>
    > = {};
    const availableIn: EnvironmentId[] = [];

    for (const { endpoint, environment } of matches) {
      endpointsByEnvironment[environment] = endpoint;
      descriptions[environment] = endpoint.description;
      parametersByEnvironment[environment] = endpoint.parameters;
      availableIn.push(environment);
    }

    const merged: MergedEndpoint = {
      id: key,
      method: first.method,
      path: first.path,
      title: first.title,
      descriptions,
      descriptionChanged:
        uniqueValues(
          presentValues(descriptions).map(({ value }) => value.trim()),
        ).length > 1,
      availableIn,
      parameters: [],
      examples: [],
      conflicts: [],
      exampleChanged: false,
    };

    merged.parameters = mergeParameters(merged, parametersByEnvironment);
    merged.examples = mergeExamples(endpointsByEnvironment);
    merged.conflicts = merged.parameters.flatMap(
      (parameter) => parameter.conflicts,
    );
    merged.exampleChanged = merged.examples.some(
      (example) => example.changed,
    );
    return merged;
  });

  const summary: MergeSummary = {
    totalConflicts: endpoints.reduce(
      (total, endpoint) => total + endpoint.conflicts.length,
      0,
    ),
    typeConflicts: endpoints.reduce(
      (total, endpoint) =>
        total +
        endpoint.conflicts.filter(
          (conflict) => conflict.kind === "parameter-type",
        ).length,
      0,
    ),
    descriptionConflicts: endpoints.reduce(
      (total, endpoint) =>
        total +
        endpoint.conflicts.filter(
          (conflict) => conflict.kind === "parameter-description",
        ).length,
      0,
    ),
    exampleChanges: endpoints.reduce(
      (total, endpoint) =>
        total + endpoint.examples.filter((example) => example.changed).length,
      0,
    ),
    textChanges:
      endpoints.filter((endpoint) => endpoint.descriptionChanged).length +
      endpoints.reduce(
        (total, endpoint) =>
          total +
          endpoint.parameters.filter(
            (parameter) => parameter.descriptionChanged,
          ).length,
        0,
      ),
  };

  return { endpoints, summary };
}

export function findEndpoint(
  workspace: MergedWorkspace,
  endpointId: string,
): MergedEndpoint | undefined {
  return workspace.endpoints.find((endpoint) => endpoint.id === endpointId);
}
