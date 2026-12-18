import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { PictureFormState } from "@/app/(signed-in)/profile/actions";
import { PictureForm } from "@/app/(signed-in)/profile/_components/picture-form";

type Upload = (previous: PictureFormState, formData: FormData) => Promise<PictureFormState>;
type Remove = (previous: PictureFormState) => Promise<PictureFormState>;

const photo = new File(["big photo"], "me.jpg", { type: "image/jpeg" });
const small = new Blob(["small"], { type: "image/webp" });

describe("PictureForm", () => {
  it("resizes the chosen picture, uploads the small copy and shows the result", async () => {
    const resize = vi.fn(async () => small);
    const upload = vi.fn<Upload>(async () => ({ notice: "Picture saved." }));
    render(<PictureForm hasPicture={false} uploadAction={upload} removeAction={vi.fn<Remove>()} resize={resize} />);

    await userEvent.upload(screen.getByLabelText("Choose a picture"), photo);

    await waitFor(() => expect(upload).toHaveBeenCalledOnce());
    expect(resize).toHaveBeenCalledWith(photo);
    const sent = upload.mock.calls[0][1].get("picture");
    expect(sent).toBeInstanceOf(Blob);
    expect(await (sent as Blob).text()).toBe("small");
    expect(await screen.findByText("Picture saved.")).toBeInTheDocument();
  });

  it("explains a file the browser can't read, without uploading", async () => {
    const upload = vi.fn<Upload>();
    render(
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

    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't read that picture");
    expect(upload).not.toHaveBeenCalled();
  });

  it("offers to change or remove a picture the person already has", async () => {
    const remove = vi.fn<Remove>(async () => ({ notice: "Picture removed." }));
    render(<PictureForm hasPicture uploadAction={vi.fn<Upload>()} removeAction={remove} />);

    expect(screen.getByLabelText("Change picture")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove picture" }));

    expect(remove).toHaveBeenCalledOnce();
    expect(await screen.findByText("Picture removed.")).toBeInTheDocument();
  });

  it("shows the server's error", async () => {
    const upload = vi.fn<Upload>(async () => ({ error: "That picture is too big. Try a smaller one." }));
    render(<PictureForm hasPicture={false} uploadAction={upload} removeAction={vi.fn<Remove>()} resize={async () => small} />);

    await userEvent.upload(screen.getByLabelText("Choose a picture"), photo);

    expect(await screen.findByRole("alert")).toHaveTextContent("That picture is too big");
  });
});
