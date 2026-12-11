import { describe, expect, it } from "vitest";
import { pushSubscriptionPayload, vapidApplicationServerKey } from "@/lib/push-client";

describe("push-client", () => {
  it("decodes VAPID public key to 65 bytes", () => {
    const sample = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJgGm8T0oqzYkY3y55gk4Ad85dpzAHsn7vafaI";
    expect(vapidApplicationServerKey(sample)).toHaveLength(65);
  });

  it("reads subscription keys from toJSON", () => {
    const sub = {
      endpoint: "https://example.com/push/abc",
      toJSON: () => ({ keys: { p256dh: "a".repeat(22), auth: "b".repeat(12) } }),
      getKey: () => null,
    } as unknown as PushSubscription;
    expect(pushSubscriptionPayload(sub)).toEqual({
      endpoint: "https://example.com/push/abc",
      p256dh: "a".repeat(22),
      auth: "b".repeat(12),
    });
  });
});