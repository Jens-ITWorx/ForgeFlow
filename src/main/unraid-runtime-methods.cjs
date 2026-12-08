"use strict";

function createUnraidRuntimeMethods({
  safeRelativeRemoteFile, xmlEscape, nativePath, fileSystem, fs, crypto, os, run,
  bash, shellQuote, iconReferenceLocalPath,
}) {
  class UnraidRuntimeMethods {
    internalSlug(profile, repository) {
      return (
        String(
          profile.remoteFolder ||
            repository.name ||
            profile.composeService ||
            "app",
        )
          .toLowerCase()
          .replace(/[^a-z0-9._-]+/g, "-")
          .replace(/^-+|-+$/g, "") || "app"
      );
    }
  
    generatedCompose(profile, repository) {
      const service =
        String(profile.composeService || repository.name || "app")
          .toLowerCase()
          .replace(/[^a-z0-9._-]/g, "-") || "app";
      const containerName =
        String(
          profile.containerName ||
            profile.remoteFolder ||
            repository.name ||
            service,
        ).replace(/[^A-Za-z0-9._-]/g, "-") || service;
      if (!profile.hostPort || !profile.containerPort)
        throw new Error(
          "Host and container ports are required for generated Compose.",
        );
      return (
        [
          "services:",
          `  ${service}:`,
          `    image: forgeflow/${this.internalSlug(profile, repository)}:${String(profile.environment || "production").toLowerCase()}`,
          "    build:",
          "      context: ..",
          `    container_name: ${containerName}`,
          "    restart: unless-stopped",
          "    ports:",
          `      - "${profile.hostPort}:${profile.containerPort}"`,
        ].join("\n") + "\n"
      );
    }
  
    dockerManWebUi(profile) {
      if (profile.hostPort) {
        let suffix = "/";
        try {
          const parsed = profile.webUiUrl ? new URL(profile.webUiUrl) : null;
          suffix = parsed
            ? `${parsed.pathname || "/"}${parsed.search || ""}${parsed.hash || ""}`
            : "/";
        } catch {}
        if (!suffix.startsWith("/")) suffix = `/${suffix}`;
        return `http://[IP]:[PORT:${profile.hostPort}]${suffix}`;
      }
      return profile.webUiUrl || "";
    }
  
    dockerManShell(profile) {
      return String(profile.dockerShell || "/bin/sh")
        .toLowerCase()
        .includes("bash")
        ? "bash"
        : "sh";
    }
  
    dockerManTemplatePath(profile, repository) {
      const containerName =
        String(
          profile.containerName ||
            profile.remoteFolder ||
            repository.name ||
            "app",
        ).replace(/[^A-Za-z0-9._-]/g, "-") || "app";
      return `/boot/config/plugins/dockerMan/templates-user/my-${containerName}.xml`;
    }
  
    dockerManTemplate(profile, repository, iconReference = "") {
      const containerName =
        String(
          profile.containerName ||
            profile.remoteFolder ||
            repository.name ||
            "app",
        ).replace(/[^A-Za-z0-9._-]/g, "-") || "app";
      const slug = this.internalSlug(profile, repository);
      const environment =
        String(profile.environment || "production")
          .toLowerCase()
          .replace(/[^a-z0-9._-]/g, "-") || "production";
      const image = `forgeflow/${slug}:${environment}`;
      const webUi = this.dockerManWebUi(profile);
      return (
        [
          '<?xml version="1.0"?>',
          '<Container version="2">',
          `  <Name>${xmlEscape(containerName)}</Name>`,
          `  <Repository>${xmlEscape(image)}</Repository>`,
          "  <Registry/>",
          "  <Network>bridge</Network>",
          "  <MyIP/>",
          `  <Shell>${xmlEscape(this.dockerManShell(profile))}</Shell>`,
          "  <Privileged>false</Privileged>",
          "  <Support/>",
          "  <Project/>",
          "  <Overview>Managed by ForgeFlow through Docker Compose. Use ForgeFlow or the Compose files for configuration changes.</Overview>",
          "  <Category>Tools:</Category>",
          `  <WebUI>${xmlEscape(webUi)}</WebUI>`,
          "  <TemplateURL/>",
          `  <Icon>${xmlEscape(iconReference)}</Icon>`,
          "  <ExtraParams/>",
          "  <PostArgs/>",
          "  <CPUset/>",
          "  <DonateText/>",
          "  <DonateLink/>",
          "</Container>",
        ].join("\n") + "\n"
      );
    }
  
    iconCacheRefresh(profile, repository, iconReference = "") {
      const containerName =
        String(
          profile.containerName ||
            profile.remoteFolder ||
            repository.name ||
            "app",
        ).replace(/[^A-Za-z0-9._-]/g, "-") || "app";
      const cacheLoop = `for icon_dir in /var/lib/docker/unraid/images /usr/local/emhttp/state/plugins/dynamix.docker.manager/images /var/local/emhttp/plugins/dynamix.docker.manager/images; do [ -d "$icon_dir" ] || continue; rm -f "$icon_dir/${containerName}-icon.png" "$icon_dir/${containerName}.png"; done`;
      const invalidateMetadata = `rm -f /usr/local/emhttp/state/plugins/dynamix.docker.manager/docker.json`;
      const localIconPath = iconReferenceLocalPath(iconReference);
      if (!localIconPath) return `${cacheLoop}\n${invalidateMetadata}`;
      return `${cacheLoop}
  if [ -f ${shellQuote(localIconPath)} ]; then for icon_dir in /var/lib/docker/unraid/images /usr/local/emhttp/state/plugins/dynamix.docker.manager/images /var/local/emhttp/plugins/dynamix.docker.manager/images; do [ -d "$icon_dir" ] || continue; cp ${shellQuote(localIconPath)} "$icon_dir/${containerName}-icon.png"; chmod 0644 "$icon_dir/${containerName}-icon.png"; done; fi
  ${invalidateMetadata}`;
    }
  
    dockerManRefreshScript(profile, repository, iconReference = "") {
      if (profile.manageDockerMan !== true || profile.adoptedFromServer === true || profile.generatedCompose !== true) {
        return `echo 'ForgeFlow left the existing DockerMan template unchanged.'`;
      }
      const templatePath = this.dockerManTemplatePath(profile, repository);
      const template = this.dockerManTemplate(profile, repository, iconReference);
      return `mkdir -p /boot/config/plugins/dockerMan/templates-user
  cat > ${shellQuote(templatePath)} <<'FORGEFLOW_DOCKERMAN_TEMPLATE'
  ${template}FORGEFLOW_DOCKERMAN_TEMPLATE
  chmod 0644 ${shellQuote(templatePath)}
  ${this.iconCacheRefresh(profile, repository, iconReference)}`;
    }
  
    deploymentServices(profile, repository) {
      const values = profile.generatedCompose
        ? [profile.composeService || repository.name || "app"]
        : (profile.composeServices?.length ? profile.composeServices : [profile.composeService || repository.name || "app"]);
      return [...new Set(values.map((value) => String(value || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "-")).filter(Boolean))];
    }
  
    deploymentComposeFiles(profile) {
      if (profile.generatedCompose) return [".forgeflow/compose.forgeflow.yml"];
      const values = profile.composeFiles?.length ? profile.composeFiles : [profile.composeFile || "docker-compose.yml"];
      return [...new Set(values
        .map((value) => safeRelativeRemoteFile(value))
        .filter((value) => value !== ".forgeflow/compose.metadata.yml" && value !== ".forgeflow/compose.forgeflow.yml"))];
    }
  
    metadataCompose(profile, repository, iconReference = "", deployment = {}) {
      const services = this.deploymentServices(profile, repository);
      const labels = {
        "net.unraid.docker.managed": "dockerman",
        "net.unraid.docker.shell": this.dockerManShell(profile),
        "tech.itworx.forgeflow.repository":
          deployment.repositoryUrl ||
          profile.cloneUrl ||
          repository.sshUrl ||
          repository.cloneUrl ||
          repository.htmlUrl ||
          repository.fullName || repository.name || "unknown",
        "tech.itworx.forgeflow.branch": profile.branch || "main",
      };
      if (deployment.sha) labels["tech.itworx.forgeflow.commit"] = deployment.sha;
      const webUiLabel = this.dockerManWebUi(profile);
      if (webUiLabel) labels["net.unraid.docker.webui"] = webUiLabel;
      if (iconReference) labels["net.unraid.docker.icon"] = iconReference;
  
      const output = ["services:"];
      for (const service of services) {
        output.push(`  ${service}:`);
        if (profile.generatedCompose) {
          const containerName = String(
            profile.containerName || profile.remoteFolder || repository.name || service,
          ).replace(/[^A-Za-z0-9._-]/g, "-") || "app";
          output.push(`    image: forgeflow/${this.internalSlug(profile, repository)}:${String(profile.environment || "production").toLowerCase().replace(/[^a-z0-9._-]/g, "-")}`);
          output.push(`    container_name: ${containerName}`);
        }
        output.push("    labels:");
        output.push(...Object.entries(labels).map(([key, value]) => `      ${JSON.stringify(key)}: ${JSON.stringify(value)}`));
      }
      return `${output.join("\n")}\n`;
    }
  
    async prepareIcon(profile, repository, server) {
      const mode =
        profile.iconMode ||
        (profile.iconFilePath ? "upload" : profile.iconUrl ? "url" : "builtin");
      if (mode === "none") return profile.serverIconReference || "";
      if (mode === "url") {
        if (!profile.iconUrl)
          throw new Error(
            "DockerMan icon URL mode is selected, but no icon URL is configured.",
          );
        return profile.iconUrl;
      }
      const localIconPath =
        mode === "builtin"
          ? nativePath.join(
              this.sourcePath,
              "src",
              "renderer",
              "assets",
              "itworx-mark.png",
            )
          : profile.iconFilePath;
      const stat = await fs.stat(localIconPath).catch(() => null);
      if (!stat?.isFile())
        throw new Error(
          mode === "builtin"
            ? "The built-in ITWorx DockerMan icon is missing."
            : `The selected DockerMan icon file no longer exists: ${localIconPath}`,
        );
      if (nativePath.extname(localIconPath).toLowerCase() !== ".png")
        throw new Error(
          "DockerMan icon upload currently accepts PNG files only.",
        );
      const containerName =
        String(
          profile.containerName ||
            profile.remoteFolder ||
            repository.name ||
            "app",
        ).replace(/[^A-Za-z0-9._-]/g, "-") || "app";
      const remoteIconPath = `/boot/config/plugins/dockerMan/images/${containerName}-icon.png`;
      await this.ssh.uploadFile(server.id, localIconPath, remoteIconPath, {
        mode: 0o644,
      });
      return `file://${remoteIconPath}`;
    }
  
    composeInvocation(profile, repository) {
      const project = String(profile.composeProject || this.internalSlug(profile, repository)).trim();
      const files = [...this.deploymentComposeFiles(profile)];
      // A labels-only Compose fragment is valid only when every service key also
      // exists in the base definition. Imported profiles can contain stale service
      // hints, so adopted workloads must activate from their real server Compose
      // files only. ForgeFlow tracks the deployed SHA in .forgeflow/status.json.
      if (profile.generatedCompose) files.push(".forgeflow/compose.metadata.yml");
      return `forgeflow_compose -p ${shellQuote(project)} ${files.map((file) => `-f ${shellQuote(file)}`).join(" ")}`;
    }
  
    composeUpFlags(profile) {
      // ForgeFlow never adds destructive recreation or orphan-removal flags.
      // Compose may replace a service when its built image or configuration changed,
      // but unrelated containers are never deleted by ForgeFlow.
      void profile;
      return "";
    }
  
    containerVerificationScript(profile, repository, compose, { requireRecreated = false } = {}) {
      const recreationCheck = requireRecreated
        ? `  before_id=$(awk -F '\t' -v wanted="$service" '$1 == wanted { print $2; exit }' "$before_containers" 2>/dev/null || true)
    if [ -n "$before_id" ] && [ "$before_id" = "$container_id" ]; then
      echo "Compose reported success but service $service still uses the previous container $container_id" >&2
      exit 65
    fi`
        : `  before_id=""`;
      return `actual_services=$(${compose} config --services 2>/dev/null | sed '/^$/d')
  [ -n "$actual_services" ] || { echo "Compose project defines no services" >&2; exit 60; }
  printf '%s\n' "$actual_services" | while IFS= read -r service; do
    [ -n "$service" ] || continue
    attempt=0; container_id=''; running=false; health=''
    while [ "$attempt" -lt 30 ]; do
      container_id=$(${compose} ps -q "$service" | head -n1)
      if [ -n "$container_id" ]; then
        running=$(docker inspect -f '{{.State.Running}}' "$container_id" 2>/dev/null || echo false)
        health=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$container_id" 2>/dev/null || true)
        if [ "$running" = true ] && [ "$health" != unhealthy ] && [ "$health" != starting ]; then break; fi
      fi
      attempt=$((attempt + 1)); sleep 2
    done
    [ -n "$container_id" ] || { echo "Compose service $service did not create a container" >&2; exit 61; }
    [ "$running" = true ] || { echo "Compose service $service is not running after 60 seconds" >&2; exit 62; }
    [ "$health" != unhealthy ] && [ "$health" != starting ] || { echo "Compose service $service did not become healthy" >&2; exit 63; }
  ${recreationCheck}
    image_id=$(docker inspect -f '{{.Image}}' "$container_id" 2>/dev/null || true)
    printf 'ForgeFlow verified service %s: container=%s previous=%s image=%s\n' "$service" "$container_id" "\${before_id:-none}" "\${image_id:-unknown}"
  done`;
    }
  
    async checkHealth(url) {
      if (!url)
        return {
          configured: false,
          healthy: null,
          status: null,
          latencyMs: null,
        };
      let last = null;
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const started = Date.now();
        try {
          const response = await fetch(url, {
            signal: AbortSignal.timeout(8_000),
            redirect: "manual",
          });
          last = {
            configured: true,
            healthy: response.ok,
            status: response.status,
            latencyMs: Date.now() - started,
          };
          if (response.ok) return last;
        } catch (error) {
          last = {
            configured: true,
            healthy: false,
            status: null,
            latencyMs: Date.now() - started,
            error: error.message,
          };
        }
        if (attempt < 5)
          await new Promise((resolve) => setTimeout(resolve, 3_000));
      }
      return last;
    }
  
    hashFile(filePath) {
      return new Promise((resolve, reject) => {
        const hash = crypto.createHash("sha256");
        const stream = fileSystem.createReadStream(filePath);
        stream.on("error", reject);
        stream.on("data", (chunk) => hash.update(chunk));
        stream.on("end", () => resolve(hash.digest("hex")));
      });
    }
  
    async createCommitBundle(repository, sha, requestId) {
      if (!repository.localPath) throw new Error("A linked local repository is required to create a push bundle.");
      const bundleDirectory = nativePath.join(os.tmpdir(), "forgeflow-bundles");
      await fs.mkdir(bundleDirectory, { recursive: true });
      const archivePath = nativePath.join(bundleDirectory, `${requestId}-${sha}.tar`);
      await run("git", ["-C", repository.localPath, "archive", "--format=tar", `--output=${archivePath}`, sha], {
        timeout: 5 * 60_000,
        maxBuffer: 4 * 1024 * 1024,
      });
      const stat = await fs.stat(archivePath);
      if (!stat.isFile() || stat.size <= 0) throw new Error("Git produced an empty deployment bundle.");
      return { archivePath, bytes: stat.size, sha256: await this.hashFile(archivePath) };
    }
  
    deploymentStatusDocument({ repository, profile, targetSha, requestId, rollback = false }) {
      return JSON.stringify({
        repository: repository.fullName,
        environment: profile.environment,
        requested_sha: targetSha,
        live_sha: targetSha,
        request_id: requestId,
        healthy: null,
        healthcheck_url_configured: Boolean(profile.healthcheckUrl),
        rollback,
        deployment_mode: profile.deploymentMode || "push-bundle",
        deployed_at: new Date().toISOString(),
      });
    }
  }
  return UnraidRuntimeMethods.prototype;
}

module.exports = { createUnraidRuntimeMethods };
