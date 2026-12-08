"use strict";

const path = require("node:path");
const { fileURLToPath } = require("node:url");
const { ipcMain } = require("electron");

const TRUSTED_RENDERER_PATH = path.resolve(
  __dirname,
  "..",
  "..",
  "renderer",
  "index.html",
);

function toErrorPayload(error) {
  return {
    message: error?.message || "Unknown error",
    code: error?.code || null,
    status: error?.status || null,
    recoverable: Boolean(error?.recoverable),
    commitSha: error?.commitSha || null,
  };
}

function assertTrustedSender(event) {
  const url = event?.senderFrame?.url || event?.sender?.getURL?.() || "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "file:") throw new Error("not a file URL");
    const senderPath = path.resolve(fileURLToPath(parsed));
    const normalize = (value) =>
      process.platform === "win32" ? value.toLowerCase() : value;
    if (normalize(senderPath) !== normalize(TRUSTED_RENDERER_PATH))
      throw new Error("unexpected renderer file");
  } catch {
    throw new Error("Rejected IPC request from an untrusted renderer origin.");
  }
}

// Built per registerIpc() call so the diagnostics sink is an argument instead of
// module-level mutable state that every handler silently depends on.
function createChannelRegistrar(diagnostics) {
  return function register(channel, handler) {
    ipcMain.handle(channel, async (event, payload) => {
      const started = Date.now();
      try {
        assertTrustedSender(event);
        const data = await handler(payload || {}, event);
        await diagnostics?.debug("ipc.completed", {
          channel,
          durationMs: Date.now() - started,
        });
        return { ok: true, data };
      } catch (error) {
        await diagnostics?.error("ipc.failed", {
          channel,
          durationMs: Date.now() - started,
          error: {
            name: error?.name,
            message: error?.message,
            code: error?.code,
            status: error?.status,
            stack: error?.stack,
          },
        });
        return { ok: false, error: toErrorPayload(error) };
      }
    });
  };
}

module.exports = {
  createChannelRegistrar,
  assertTrustedSender,
  toErrorPayload,
  TRUSTED_RENDERER_PATH,
};
