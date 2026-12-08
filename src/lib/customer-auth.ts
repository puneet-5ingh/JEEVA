import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

export const CUSTOMER_COOKIE = "jeeva_customer_session";
export const CUSTOMER_SESSION_DAYS = 30;
export const hashCustomerToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const createCustomerToken = () => randomBytes(32).toString("base64url");

export async function getCustomerSession() {
  const store = await cookies();
  const token = store.get(CUSTOMER_COOKIE)?.value;
  if (!token || token.length > 200) return null;
  const session = await db.session.findUnique({
    where: { sessionToken: hashCustomerToken(token) },
    include: { user: { select: { id: true, email: true, name: true, phone: true, role: true, isActive: true } } },
  });
  if (!session) return null;
  if (session.expires <= new Date() || !session.user.isActive || session.user.role !== "CUSTOMER") {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  return { id: session.user.id, email: session.user.email, name: session.user.name, phone: session.user.phone };
}
