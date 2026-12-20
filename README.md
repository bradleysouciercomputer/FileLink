# FileLink

FileLink is a simple file-hosting site built with React, Vite, M3E (Material 3 Expressive) Web Components, and Supabase.

## Features

- Email/password accounts, confirmation emails, and password reset.
- Required public profiles with a profile photo, display name, bio, and unique username. Usernames are permanent once selected.
- Public profile pages linked from comment authors.
- Upload any file type. The initial Storage bucket limit is 50 MiB per file.
- A private dashboard containing only the signed-in user's uploads.
- A unique link for every file. Anyone with that link can open or download the file without an account.
- No public file directory. A small Edge Function resolves one file from its random share UUID.
- Comments are accessed through a separate Edge Function; emails are not displayed in public comment threads.
- Delete files you own.
- Public comment threads with nested replies on each file page. Anyone with the link can read comments; signed-in users with completed profiles can post and reply, and comment authors or file owners can delete comments. Deleting a parent comment also removes its replies. Comment authors and file uploaders show their profile photo, display name, and username.
- The interface uses M3E Web Components through the official `@m3e/react` bindings, with M3E's default theme and component styling.
- GitHub Pages deployment through GitHub Actions.

## Supabase configuration

The app is connected to project xaidimyskusysefkljvx. The project URL and publishable browser key are in src/supabase.js. Supabase publishable keys are designed for use in public browser applications. Never put a Supabase secret or service-role key in frontend code.

The database and Storage setup is in `supabase/migrations/`, including `20261219200000_filelink_setup.sql` and `20261220130300_profiles.sql`. The public metadata endpoint is in `supabase/functions/get-public-file/index.ts`.

The SQL creates:
- public.files, with row-level security that restricts listing, insertion, and deletion to the owner.
- A public-download Storage bucket named files. Uploads, owner object listing, and deletes are restricted to the authenticated owner's UUID folder.
- No anonymous SELECT privilege on public.files.
- `public.profiles` exposes only profile fields and lets users create or update their own profile. A database trigger and column privileges prevent username changes.
- The public `avatars` Storage bucket only accepts small image files, and authenticated users can upload or delete objects only in their own UUID folder.

The public metadata Edge Function uses Supabase's built-in SUPABASE_SECRET_KEYS environment variable, with a legacy service-role fallback. It returns a single record for a supplied share UUID; it does not expose a public listing endpoint.

## Required Supabase Auth URL settings

In Supabase Dashboard, open Authentication → URL Configuration and set:

- Site URL: https://bradleysouciercomputer.github.io/FileLink/
- Additional Redirect URLs: https://bradleysouciercomputer.github.io/FileLink/**

The app sends confirmation and password-reset redirects to the repository root. Keep email confirmations enabled under Authentication → Providers → Email.

## GitHub Pages

In the repository, open Settings → Pages and choose GitHub Actions as the Build and deployment source. The workflow at .github/workflows/deploy.yml deploys every push to main.

## Local development

Run npm install, then npm run dev. To build the GitHub Pages site locally, run npm run build. Vite's base path is configured as /FileLink/.

## File handling notes

The initial file size limit is 50 MiB. Change the Storage bucket limit in Supabase if you later choose a different limit and update the matching frontend limit in src/App.jsx.

Images, PDFs, audio, video, and safe text formats can be previewed. HTML, SVG, executable, and unknown formats are not embedded as active content; they remain downloadable.
