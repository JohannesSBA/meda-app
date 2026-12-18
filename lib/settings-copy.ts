/** Words on the settings page, in one place so they can be translated later. */
export const SETTINGS_COPY = {
  metaTitle: "Settings · Meda",
  title: "Settings",
  loading: "Loading your settings",
  name: {
    title: "Name",
    label: "Your name",
    hint: "Shown to organizers and on your profile.",
    submit: "Save name",
    pending: "Saving…",
    saved: "Name saved.",
  },
  email: {
    title: "Email",
    body: "You sign in with this address. Changing it isn't available yet.",
  },
  password: {
    title: "Password",
    current: "Current password",
    next: "New password",
    hint: "At least 8 characters. Changing it signs you out on your other devices.",
    submit: "Change password",
    pending: "Changing…",
    saved: "Password changed. Your other devices are signed out.",
  },
  notifications: {
    title: "Notifications",
    body: "Choices about which notifications you get will appear here once notifications arrive.",
  },
  delete: {
    title: "Delete your account",
    body: "This removes your account and signs you out everywhere. It can't be undone.",
    password: "Your password",
    confirm: "I understand my account will be deleted for good",
    submit: "Delete my account",
    pending: "Deleting…",
    failed: "We couldn't delete your account, so nothing was removed. We've been told about it. Try again later.",
  },
  error: {
    title: "Your settings didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;
