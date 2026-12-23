import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, siteHeaders } from "@/lib/security-headers";

describe("contentSecurityPolicy", () => {
  it("lets no other site frame Meda, and runs scripts only from Meda", () => {
    const policy = contentSecurityPolicy({ isDevServer: false });
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("script-src 'self' 'unsafe-inline';");
    expect(policy).toContain("object-src 'none'");
  });

  it("allows eval only on the development server", () => {
    expect(contentSecurityPolicy({ isDevServer: false })).not.toContain("unsafe-eval");
    expect(contentSecurityPolicy({ isDevServer: true })).toContain("'unsafe-eval'");
  });
});

describe("siteHeaders", () => {
  it("names each header once", () => {
    const keys = siteHeaders({ isDevServer: false }).map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keeps the camera and location for Meda and turns the microphone off", () => {
    const value = siteHeaders({ isDevServer: false }).find(({ key }) => key === "Permissions-Policy")?.value;
    expect(value).toContain("camera=(self)");
    expect(value).toContain("geolocation=(self)");
    expect(value).toContain("microphone=()");
  });
});
