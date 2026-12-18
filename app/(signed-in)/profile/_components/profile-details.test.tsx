import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
// The picture actions talk to the database and Neon; they have their own tests.
vi.mock("@/app/(signed-in)/profile/actions", () => ({
  uploadProfilePictureAction: vi.fn(),
  removeProfilePictureAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { ProfileDetails } = await import("@/app/(signed-in)/profile/_components/profile-details");

const abebe = {
  id: "user-me",
  name: "Abebe Bikila",
  email: "abebe@example.com",
  image: null,
  createdAt: "2026-11-02T10:00:00.000Z",
};

describe("ProfileDetails", () => {
  it("shows the name, email, when they joined and initials without a picture", async () => {
    signedInUser.mockResolvedValue(abebe);
    render(await ProfileDetails());

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Abebe Bikila");
    expect(screen.getByText("abebe@example.com")).toBeInTheDocument();
    expect(screen.getByText("November 2026")).toBeInTheDocument();
    expect(screen.getByText("AB")).toBeInTheDocument();
    expect(screen.getByLabelText("Choose a picture")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Settings/ })).toHaveAttribute("href", "/settings");
  });

  it("shows the uploaded picture and offers to remove it", async () => {
    signedInUser.mockResolvedValue({ ...abebe, image: "/api/profile-pictures/user-me?v=1" });
    const { container } = render(await ProfileDetails());

    expect(container.querySelector("img")).toHaveAttribute("src", "/api/profile-pictures/user-me?v=1");
    expect(screen.getByRole("button", { name: "Remove picture" })).toBeInTheDocument();
  });

  it("sends someone whose session expired to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(ProfileDetails()).rejects.toThrow("redirect:/auth/sign-in");
  });
});
