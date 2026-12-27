import { api } from "@/lib/api";
import { viaggiAutista } from "@/lib/repo/viaggi";
export const GET = api(["AUTISTA"], ({ db, ctx }) => viaggiAutista(db, ctx));
