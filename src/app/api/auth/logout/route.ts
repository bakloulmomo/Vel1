import { cookies } from "next/headers";
import { getDb } from "@/db";
import { rispondi, verificaOrigine } from "@/lib/api";
import { COOKIE } from "@/lib/auth";
import { esci } from "@/lib/auth/sessione";

export const POST = (req: Request) => rispondi(async () => {
  verificaOrigine(req);
  const c = await cookies();
  const token = c.get(COOKIE)?.value;
  if (token) await esci(await getDb(), token);
  c.delete(COOKIE);
});
