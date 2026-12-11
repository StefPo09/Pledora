import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

// Optimistic UX routing only. The backend authorizes every API call; nothing here is a security boundary.
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ["/dashboard/:path*", "/login", "/register"],
};
