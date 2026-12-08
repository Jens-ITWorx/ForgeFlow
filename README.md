# ForgeFlow

**A Windows release workspace for Git, Gitea and self-hosted Docker.** Review local
changes, see which repositories need action, and confirm the exact revision running
on a server from one desktop application.

[Windows downloads](https://github.com/Jens-ITWorx/ForgeFlow/releases/tag/v0.10.16) ·
[Browser demo](#try-the-browser-demo) · [Setup guide](docs/SETUP_GUIDE.md)

## Product tour

![ForgeFlow release overview with fictional repositories and an action queue](docs/screenshots/overview.png)

<details>
<summary>Review and stage a change</summary>

[![Repository workspace showing selected files and a Git diff](docs/screenshots/repository-workspace.png)](docs/screenshots/repository-workspace.png)

</details>

<details>
<summary>Inspect deployed revisions</summary>

[![Deployment workspace showing workload links and environment health](docs/screenshots/deployments.png)](docs/screenshots/deployments.png)

</details>

[See the Git Validator](docs/screenshots/git-validator.png) for an example of a
branch-protection recommendation. ForgeFlow records those policy findings separately
from commit parity and runtime health.

Screenshots were captured in ForgeFlow 0.10.16's browser demo with fictional
repositories, Git changes and server inventory.

## Try the browser demo

Install Node.js 22 or newer and npm, then run these commands from the repository.

```powershell
npm ci
npm run demo
```

Open `http://127.0.0.1:41737`. Select a repository with local changes to review a
file diff, then switch to **Deployments** to explore workload links. The demo
requires no Gitea token or server.

## Install the Windows app

Choose **Setup** or **Portable** on the
[ForgeFlow release on GitHub](https://github.com/Jens-ITWorx/ForgeFlow/releases/tag/v0.10.16).
The release includes SHA-256 checksums, an Ed25519 publisher manifest and a
CycloneDX software bill of materials. The desktop updater verifies the publisher
manifest against the release commit and the pinned public key. Windows may show an
unknown publisher for these executables.

The setup wizard asks for your Gitea URL, a token with the repository permissions
you need, and the local directories to scan. Adding a Docker or Unraid host is
optional. Existing installations using the older update endpoint receive the
0.10.16 bridge from that endpoint and use the newer endpoint after updating.
See [Updating ForgeFlow](docs/UPDATING.md) for the update paths.

## What ForgeFlow tracks

| Workspace | What to look for |
| --- | --- |
| Release overview | Repositories with uncommitted changes, unpushed commits, deployable revisions or unhealthy environments. |
| Repository | File and hunk diffs, local and remote branch state, pull requests and Git Validator findings. |
| Deployments | Docker and Compose inventory, confirmed repository links, the live commit and current runtime health. |
| Diagnostics | Configuration and activity details with credentials redacted from support exports. |

A server-pull deployment fetches the exact approved commit using a repository-scoped
read-only deploy key and a pinned SSH host key. ForgeFlow validates Compose
configuration before deployment and checks health afterward. A direct copy is an
explicit fallback. Follow the [deployment setup](docs/DEPLOYMENT_SETUP.md) and
[SSH and Unraid guide](docs/SSH_UNRAID_DEPLOYMENT.md) before configuring a server.

## Develop and verify

```powershell
npm ci
npm run lint
npm test
npm run test:browser
```

For a packaged Windows build, download the release's public verification key and save it as `build/update-signing-public.pem`. Use `npm start` for the desktop application. The Electron main process is in
`src/main/`, the interface is in `src/renderer/`, and shared policy logic is in
`src/shared/`. See the [diagnostics guide](docs/DIAGNOSTICS.md) for support bundles
and [CONTRIBUTING.md](CONTRIBUTING.md) for project conventions.

ForgeFlow is available under the [MIT License](LICENSE).
Report vulnerabilities through [SECURITY.md](SECURITY.md).
