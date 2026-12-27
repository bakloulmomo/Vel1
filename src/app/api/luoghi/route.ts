import { api } from "@/lib/api";
import { cercaLuoghi } from "@/lib/luoghi";
export const GET = api(["ADMIN", "TRAFFICO"], async ({ req }) => cercaLuoghi(new URL(req.url).searchParams.get("q")?.slice(0, 60) ?? ""));
