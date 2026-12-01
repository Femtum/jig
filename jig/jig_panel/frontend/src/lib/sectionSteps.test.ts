import { describe, expect, it } from "vitest";

import type { TestRunI } from "@/jig_test_view/SuiteList";

import { encodeText } from "./dialogAnswer";
import { sectionSteps } from "./sectionSteps";

const run = {
  status: "run",
  modules: {
    "installation/test_reception": {
      name: "Reception",
      cases: {
        test_crates: { name: "1. Crates", status: "passed", msg: ["Done on 2026-12-01 by Sammy"] },
        test_parts: { name: "2. Parts", status: "run", msg: null },
        test_cables: { name: "3. Cables", status: "ready", msg: null },
      },
    },
  },
} as unknown as TestRunI;

describe("sectionSteps", () => {
  it("lists the cases of the section in order, with their state", () => {
    const section = sectionSteps(run, "installation/test_reception");

    expect(section?.name).toBe("Reception");
    expect(section?.steps.map((step) => step.status)).toEqual([
      "passed",
      "run",
      "ready",
    ]);
    expect(section?.done).toBe(1);
    expect(section?.steps[0].note).toBe("Done on 2026-12-01 by Sammy");
  });

  it("knows nothing of a module the run does not have", () => {
    expect(sectionSteps(run, "nowhere")).toBeNull();
  });
});

describe("encodeText", () => {
  it("survives the server's decoding, which unquotes twice", () => {
    const typed = "a b/c? 100% \"quoted\" é";

    expect(decodeURIComponent(decodeURIComponent(encodeText(typed)))).toBe(typed);
  });
});
