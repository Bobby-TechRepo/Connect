<p align="center">
  <img src="public/images/logo.png" alt="" width="96" />
</p>

<h1 align="center">Connect</h1>

<p align="center">Browse, stream and manage the files on your computer from any device with a browser.</p>

![The Documents folder in Connect, with the library and drives on the left](docs/screenshots/files.png)

Connect runs on the computer that holds your files. The people you allow sign in from a phone, tablet or another computer to look through files, play media and, if you let them, upload, move, copy and delete. There is nothing to install on their device, and the files stay on your computer.

- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Built with](#built-with)
- [Download](#download)
- [Setup from the source](#setup-from-the-source)
- [Settings](#settings)
- [Accounts](#accounts)
- [Security](#security)
- [Development](#development)
- [Building and releasing](#building-and-releasing)

## What it does

- **Files:** browse in a grid or a list, filter, upload, download, create folders, copy, move and delete. Copying and deleting show their progress live.
- **Drives:** on Windows, the admin can open every available drive and see its size, free space, type and file system. Everyone else sees only the main drive, which takes them straight to the home folder.
- **Media player:** play video and audio in the browser, with a playlist of the folder.
- **Accounts:** invite people with a link, and choose who can only view and who can edit. Guests can register themselves if you allow it.
- **Notifications:** the admin is told when someone else uploads, copies, moves or deletes a file.
- **Any screen:** the layout adapts to desktops, tablets and phones, in light and dark.

## Screenshots

| Sign in | Drives |
| --- | --- |
| ![Sign-in page](docs/screenshots/sign-in.png) | ![A drive with its used and free space](docs/screenshots/drives.png) |
| **Media player** | **Users** |
| ![A video playing](docs/screenshots/player.png) | ![The list of users with their role and access](docs/screenshots/users.png) |
| **Dark theme, as a list** | **Deleting a file** |
| ![A folder in the dark theme](docs/screenshots/files-dark.png) | ![Dialog that asks before a file is deleted](docs/screenshots/delete-dialog.png) |

On a phone:

<p>
  <img src="docs/screenshots/phone-files.png" alt="Files on a phone" width="30%" />
  <img src="docs/screenshots/phone-library.png" alt="The library and drives on a phone" width="30%" />
  <img src="docs/screenshots/phone-menu.png" alt="The actions for a file on a phone" width="30%" />
</p>

## Architecture

One Bun process serves the interface, the API and the files. A small Rust library, loaded into that process, does the copying and deleting, so that large folders don't block other requests.

```mermaid
flowchart TB
    subgraph device["Any device"]
        ui["Browser interface<br/>SolidJS"]
    end

    subgraph host["Your computer"]
        server["Web server<br/>Bun and Elysia"]
        auth["Sessions and permissions"]
        repo["File access<br/>checks every path"]
        rust["Native module<br/>Rust: copy and delete"]
        db[("SQLite<br/>accounts, sessions, settings")]
        disk[("Home folder and drives")]
    end

    ui -->|"HTTP: pages, API, uploads, media"| server
    ui <-->|"WebSocket: progress, notifications"| server
    server --> auth
    auth -->|Prisma| db
    auth --> repo
    repo --> disk
    repo -->|ffi-rs| rust
    rust --> disk
```

What happens when someone copies a folder:

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    participant R as Rust module
    B->>S: copy (WebSocket)
    S->>S: Load the account, check access and both paths
    S->>R: Start the copy on its own thread
    loop While copying
        R-->>S: Files and bytes copied
        S-->>B: Progress
    end
    S-->>B: Completed
    S-->>S: Notify the admin, if someone else did it
```

Where things are:

```text
build.ts              Bundles the interface into public/js
release.ts            Builds the program into dist/connect
.github/workflows/    Builds the Windows and Linux releases
file-handle/          Rust library: copy, delete, folder and disk sizes
prisma/               Database schema and migrations
public/               Images, and the built scripts and styles
tests/                Tests for paths, drives and the running server
src/
  index.ts            Starts the server: pages, file streaming, downloads
  api.ts              File, user and notification routes, and the WebSockets
  auth.ts             Sign-in, registration and invites
  config.ts           Database connection and the first admin account
  repositories/       Everything that reads or writes files and the database
  utils/              Path checks, drives, errors, link to the Rust library
  pages/              The interface: components, popups and providers (state)
  sass/               Styles, with the colors for light and dark
```

## Built with

| Part | Technology |
| --- | --- |
| Runtime | [Bun](https://bun.sh), TypeScript |
| Server | [Elysia](https://elysiajs.com), with JWT cookies and WebSockets |
| Interface | [SolidJS](https://www.solidjs.com) and Solid Router, bundled with [esbuild](https://esbuild.github.io) |
| Styles | [Sass](https://sass-lang.com) |
| Database | SQLite through [Prisma](https://www.prisma.io) |
| File operations | [Rust](https://www.rust-lang.org) with Tokio and sysinfo, called through [ffi-rs](https://github.com/zhangyuang/node-ffi-rs) |

## Download

Published releases have a ready-made version for 64-bit Windows and Linux, which doesn't need Bun or Rust:

1. Extract the archive to where it should stay, outside Desktop, Documents and Downloads. Your accounts are kept in that folder.
2. Copy `.env-sample` to `.env`, and set `ADMIN_PASSWORD` in it.
3. Start `connect.exe` on Windows or `./connect` on Linux. The first start creates the database.
4. Open http://localhost:3000 and sign in as `admin@connect.com` with that password.

Windows can warn about an unknown publisher, because the program isn't signed. The Linux version is built on Ubuntu 24.04, and older systems may not run it.

To update, stop Connect and extract the new version over the folder. `.env` and the database are kept.

## Setup from the source

You need:

- [Bun](https://bun.sh)
- [Rust](https://rustup.rs) 1.85 or newer. On Windows, its installer also asks for the Visual Studio C++ build tools

Then, in the project folder:

1. Copy `.env-sample` to `.env`, and set `ADMIN_PASSWORD` in it. Never commit `.env`.

2. Install the packages, compile the Rust library and create the database:

   ```bash
   bun install
   bun run compile-rs
   bun x prisma migrate deploy
   bun x prisma generate
   ```

3. Start Connect:

   ```bash
   bun run dev
   ```

4. Open http://localhost:3000 and sign in as `admin@connect.com` with the password from step 1.

To open it from another device on your network, use the address of your computer, such as `http://192.168.1.20:3000`. Windows may ask to let Bun through the firewall the first time.

## Settings

These go in `.env`:

| Name | What it does |
| --- | --- |
| `DATABASE_URL` | Where the SQLite file is. The one in `.env-sample` works as it is |
| `ADMIN_PASSWORD` | Password of the admin account. Only used on the first run. Change it in the app afterwards |
| `ADMIN_USERNAME` | Name of the admin account, `admin` if left out |
| `ADMIN_PASSWORD_RESET` | Locked out? Set it to `true` with a new `ADMIN_PASSWORD`, restart once, then remove it |
| `JWT_SECRET` | Signs the session cookies. If left out, a random one is kept in `.jwt-secret` |
| `PORT` | `3000` if left out |
| `TLS_CERT`, `TLS_KEY` | Paths to a certificate and its key, to serve over HTTPS |
| `COOKIE_SECURE` | Set it to `true` behind an HTTPS proxy |

Guest registration, guest downloads and maintenance mode are switched in the app, under Account and settings.

## Accounts

| Role | Can do |
| --- | --- |
| Admin | Everything, including managing users and settings, and opening drives |
| User | View the whole home folder, also by clicking the main drive. Change files too, with "View and edit" access |
| Guest | View the Desktop, Documents, Downloads, Music, Pictures and Videos folders. Can play media, but only opens or downloads other files if guest downloads are on |

When the admin adds a user, Connect shows an invite link to send them, where they choose their password. It works once and expires after 3 days. "New invite link" in the user's details makes another one.

## Security

- Every path is checked on the server, so nobody gets out of the home folder. Only the admin can open drives.
- Nothing can be changed in the Windows, Program Files and ProgramData folders. The home folder can't be moved, renamed or deleted.
- Only the admin sees files and folders whose name starts with a dot. Users and guests can't open or change them, or give something such a name.
- Nobody can see, open, copy or change the folder Connect runs from through Connect, not even the admin, because it holds the database and `.env`. Folders around it can't be copied, moved, renamed or deleted either. A second copy of Connect in another folder isn't covered.
- Passwords are stored as Argon2 hashes, and repeated sign-in attempts are blocked for 15 minutes.

**Before you make Connect reachable from the internet:**

1. Use HTTPS. Without it, others on the way can read passwords and files. Set `TLS_CERT` and `TLS_KEY`, or put an HTTPS proxy in front and set `COOKIE_SECURE="true"`.
2. Turn off guest registration, which is on by default. Until then, anyone who can open the page can register and look through the folders that guests can see.
3. Choose a strong admin password, because that account reaches every drive.

Behind a proxy, all sign-in attempts seem to come from one address, so together they share a limit of 30 per 15 minutes.

## Development

`bun run dev` rebuilds the scripts and styles and restarts the server as you edit. Reload the page to see a change. After changing something in `file-handle`, run `bun run compile-rs` again and restart.

```bash
bun run test
```

The tests start the real server on port 3999 with a temporary home folder and database, so your own files aren't touched. They need the compiled Rust library. If you have built the program, they also start it, so build it again after a change.

## Building and releasing

```bash
bun run package
```

This builds the program for the system it runs on into `dist/connect`, with the files it needs next to it. It was tested with Bun 1.4.5. Stop Connect first if it's running. To give the program to someone else, use a build that hasn't been used yet, because using it adds your `.env` and database to the folder.

To publish a release on GitHub, push a tag:

```bash
git tag v1.1.0
git push origin v1.1.0
```

The [Release workflow](.github/workflows/release.yml) then builds Connect on Windows and Linux, runs the tests, and publishes a release with both downloads. To only get the builds, start the workflow from the Actions tab.

The files, users and drives in the screenshots are made up.
