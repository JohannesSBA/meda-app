import { describe, expect, it } from "vitest";
import { readAppEnv } from "@/lib/app-env";

describe("readAppEnv", () => {
  it("is local unless set", () => {
    expect(readAppEnv({})).toBe("local");
    expect(readAppEnv({ APP_ENV: "" })).toBe("local");
  });

  it("reads each environment", () => {
    for (const name of ["local", "test", "production"]) expect(readAppEnv({ APP_ENV: ` ${name} ` })).toBe(name);
  });

  it("refuses a value it doesn't know", () => {
    expect(() => readAppEnv({ APP_ENV: "prod" })).toThrow('APP_ENV must be local, test, production; got "prod"');
    expect(() => readAppEnv({ APP_ENV: "Production" })).toThrow(/APP_ENV/);
  });
});
