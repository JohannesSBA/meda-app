/** Words on the profile page, in one place so they can be translated later. */
export const PROFILE_COPY = {
  metaTitle: "Your profile · Meda",
  title: "Your profile",
  loading: "Loading your profile",
  email: "Email",
  joined: "Joined",
  editDetails: "Change your name or password in Settings",
  picture: {
    title: "Profile picture",
    hint: "Shown next to your name. We crop it to a square and make it small, so any photo works.",
    choose: "Choose a picture",
    change: "Change picture",
    remove: "Remove picture",
    uploading: "Uploading…",
    removing: "Removing…",
    saved: "Picture saved.",
    removed: "Picture removed.",
    errors: {
      missing: "Choose a picture first.",
      "too-large": "That picture is too big. Try a smaller one.",
      "not-an-image": "That file isn't a JPEG, PNG or WebP picture.",
      unreadable: "We couldn't read that picture. Try another one.",
      failed: "We couldn't save your picture. Try again in a moment.",
    },
  },
  error: {
    title: "Your profile didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;
