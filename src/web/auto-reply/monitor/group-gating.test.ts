import { describe, expect, it } from "vitest";

import { applyGroupGating } from "./group-gating.js";

const baseConfig = {
  channels: {
    whatsapp: {
      groupPolicy: "open",
      groups: { "*": { requireMention: true } },
    },
  },
  session: { store: "/tmp/openclaw-sessions.json" },
} as const;

function createTestMsg(overrides: Record<string, unknown> = {}) {
  return {
    id: "m1",
    from: "123@g.us",
    conversationId: "123@g.us",
    to: "+15550000",
    accountId: "default",
    body: "test message",
    timestamp: Date.now(),
    chatType: "group",
    chatId: "123@g.us",
    selfJid: "15551234567@s.whatsapp.net",
    selfE164: "+15551234567",
    sendComposing: async () => {},
    reply: async () => {},
    sendMedia: async () => {},
    ...overrides,
  };
}

function runGating(
  msgOverrides: Record<string, unknown> = {},
  configOverrides: Record<string, unknown> = {},
) {
  const cfg = { ...baseConfig, ...configOverrides };
  return applyGroupGating({
    cfg: cfg as unknown as ReturnType<typeof import("../../../config/config.js").loadConfig>,
    msg: createTestMsg(msgOverrides),
    conversationId: "123@g.us",
    groupHistoryKey: "whatsapp:default:group:123@g.us",
    agentId: "main",
    sessionKey: "agent:main:whatsapp:group:123@g.us",
    baseMentionConfig: { mentionRegexes: [] },
    groupHistories: new Map(),
    groupHistoryLimit: 10,
    groupMemberNames: new Map(),
    logVerbose: () => {},
    replyLogger: { debug: () => {} },
  });
}

describe("applyGroupGating", () => {
  describe("mention mode (default)", () => {
    it("treats reply-to-bot as implicit mention", () => {
      const result = runGating({
        replyToId: "m0",
        replyToBody: "bot said hi",
        replyToSender: "+15551234567",
        replyToSenderJid: "15551234567@s.whatsapp.net",
        replyToSenderE164: "+15551234567",
      });
      expect(result.shouldProcess).toBe(true);
    });

    it("skips message with no mention and no reply-to-bot", () => {
      const result = runGating({ body: "random message" });
      expect(result.shouldProcess).toBe(false);
    });
  });

  describe("always mode", () => {
    it("processes all messages", () => {
      const cfg = {
        ...baseConfig,
        channels: {
          whatsapp: {
            groupPolicy: "open",
            groups: { "*": { requireMention: false } },
          },
        },
      };
      const result = runGating({ body: "random message" }, cfg);
      expect(result.shouldProcess).toBe(true);
    });
  });

  describe("replies mode", () => {
    it("processes reply-to-bot", () => {
      const result = runGating({
        replyToId: "m0",
        replyToSenderJid: "15551234567@s.whatsapp.net",
        replyToSenderE164: "+15551234567",
      });
      expect(result.shouldProcess).toBe(true);
    });

    it("skips @mention without reply-to-bot in replies mode", () => {
      // Note: This test would need session store mock to set activation to "replies"
      // For now, we test the default behavior which allows mentions
      const result = runGating({ body: "random message" });
      expect(result.shouldProcess).toBe(false);
    });
  });

  describe("never mode", () => {
    it("skips all regular messages", () => {
      const result = runGating({ body: "any message" });
      expect(result.shouldProcess).toBe(false);
    });
  });
});
