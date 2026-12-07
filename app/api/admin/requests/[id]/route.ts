import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";

interface ActionBody {
  action?: "approve" | "reject";
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAdminRequest(request);
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "Missing request ID" }, { status: 400 });
  }

  let body: ActionBody;
  try {
    body = (await request.json()) as ActionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.action !== "approve" && body.action !== "reject") {
    return NextResponse.json(
      { error: "Invalid action. Expected 'approve' or 'reject'." },
      { status: 400 }
    );
  }

  const { client } = authResult.ctx;

  const { data: reqRow, error: fetchError } = await client
    .from("subscription_requests")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchError || !reqRow) {
    return NextResponse.json(
      { error: fetchError?.message ?? "Subscription request not found." },
      { status: 404 }
    );
  }

  const nowIso = new Date().toISOString();

  if (body.action === "reject") {
    const { data: updatedReq, error: updateReqError } = await client
      .from("subscription_requests")
      .update({
        status: "rejected",
        reviewed_at: nowIso,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (updateReqError) {
      return NextResponse.json(
        { error: updateReqError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ request: updatedReq });
  }

  // Approve: grant 30 days on the requested plan (starter | pro)
  const expiresAtIso = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  const { error: upsertSubError } = await client
    .from("organizer_subscriptions")
    .upsert(
      {
        user_id: reqRow.user_id,
        plan: reqRow.requested_plan,
        expires_at: expiresAtIso,
        updated_at: nowIso,
      },
      { onConflict: "user_id" }
    );

  if (upsertSubError) {
    return NextResponse.json(
      { error: upsertSubError.message },
      { status: 500 }
    );
  }

  // If upgrading to Scrims Pro, unlock existing lobbies for this organizer too
  if (reqRow.requested_plan === "pro") {
    await client
      .from("tournaments")
      .update({ is_pro: true })
      .eq("organizer_id", reqRow.user_id);
  }

  const { data: approvedReq, error: approveReqError } = await client
    .from("subscription_requests")
    .update({
      status: "approved",
      reviewed_at: nowIso,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (approveReqError) {
    return NextResponse.json(
      { error: approveReqError.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    request: approvedReq,
    expires_at: expiresAtIso,
  });
}
