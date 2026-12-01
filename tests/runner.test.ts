import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildAgyArgs, isTransientStartupError } from "../src/agy/runner.js";
import type { AgyRunResult } from "../src/agy/types.js";
import type { AppConfig } from "../src/config.js";

function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    slackBotToken: "xoxb-test",
    slackAppToken: "xapp-test",
    allowedUsers: new Set(),
    allowedChannels: new Set(),
    agyBin: "agy",
    agyWorkdir: ".",
    agySandbox: false,
    agyDangerouslySkipPermissions: false,
    agyTimeoutSeconds: 0,
    sessionStorePath: "./data/sessions.json",
    streamUpdateIntervalMs: 1000,
    logLevel: "info",
    ...overrides,
  };
}

function makeResult(overrides: Partial<AgyRunResult> = {}): AgyRunResult {
  return {
    response: "",
    status: "ERROR",
    aborted: false,
    exitCode: 1,
    stderr: "",
    ...overrides,
  };
}

describe("buildAgyArgs", () => {
  it("omits --print-timeout when timeout is 0 (wait until completion)", () => {
    const args = buildAgyArgs(makeConfig({ agyTimeoutSeconds: 0 }), {
      prompt: "hello",
    });
    assert.equal(args.includes("--print-timeout"), false);
  });

  it("passes --print-timeout when a positive timeout is configured", () => {
    const args = buildAgyArgs(makeConfig({ agyTimeoutSeconds: 600 }), {
      prompt: "hello",
    });
    const idx = args.indexOf("--print-timeout");
    assert.notEqual(idx, -1);
    assert.equal(args[idx + 1], "600s");
  });

  it("allows per-run timeoutSeconds=0 to disable configured timeout", () => {
    const args = buildAgyArgs(makeConfig({ agyTimeoutSeconds: 300 }), {
      prompt: "hello",
      timeoutSeconds: 0,
    });
    assert.equal(args.includes("--print-timeout"), false);
  });
});

describe("isTransientStartupError", () => {
  it("detects eligibility check EOF errors in stderr or response", () => {
    assert.equal(
      isTransientStartupError(
        makeResult({
          stderr:
            'Error: Eligibility check failed: Get "https://www.googleapis.com/oauth2/v2/userinfo": EOF',
        })
      ),
      true
    );

    assert.equal(
      isTransientStartupError(
        makeResult({
          response:
            'Error: Eligibility check failed: Get "https://www.googleapis.com/oauth2/v2/userinfo": TLS handshake timeout',
        })
      ),
      true
    );
  });

  it("does not retry aborted, successful, or non-transient failures", () => {
    assert.equal(
      isTransientStartupError(
        makeResult({
          aborted: true,
          stderr: 'Error: Eligibility check failed: Get "https://www.googleapis.com/oauth2/v2/userinfo": EOF',
        })
      ),
      false
    );

    assert.equal(
      isTransientStartupError(
        makeResult({
          exitCode: 0,
          status: "SUCCESS",
          response: "ok",
        })
      ),
      false
    );

    assert.equal(
      isTransientStartupError(
        makeResult({
          numTurns: 1,
          stderr: 'Error: Eligibility check failed: Get "https://www.googleapis.com/oauth2/v2/userinfo": EOF',
        })
      ),
      false
    );

    assert.equal(
      isTransientStartupError(
        makeResult({
          stderr: "Error: Eligibility check failed: 403 Forbidden",
        })
      ),
      false
    );
  });
});
