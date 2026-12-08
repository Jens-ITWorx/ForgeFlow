# ForgeFlow

<p align="center"><strong>From a local change to a verified server revision.</strong></p>
<p align="center"><a href="#see-the-workflow">Product tour</a> · <a href="#key-capabilities">Features</a> · <a href="#get-started">Get started</a> · <a href="#deployment-model">Deployment model</a></p>

ForgeFlow is a Windows desktop application for teams that use Git, Gitea and self-hosted Docker or Unraid servers. It brings local changes, remote commits and the exact revision running on a server into one workspace, then guides review, commit, push, deployment and verification.

> **Public-source edition:** This repository contains reviewed source files from a private canonical repository. Stable Windows releases are built from this curated source and carry an Ed25519-signed publisher manifest. `PUBLIC_SOURCE_MANIFEST.json` identifies the exact source revision and file hashes; private Git history is not included.

**Downloads:** Get current Windows releases from [ForgeFlow-Public](https://gitea.itworx.tech/Jens/ForgeFlow-Public/releases/latest). The [legacy release page](https://gitea.itworx.tech/Jens/ForgeFlow/releases/latest) stays available while older installations move to the new update endpoint.

## See the workflow

![ForgeFlow release overview using demo repositories](docs/screenshots/overview.png)

| Review local work | Reconcile deployments |
| --- | --- |
| ![Repository workspace and selective staging](docs/screenshots/repository-workspace.png) | ![Server inventory and deployment links](docs/screenshots/deployments.png) |

*The captures use example repositories and demo state; they are not a live infrastructure dashboard.*

### Inspect repository policy

![Git Validator with demo policy findings](docs/screenshots/git-validator.png)

*The demo Git Validator separates findings and recommendations from deployment revision evidence. A policy score is not a runtime health check.*

## Key capabilities

| Area | What ForgeFlow helps you do |
| --- | --- |
| Action queue | See which repositories need review, a push, deployment or health attention. |
| Git review | Inspect diffs, stage files or hunks, commit, push and recover from common sync problems. |
| Gitea awareness | Compare local and remote revisions, review branch protection and open a pull request. |
| Server inventory | Discover Docker, Compose and DockerMan workloads and link them only when repository evidence matches. |
| Exact-commit deployment | Dispatch a reviewed revision and compare the full local, Gitea and live commit SHAs. |
| Git Validator | Inspect repository identity, protection, documentation, secret hygiene and oversized files. |
| Diagnostics | Keep configuration local and redact sensitive values in support exports. |

ForgeFlow distinguishes a matching commit from a healthy deployment. It keeps incomplete evidence visible instead of claiming that a server is current when its live SHA is unknown.

## Get started

### Install the Windows app

1. Download an installer or portable executable from the [published release page](https://gitea.itworx.tech/Jens/ForgeFlow-Public/releases/latest).
2. Launch ForgeFlow and complete the setup wizard.
3. Add your Gitea URL, a token with the required repository permissions, and the local folders to scan.
4. Optionally add a Docker or Unraid host, then use **Scan servers** to review detected workloads.

The packaged updater checks a release against the exact published release commit, its SHA-256 checksum and the embedded Ed25519 publisher key. Existing installations receive the 0.10.16 bridge release from the legacy endpoint; after installation, the default update endpoint changes to ForgeFlow-Public.

### Explore with example data

Requirements: Node.js 22, npm and Git.

```powershell
npm ci
npm run demo
```

Open <http://127.0.0.1:41737>. The browser demo uses example repositories and server state; it does not mutate your Git checkouts or deploy a workload. To run the full desktop application from source, use `npm start` after `npm ci`.

## Deployment model

```mermaid
flowchart LR
    Desktop[ForgeFlow desktop] --> Git[Local Git worktree]
    Desktop --> Gitea[Gitea repository and Actions]
    Gitea --> Runner[Approved deployment workflow]
    Runner --> Server[Docker or Unraid host]
    Server --> Evidence[Live revision and health evidence]
    Evidence --> Desktop
```

For server-pull deployments, the host fetches the **exact approved commit** with a repository-scoped read-only deploy key and a pinned SSH host key. ForgeFlow validates Compose configuration and checks post-deployment health. A direct copy remains an explicit fallback, never an implicit replacement for the verified pull path.

Start with the [setup guide](docs/SETUP_GUIDE.md), [deployment setup](docs/DEPLOYMENT_SETUP.md), [SSH and Unraid deployment](docs/SSH_UNRAID_DEPLOYMENT.md), and [migration example](docs/DEPLOYMENT_MIGRATION_EXAMPLE.md). Keep runtime data and credentials outside Git. The [diagnostics guide](docs/DIAGNOSTICS.md) explains safe support bundles.

## Your first repository session

1. Configure the Gitea account and select a local checkout you are authorized to manage.
2. Review the branch, working-tree changes and remote state before staging a commit.
3. Inspect the proposed diff, commit deliberately and verify the push result.
4. Configure a deployment target only when you need deployment; review its exact revision and confirmation before starting it.

Repository state, CI validation, deployment acceptance and runtime verification are separate evidence. A completed push is not proof that the application is running the same revision.

## Develop and verify

```powershell
npm ci
npm run check
npm run acceptance
```

`npm run check` performs source verification, linting and tests. Browser acceptance and Windows packaging are separate release gates. `src/main/` contains desktop services and IPC, `src/renderer/` contains the UI, `src/shared/` holds shared policies, `scripts/` contains validation and release tooling, and `tests/` covers core behavior.

The private canonical repository publishes a reviewed, content-only snapshot to `ForgeFlow-Public`. Its manifest records the source revision; private Git history and operational evidence are excluded. A version change in the curated public repository starts the Windows quality, build, signing and release workflow. Source-only changes do not publish a new binary version.

ForgeFlow is available under the [MIT License](LICENSE). Report security issues through [SECURITY.md](SECURITY.md).
