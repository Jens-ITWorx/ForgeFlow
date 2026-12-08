"use strict";

function registerRepositoryIpc({
  register, repositories, store, git, gitea, monitor, diagnostics, audit,
  externalTools, gitValidator, withRepositoryMutation, assertKnownRepositoryPath,
  resolveRepository, cloneRepositoryInto, cloneDirectoryName,
  matchRemoteToRepository, shell, dialog,
}) {
  register("repositories:refresh", async ({ force = false }) => {
    const result = await repositories.refresh({ force: force === true });
    monitor?.setPaths(repositories.getWatchPaths());
    return result;
  });

  register("repositories:discover", async ({ roots }) => {
    const paths = await repositories.discoverAll(
      roots || store.data.workspaceRoots,
    );
    return repositories.getLocalDescriptors(paths);
  });

  register("repository:favorite", async ({ fullName, favorite }) =>
    store.setFavorite(fullName, favorite),
  );

  register("repository:link", async ({ fullName, localPath }) => {
    await git.ensureRepository(localPath);
    const remoteUrl = await git.getRemoteUrl(localPath).catch(() => "");
    if (
      !remoteUrl ||
      !matchRemoteToRepository(remoteUrl, [{ full_name: fullName }])
    ) {
      throw new Error(
        `The selected folder's origin does not match ${fullName}.`,
      );
    }
    await store.saveMapping(fullName, localPath);
    await diagnostics.info("repository.linked", { fullName, localPath });
    const result = await repositories.refresh();
    monitor?.setPaths(repositories.getWatchPaths());
    return result;
  });

  register("repository:unlink", async ({ fullName }) => {
    await store.removeMapping(fullName);
    await diagnostics.info("repository.unlinked", { fullName });
    const result = await repositories.refresh();
    monitor?.setPaths(repositories.getWatchPaths());
    return result;
  });

  register("repository:status", async ({ localPath }) =>
    git.status(await assertKnownRepositoryPath(localPath)),
  );
  register("repository:diff", async ({ localPath, filePath, staged }) =>
    git.diff(await assertKnownRepositoryPath(localPath), filePath, staged),
  );
  register("repository:diff-hunks", async ({ localPath, filePath }) =>
    git.diffHunks(await assertKnownRepositoryPath(localPath), filePath),
  );
  register(
    "repository:stage-hunks",
    async ({ localPath, filePath, hunkIndexes }) => {
      const safePath = await assertKnownRepositoryPath(localPath);
      return withRepositoryMutation(safePath, () =>
        git.stageHunks(safePath, filePath, hunkIndexes),
      );
    },
  );
  register("repository:conflicts", async ({ localPath }) =>
    git.conflictState(await assertKnownRepositoryPath(localPath)),
  );
  register(
    "repository:resolve-conflict",
    async ({ localPath, filePath, resolution }) => {
      const safePath = await assertKnownRepositoryPath(localPath);
      const result = await withRepositoryMutation(safePath, () =>
        git.resolveConflict(safePath, filePath, resolution),
      );
      await audit.append("git.conflict.resolved", {
        localPath: safePath,
        filePath,
        resolution,
      });
      return result;
    },
  );
  register("repository:continue-operation", async ({ localPath }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    const result = await withRepositoryMutation(safePath, () =>
      git.continueInterruptedOperation(safePath),
    );
    await audit.append("git.operation.continued", { localPath: safePath });
    return result;
  });
  register("repository:abort-operation", async ({ localPath }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    const result = await withRepositoryMutation(safePath, () =>
      git.abortInterruptedOperation(safePath),
    );
    await audit.append("git.operation.aborted", {
      localPath: safePath,
      operation: result.aborted,
    });
    return result;
  });
  register("repository:stage", async ({ localPath, files }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () => git.stage(safePath, files));
  });
  register("repository:unstage", async ({ localPath, files }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () => git.unstage(safePath, files));
  });
  register("repository:commit", async ({ localPath, message, files }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.commit(safePath, message, files),
    );
  });
  register("repository:commit-staged", async ({ localPath, message }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.commitStaged(safePath, message),
    );
  });
  register("repository:commit-staged-push", async ({ localPath, message }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.commitStagedAndPush(safePath, message),
    );
  });
  register("repository:commit-push", async ({ localPath, message, files }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.commitAndPush(safePath, message, files),
    );
  });
  register("repository:push", async ({ localPath }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () => git.push(safePath));
  });
  register("repository:fetch", async ({ localPath }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () => git.fetch(safePath));
  });
  register("repository:pull", async ({ localPath }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.pullFastForward(safePath),
    );
  });
  register("repository:history", async ({ localPath, limit }) =>
    git.history(await assertKnownRepositoryPath(localPath), limit),
  );
  register("repository:branch-protection", async ({ fullName, branch }) => {
    const repository = await resolveRepository({ fullName });
    return gitea.getBranchProtection(
      repository.owner.login,
      repository.name,
      branch ||
        repository.localStatus?.branch?.head ||
        repository.defaultBranch,
    );
  });
  register("repository:pull-requests", async ({ fullName, state = "open" }) => {
    const repository = await resolveRepository({ fullName });
    return gitea.listPullRequests({
      owner: repository.owner.login,
      repo: repository.name,
      state,
    });
  });
  register(
    "repository:create-pull-request",
    async ({ fullName, title, body, base }) => {
      const repository = await resolveRepository({ fullName });
      if (!repository.localPath || !repository.localStatus?.clean)
        throw new Error(
          "A clean linked repository is required before creating a pull request.",
        );
      const head = repository.localStatus.branch?.head;
      if (!head || !repository.localStatus.branch?.upstream)
        throw new Error(
          "Publish the current branch before creating a pull request.",
        );
      if (repository.localStatus.branch.ahead > 0)
        throw new Error(
          "Push all local commits before creating a pull request.",
        );
      const pullRequest = await gitea.createPullRequest({
        owner: repository.owner.login,
        repo: repository.name,
        head,
        base: base || repository.defaultBranch,
        title,
        body,
      });
      await audit.append("pull-request.created", {
        repository: repository.fullName,
        number: pullRequest.number,
        head,
        base: base || repository.defaultBranch,
        url: pullRequest.html_url,
      });
      return pullRequest;
    },
  );
  register("repository:branches", async ({ localPath }) =>
    git.branches(await assertKnownRepositoryPath(localPath)),
  );
  register("repository:checkout-branch", async ({ localPath, branch }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.checkoutBranch(safePath, branch),
    );
  });
  register("repository:create-branch", async ({ localPath, branch }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.createBranch(safePath, branch),
    );
  });
  register("repository:stash", async ({ localPath, message }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () => git.stash(safePath, message));
  });
  register("repository:stash-list", async ({ localPath }) =>
    git.stashList(await assertKnownRepositoryPath(localPath)),
  );
  register("repository:stash-pop", async ({ localPath, ref }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () => git.popStash(safePath, ref));
  });
  register("repository:index-lock", async ({ localPath }) =>
    git.getIndexLockInfo(await assertKnownRepositoryPath(localPath)),
  );
  register("repository:git-recovery-status", async ({ localPath }) =>
    git.reconcile(await assertKnownRepositoryPath(localPath)),
  );
  register("repository:repair-index-lock", async ({ localPath }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.removeStaleIndexLock(safePath),
    );
  });
  register(
    "repository:repair-git-locks",
    async ({ localPath, force = false }) => {
      const safePath = await assertKnownRepositoryPath(localPath);
      return withRepositoryMutation(safePath, () =>
        git.repairStaleGitLocks(safePath, {
          minimumAgeMs: force ? 0 : 10_000,
          allowWithoutProcessProbe: force === true,
        }),
      );
    },
  );
  register("repository:reconcile", async ({ localPath }) =>
    git.reconcile(await assertKnownRepositoryPath(localPath)),
  );
  register("repository:repair-sync", async ({ localPath, strategy }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.repairSync(safePath, strategy),
    );
  });
  register("repository:workspace-sync-preview", async ({ localPath }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    const plan = await withRepositoryMutation(safePath, () =>
      git.previewWorkspaceSync(safePath),
    );
    await diagnostics.info("repository.workspace-sync.previewed", {
      localPath: safePath,
      branch: plan.branch,
      upstream: plan.upstream,
      currentSha: plan.currentSha,
      targetSha: plan.targetSha,
      planId: plan.id,
      summary: plan.summary,
      blockers: plan.blockers,
    });
    return plan;
  });
  register(
    "repository:workspace-sync-apply",
    async ({ localPath, expectedPlanId }) => {
      const safePath = await assertKnownRepositoryPath(localPath);
      const result = await withRepositoryMutation(safePath, () =>
        git.synchronizeWorkspace(safePath, expectedPlanId),
      );
      await audit.append("repository.workspace-synchronized", {
        localPath: safePath,
        branch: result.plan.branch,
        upstream: result.plan.upstream,
        previousSha: result.plan.currentSha,
        targetSha: result.plan.targetSha,
        backupBranch: result.backupBranch,
        stashSha: result.stash?.sha || null,
        ignoredFilesPreserved: true,
        applied: result.applied,
      });
      return result;
    },
  );
  register("repository:set-origin", async ({ localPath, remoteUrl }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    return withRepositoryMutation(safePath, () =>
      git.setRemoteUrl(safePath, remoteUrl),
    );
  });

  register("repositories:normalize-origins", async () => {
    const current = await repositories.refresh();
    const changes = [];
    for (const repository of current) {
      if (!repository.localPath || !repository.sshUrl) continue;
      const actual = await git
        .getRemoteUrl(repository.localPath)
        .catch(() => "");
      if (actual === repository.sshUrl) continue;
      await withRepositoryMutation(repository.localPath, () =>
        git.setRemoteUrl(repository.localPath, repository.sshUrl),
      );
      changes.push({
        fullName: repository.fullName,
        previous: actual,
        next: repository.sshUrl,
      });
    }
    const refreshed = await repositories.refresh();
    monitor?.setPaths(repositories.getWatchPaths());
    await diagnostics.info("repositories.origins.normalized", {
      count: changes.length,
      changes,
    });
    return { changes, repositories: refreshed };
  });

  register("repository:clone", async ({ fullName, mode = "default" }) => {
    if (!["default", "custom"].includes(mode))
      throw new Error("Unsupported clone location mode.");

    let projectRoot = store.data.workspaceRoots[0] || null;
    if (mode === "custom" || !projectRoot) {
      const result = await dialog.showOpenDialog({
        title: `Choose a project root for ${String(fullName || "repository")}`,
        defaultPath: projectRoot || undefined,
        buttonLabel: "Use this project root",
        properties: ["openDirectory", "createDirectory"],
      });
      if (result.canceled || !result.filePaths[0]) return { cancelled: true };
      projectRoot = result.filePaths[0];
    }

    return cloneRepositoryInto(fullName, projectRoot);
  });

  register("repository:open-path", async ({ localPath }) => {
    const safePath = await assertKnownRepositoryPath(localPath);
    const error = await shell.openPath(safePath);
    if (error) throw new Error(error);
    return true;
  });
  register(
    "repository:open-editor",
    async ({ localPath, filePath = "", line = 1 }) =>
      externalTools.launch(
        "editor",
        await assertKnownRepositoryPath(localPath),
        filePath,
        line,
      ),
  );
  register("repository:open-terminal", async ({ localPath }) =>
    externalTools.launch(
      "terminal",
      await assertKnownRepositoryPath(localPath),
    ),
  );

  register("external:open", async ({ url }) => {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol))
      throw new Error("Only HTTP and HTTPS links can be opened.");
    await shell.openExternal(parsed.toString());
    return true;
  });

  register("git-validator:scan", async ({ fullName }) => {
    const repository = await resolveRepository({ fullName });
    const report = await gitValidator.scan(repository);
    await diagnostics.info("git-validator.scan.completed", {
      repository: repository.fullName,
      score: report.score,
      summary: report.summary,
    });
    return report;
  });
  register("git-validator:set-policy", async ({ fullName, policy }) => {
    const repository = await resolveRepository({ fullName });
    const saved = await gitValidator.setPolicy(repository, policy);
    await audit.append("git-validator.policy.changed", { repository: repository.fullName, policy: saved.id });
    return saved;
  });
  register("git-validator:suppress", async ({ fullName, suppression }) => {
    const repository = await resolveRepository({ fullName });
    const saved = await gitValidator.suppress(repository, suppression);
    await audit.append("git-validator.finding.suppressed", { repository: repository.fullName, checkId: saved.checkId, expiresAt: saved.expiresAt, ticket: saved.ticket });
    return saved;
  });
  register("git-validator:preview-repair", async ({ fullName, check }) => {
    const repository = await resolveRepository({ fullName });
    const currentCheck = await gitValidator.resolveRepairCheck(repository, check);
    return gitValidator.previewRepair(repository, currentCheck);
  });
  register("git-validator:export", async ({ fullName, format = "json" }) => {
    const repository = await resolveRepository({ fullName });
    const report = await gitValidator.scan(repository);
    return gitValidator.export(report, format);
  });
  register("git-validator:repair", async ({ fullName, check }) => {
    const repository = await resolveRepository({ fullName });
    const allowed = new Set([
      "align-origin",
      "configure-local-safety",
      "add-gitignore",
      "add-gitattributes",
      "add-editorconfig",
      "protect-default-branch",
    ]);
    const currentCheck = await gitValidator.resolveRepairCheck(repository, check);
    if (!allowed.has(currentCheck.fixAction))
      throw new Error("Unsupported Git Validator repair request.");
    const result = await gitValidator.repair(repository, currentCheck);
    await audit.append("git-validator.repair", {
      repository: repository.fullName,
      checkId: currentCheck.id,
      action: currentCheck.fixAction,
    });
    await diagnostics.info("git-validator.repair.completed", {
      repository: repository.fullName,
      checkId: currentCheck.id,
      action: currentCheck.fixAction,
    });
    return result;
  });
}

module.exports = { registerRepositoryIpc };
