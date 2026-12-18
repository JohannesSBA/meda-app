// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { deleteAuthUser, readNeonAdminConfig } from "@/lib/auth/neon-admin";

const config = { apiUrl: "https://neon.example/api/v2", apiKey: "key", projectId: "proj-1", branchId: "br-1" };

function respond(status: number, body = "") {
  return vi.fn(async () => new Response(body || null, { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("readNeonAdminConfig", () => {
  it("reads the key, project and branch, defaulting to Neon's API", () => {
    expect(readNeonAdminConfig({ NEON_API_KEY: " key ", NEON_PROJECT_ID: "proj-1", NEON_BRANCH_ID: "br-1" })).toEqual({
      apiUrl: "https://console.neon.tech/api/v2",
      apiKey: "key",
      projectId: "proj-1",
      branchId: "br-1",
    });
  });

  it("names every missing setting", () => {
    expect(() => readNeonAdminConfig({ NEON_PROJECT_ID: "proj-1" })).toThrow(
      "Deleting accounts needs NEON_API_KEY, NEON_BRANCH_ID in the environment",
    );
  });
});

describe("deleteAuthUser", () => {
  it("deletes the user on the configured branch with the API key", async () => {
    const fetchImpl = respond(200, "{}");
    await deleteAuthUser(config, "user/1", fetchImpl);

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://neon.example/api/v2/projects/proj-1/branches/br-1/auth/users/user%2F1");
    expect(init.method).toBe("DELETE");
    expect(init.headers).toMatchObject({ Authorization: "Bearer key" });
  });

  it("treats a user who is already gone as deleted once the branch is confirmed", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("not found", { status: 404 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    await expect(deleteAuthUser(config, "user-1", fetchImpl)).resolves.toBeUndefined();
    expect(fetchImpl.mock.calls[1][0]).toBe("https://neon.example/api/v2/projects/proj-1/branches/br-1");
  });

  it("throws on a 404 when the project or branch is wrong, so no data is wiped", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("not found", { status: 404 }))
      .mockResolvedValueOnce(new Response("not found", { status: 404 }));
    await expect(deleteAuthUser(config, "user-1", fetchImpl)).rejects.toThrow(/NEON_PROJECT_ID and NEON_BRANCH_ID/);
  });

  it("throws on any other failure, with Neon's answer", async () => {
    await expect(deleteAuthUser(config, "user-1", respond(403, "forbidden"))).rejects.toThrow(/HTTP 403 forbidden/);
  });

  it("refuses an empty id", async () => {
    await expect(deleteAuthUser(config, "", respond(200))).rejects.toThrow(/needs the person's id/);
  });
});
