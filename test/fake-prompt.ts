#!/usr/bin/env bun

export {};

const marker = process.env.KEY_KONG_FAKE_MARKER;
if (marker) await Bun.write(marker, "launched");

const request = JSON.parse(await Bun.stdin.text());
const secret = process.env.KEY_KONG_FAKE_SECRET ?? "highly-secret";
const projectedDeliveryKeys: Record<string, string[]> = {
  append: ["path", "operation", "template"],
  insert_line: ["path", "operation", "line", "template"],
  set_env: ["path", "operation", "key", "field"],
};
if (
  request.deliveries.some(
    (delivery: Record<string, unknown>) => {
      const allowed = typeof delivery.operation === "string"
        ? projectedDeliveryKeys[delivery.operation] ?? []
        : [];
      return Object.keys(delivery).some((key) => !allowed.includes(key)) ||
        !("path" in delivery) ||
        !("operation" in delivery);
    },
  )
) {
  process.exit(9);
}
const expectedFields = [
  {
    id: "environment",
    label: "Environment",
    type: "text",
  },
  {
    id: "region",
    label: "Region",
    type: "select",
    options: [{ label: "Oregon", value: "us-west-2" }],
  },
  {
    id: "features",
    label: "Features",
    type: "multi_select",
    options: [
      { label: "Audit", value: "audit" },
      { label: "Alerts", value: "alerts" },
    ],
  },
];

const deliveryFields = [
  ...expectedFields,
  { id: "api_token", label: "API token", type: "secret" },
];
if (
  !(
    (request.title === "Deploy" &&
      JSON.stringify(request.fields) === JSON.stringify(expectedFields)) ||
    (request.title === "Deploy secret" &&
      JSON.stringify(request.fields) === JSON.stringify(deliveryFields))
  )
) {
  process.exit(9);
}

switch (process.env.KEY_KONG_FAKE_MODE) {
  case "block":
  case "resist_termination": {
    if (process.env.KEY_KONG_FAKE_MODE === "resist_termination") {
      process.on("SIGTERM", () => {});
    }
    // Record readiness only after installing the requested signal behavior.
    const pidMarker = process.env.KEY_KONG_FAKE_PID_MARKER;
    if (pidMarker) await Bun.write(pidMarker, String(process.pid));
    // Bun exits on an unsettled top-level await without a live handle.
    setInterval(() => {}, 60_000);
    break;
  }
  case "late":
    await Bun.sleep(500);
    // falls through
  case "cancel":
    console.log('{"status":"cancelled"}');
    break;
  case "cancel_nonzero":
    console.log('{"status":"cancelled"}');
    process.exit(9);
  case "malformed":
    console.log("raw-native-secret");
    break;
  case "extra":
    console.log('{"status":"cancelled"}\nraw-native-secret');
    break;
  case "eof":
    break;
  case "nonzero":
    console.error("raw-native-secret");
    process.exit(9);
  case "crash":
    process.kill(process.pid, "SIGKILL");
    break;
  case "large":
    console.log(
      JSON.stringify({
        status: "submitted",
        values: {
          environment: "x".repeat(1024 * 1024),
          region: "us-west-2",
          features: ["audit", "alerts"],
        },
      }),
    );
    break;
  case "empty_selection":
    console.log(
      JSON.stringify({
        status: "submitted",
        values: {
          environment: "prod",
          region: "us-west-2",
          features: [],
        },
      }),
    );
    break;
  case "empty":
    console.log(
      JSON.stringify({
        status: "submitted",
        values: {
          environment: "",
          region: "us-west-2",
          features: ["audit"],
          ...(request.title === "Deploy secret" ? { api_token: "" } : {}),
        },
      }),
    );
    break;
  case "replace_last": {
    const target = request.deliveries.at(-1).path;
    await Bun.file(target).delete();
    await Bun.write(target, "");
    console.log(
      JSON.stringify({
        status: "submitted",
        values: {
          environment: "prod",
          region: "us-west-2",
          features: ["alerts", "audit"],
          api_token: "highly-secret",
        },
      }),
    );
    break;
  }
  default:
    console.log(
      JSON.stringify({
        status: "submitted",
        values: {
          environment: "prod",
          region: "us-west-2",
          features: ["alerts", "audit"],
          ...(request.title === "Deploy secret"
            ? { api_token: secret }
            : {}),
        },
      }),
    );
}
