# Showing the product

```bash
pnpm install
pnpm demo        # builds for about a minute, then http://localhost:4000
```

One process serves the real app and the real API. It needs Node 22 and pnpm, and
no Docker, database or internet connection. `pnpm demo --no-build` skips the
build after the first time; `DEMO_PORT` changes the port.

The script for presenting it, in Russian, is [demo.ru.md](demo.ru.md).

## What is prepared

- **Sample data.** The dashboard offers an invented clinic: ten people, their
  works, pictures and appointments around today. It is written in the language
  the interface is in. Pictures are drawn on the device and marked DEMO.
- **Two accounts**, password `clinote-demo`:

  | Account                  | Plan     | For                                    |
  | ------------------------ | -------- | -------------------------------------- |
  | `owner@clinote.example`  | Business | sync, backup, team, organization       |
  | `doctor@clinote.example` | Free     | being invited, and showing the upgrade |

- **Start over**, on the same card, erases this browser's data. Restarting the
  command erases the server.

## Limits worth knowing beforehand

- **This computer only.** The server listens on `127.0.0.1`. Encryption and
  offline work need a secure context, which a browser grants to `localhost` and
  to HTTPS, but not to `http://192.168…`. A phone therefore cannot open it.
- **The second person needs a separate browser profile**, or a private window.
  Two tabs of one browser are one device.
- **File contents do not sync.** A colleague sees that a picture exists, not the
  picture (sync.md §9). Show pictures on the device that has them.
- **Payment is a stand-in** that asks for no card.
- **Mail goes to the terminal**: invitations and password resets are printed
  there. An invitation code is also shown on the screen. Mail is in English.
- **Push notifications** are not configured.
- After restarting the server, start over in the browser as well: its account no
  longer exists.
- **Never put real patients into it**, and never expose it: its password is in
  this file.

## How it is kept working

`pnpm --filter @clinote/e2e test:demo` goes through the whole showing in Russian,
with two people, and runs in CI. The demo parts are `apps/api/src/demo`,
`apps/web/services/demo*.ts` and `apps/web/components/DemoCard.vue`. The card
appears only in a bundle built with `NUXT_PUBLIC_DEMO=true`, which goes to its
own `.output-demo` directory, so it cannot be deployed by mistake for the normal
build.
