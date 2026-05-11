import { describe, expect, it } from "vitest";

import { parseSseEvents } from "../services/backendClient";

describe("parseSseEvents", () => {
  it("parses token events", () => {
    const events = parseSseEvents('data: {"type":"token","value":"Hello "}\n\n');

    expect(events).toEqual([{ type: "token", value: "Hello " }]);
  });
});
