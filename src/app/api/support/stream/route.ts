import { NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { supportBus, type SupportRealtimeEvent } from "@/lib/support-bus";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const scope = request.nextUrl.searchParams.get("scope") || "student";
  if (scope === "admin" && user.role !== "admin") {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const isAdminStream = scope === "admin" && user.role === "admin";
  const encoder = new TextEncoder();

  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const sendRaw = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup?.();
        }
      };

      sendRaw(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

      const onEvent = (event: SupportRealtimeEvent) => {
        if (!isAdminStream && event.userId !== user.id) return;
        sendRaw(`data: ${JSON.stringify(event)}\n\n`);
      };

      const heartbeat = setInterval(() => {
        sendRaw(": keepalive\n\n");
      }, 25000);

      supportBus.on("support:event", onEvent);

      cleanup = () => {
        clearInterval(heartbeat);
        supportBus.off("support:event", onEvent);
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
        try {
          controller.close();
        } catch {
          // stream already closed
        }
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
