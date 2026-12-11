import { cookies } from "next/headers";
import { sessionCookie } from "./auth";

// Only decides what to show. The API checks permissions on every request.
export async function isStaff() {
  return (await cookies()).get(sessionCookie)?.value.split(".").length === 4;
}
