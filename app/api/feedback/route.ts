import { isAuthorizedCronCaller } from "@/lib/internal-api";
import { isFeedbackSignal, recordFeedback } from "@/lib/feedback";

// Requires the CRON_SECRET bearer token — see lib/internal-api.ts. The browser
// never calls this directly; app/archive/actions.ts resolves the session and
// attaches the secret on the app's behalf.
export async function POST(request: Request) {
  if (!isAuthorizedCronCaller(request)) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const userId = typeof body.userId === "string" ? body.userId : null;
  const digestItemId = typeof body.digestItemId === "string" ? body.digestItemId : null;
  const signal: unknown = body.signal;

  if (!userId || !digestItemId || !isFeedbackSignal(signal)) {
    return Response.json(
      { success: false, error: "userId, digestItemId, and a valid signal are required" },
      { status: 400 }
    );
  }

  const result = await recordFeedback(userId, digestItemId, signal);
  if (!result.ok) {
    return Response.json({ success: false, error: "Unknown digest item" }, { status: 404 });
  }
  return Response.json({ success: true, id: result.id });
}
