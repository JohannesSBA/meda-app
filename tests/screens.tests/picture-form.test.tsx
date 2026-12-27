import { screen, waitFor } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { PictureFormState } from "@/app/(app)/profile/actions";
import { PictureForm } from "@/app/(app)/profile/_components/picture-form";

type Upload = (previous: PictureFormState, formData: FormData) => Promise<PictureFormState>;
type Remove = (previous: PictureFormState) => Promise<PictureFormState>;

const photo = new File(["big photo"], "me.jpg", { type: "image/jpeg" });
const small = new Blob(["small"], { type: "image/webp" });

describe("PictureForm", () => {
  it("resizes the chosen picture, uploads the small copy and shows the result", async () => {
    const resize = vi.fn(async () => small);
    const upload = vi.fn<Upload>(async () => ({ notice: "Picture saved." }));
    renderWithToaster(<PictureForm hasPicture={false} uploadAction={upload} removeAction={vi.fn<Remove>()} resize={resize} />);

    await userEvent.upload(screen.getByLabelText("Choose a picture"), photo);

    await waitFor(() => expect(upload).toHaveBeenCalledOnce());
    expect(resize).toHaveBeenCalledWith(photo);
    const sent = upload.mock.calls[0][1].get("picture");
    expect(sent).toBeInstanceOf(Blob);
    expect(await (sent as Blob).text()).toBe("small");
    expect(await findToast("Picture saved.")).toBeInTheDocument();
  });

  it("explains a file the browser can't read, without uploading", async () => {
    const upload = vi.fn<Upload>();
    renderWithToaster(
      <PictureForm
        hasPicture={false}
        uploadAction={upload}
        removeAction={vi.fn<Remove>()}
        resize={async () => {
          throw new Error("decode failed");
        }}
      />,
    );

    await userEvent.upload(screen.getByLabelText("Choose a picture"), photo);

    expect(await findToast("We couldn't read that picture")).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
  });

  it("offers to change or remove a picture the person already has", async () => {
    const remove = vi.fn<Remove>(async () => ({ notice: "Picture removed." }));
    renderWithToaster(<PictureForm hasPicture uploadAction={vi.fn<Upload>()} removeAction={remove} />);

    expect(screen.getByLabelText("Change picture")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove picture" }));

    expect(remove).toHaveBeenCalledOnce();
    expect(await findToast("Picture removed.")).toBeInTheDocument();
  });

  it("shows the server's error", async () => {
    const upload = vi.fn<Upload>(async () => ({ error: "That picture is too big. Try a smaller one." }));
    renderWithToaster(<PictureForm hasPicture={false} uploadAction={upload} removeAction={vi.fn<Remove>()} resize={async () => small} />);

    await userEvent.upload(screen.getByLabelText("Choose a picture"), photo);

    expect(await findToast("That picture is too big")).toBeInTheDocument();
  });
});
