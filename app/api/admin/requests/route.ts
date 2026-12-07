import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";

export async function GET(request: Request) {
  const authResult = await requireAdminRequest(request);
  if (!authResult.ok) {
    return authResult.response;
  }

  const { client } = authResult.ctx;

  const { data, error } = await client
    .from("subscription_requests")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (data ?? []).slice().sort((a, b) => {
    if (a.status === "pending" && b.status !== "pending") return -1;
    if (a.status !== "pending" && b.status === "pending") return 1;
    return (
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  });

  return NextResponse.json({ requests: rows });
}
