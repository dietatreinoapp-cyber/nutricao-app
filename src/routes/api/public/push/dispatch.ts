import { createFileRoute } from "@tanstack/react-router";

// Called by the database scheduler. It only delivers notices already queued for patients and returns no data.
export const Route = createFileRoute("/api/public/push/dispatch")({
  server: {
    handlers: {
      POST: async () => {
        const { dispatchPendingPushes } = await import("@/lib/web-push.server");
        const r = await dispatchPendingPushes();
        return Response.json({ ok: true, sent: r.sent });
      },
    },
  },
});
