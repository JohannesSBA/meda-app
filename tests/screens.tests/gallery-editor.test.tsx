import { screen, waitFor } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { GalleryFormState } from "@/app/(app)/_actions/pictures";
import { GalleryEditor } from "@/app/(app)/_components/gallery-editor";
import { GALLERY_MAX } from "@/lib/pictures/rules";

type Action = (previous: GalleryFormState, formData: FormData) => Promise<GalleryFormState>;

const photo = new File(["big photo"], "run.jpg", { type: "image/jpeg" });
const small = new Blob(["small"], { type: "image/webp" });
const pictures = [
  { id: "p1", url: "https://pictures.example/1.webp", isCover: true },
  { id: "p2", url: "https://pictures.example/2.webp", isCover: false },
];

function renderEditor(overrides: Partial<Parameters<typeof GalleryEditor>[0]> = {}) {
  const actions = { uploadAction: vi.fn<Action>(), removeAction: vi.fn<Action>(), coverAction: vi.fn<Action>() };
  renderWithToaster(<GalleryEditor pictures={pictures} enabled hint="Up to 6 pictures." resize={async () => small} {...actions} {...overrides} />);
  return actions;
}

describe("GalleryEditor", () => {
  it("resizes the chosen picture and uploads the small copy", async () => {
    const uploadAction = vi.fn<Action>(async () => ({ notice: "Picture added." }));
    const resize = vi.fn(async () => small);
    renderEditor({ uploadAction, resize });

    await userEvent.upload(screen.getByLabelText("Add a picture"), photo);

    await waitFor(() => expect(uploadAction).toHaveBeenCalledOnce());
    expect(resize).toHaveBeenCalledWith(photo);
    expect(await (uploadAction.mock.calls[0][1].get("picture") as Blob).text()).toBe("small");
    expect(await findToast("Picture added.")).toBeInTheDocument();
  });

  it("marks the cover and offers to make any other picture the cover", async () => {
    const coverAction = vi.fn<Action>(async () => ({ notice: "Cover changed." }));
    renderEditor({ coverAction });

    expect(screen.getByText("Cover")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Make picture 1 the cover" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Make picture 2 the cover" }));

    expect(coverAction.mock.calls[0][1].get("pictureId")).toBe("p2");
    expect(await findToast("Cover changed.")).toBeInTheDocument();
  });

  it("removes the picture asked for and shows the server's refusal", async () => {
    const removeAction = vi.fn<Action>(async () => ({ error: "That picture is already gone. Reload the page." }));
    renderEditor({ removeAction });

    await userEvent.click(screen.getByRole("button", { name: "Remove picture 1" }));

    expect(removeAction.mock.calls[0][1].get("pictureId")).toBe("p1");
    expect(await findToast("already gone")).toBeInTheDocument();
  });

  it("explains a file the browser can't read, without uploading", async () => {
    const uploadAction = vi.fn<Action>();
    renderEditor({
      uploadAction,
      resize: async () => {
        throw new Error("decode failed");
      },
    });

    await userEvent.upload(screen.getByLabelText("Add a picture"), photo);

    expect(await findToast("We couldn't read that picture")).toBeInTheDocument();
    expect(uploadAction).not.toHaveBeenCalled();
  });

  it(`stops offering uploads at ${GALLERY_MAX} pictures, and says when uploads are off`, () => {
    const full = Array.from({ length: GALLERY_MAX }, (_, index) => ({ id: `p${index}`, url: `https://pictures.example/${index}.webp`, isCover: index === 0 }));
    const { unmount } = renderWithToaster(
      <GalleryEditor pictures={full} enabled hint="" uploadAction={vi.fn<Action>()} removeAction={vi.fn<Action>()} coverAction={vi.fn<Action>()} />,
    );
    expect(screen.queryByLabelText("Add a picture")).not.toBeInTheDocument();
    expect(screen.getByText(/gallery is full/)).toBeInTheDocument();
    unmount();

    renderWithToaster(<GalleryEditor pictures={[]} enabled={false} hint="" uploadAction={vi.fn<Action>()} removeAction={vi.fn<Action>()} coverAction={vi.fn<Action>()} />);
    expect(screen.queryByLabelText("Add a picture")).not.toBeInTheDocument();
    expect(screen.getByText(/aren't set up/)).toBeInTheDocument();
  });
});
