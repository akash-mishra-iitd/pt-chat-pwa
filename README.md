# Project Tracker Chat & Jarvis PWA

Standalone installable mobile & desktop Progressive Web App (PWA) for Project Tracker Chat and `@jarvis` AI task review workflows.

- **Configured Web App URL:** `https://script.google.com/a/antifilms.in/macros/s/AKfycbwELebMO2yFGLUhW61I1LkcuvWBO6OLNczn0YWn3uvTyTblOxHtkzkcRrnB1gGzm5mw/exec`
- **Deep-link to CV-4:** Append `?chat=CV-4` to your GitHub Pages URL (also available as a home-screen app shortcut).

## Allow Origin in Project Tracker

In your Project Tracker Google Sheet **Config** tab (or Settings view), add your GitHub Pages origin (without trailing slash or repo path) to `CHAT_PWA_ORIGINS`:

```text
https://akash-mishra-iitd.github.io
```

## Features

- **Project Conversations:** Scoped by project, synced with Project Tracker Chat and Gmail email threads.
- **@jarvis Assistant (Text + 1-Tap Voice Mic):** Mention `@jarvis` or tap **Ask Jarvis** to ask project questions or propose task/bug edits.
- **Review & Confirmation Workflow:** Edits are routed to the Reporter or Project Creator (with Lead/Admin backup) via inline Review Cards or the **Reviews** tab.

## Install on Mobile

- **Android (Chrome / Edge):** Open your GitHub Pages URL, tap **Connect Google Session** if prompted to sign in with `@antifilms.in`, then tap **Install App** (or **⋮ → Install app / Add to Home screen**).
- **iPhone / iPad (Safari):** Open your GitHub Pages URL in Safari, tap **Share** (`□↑`), and choose **Add to Home Screen**.
