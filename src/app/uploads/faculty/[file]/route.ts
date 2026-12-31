import { readFile } from "node:fs/promises";
import path from "node:path";
import { PHOTO_TYPES } from "@/lib/photos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Next.js only serves public files that existed when the server started, so
 * photos uploaded since then are served from here. */
export async function GET(_request: Request, { params }: { params: { file: string } }) {
  const type = PHOTO_TYPES[path.extname(params.file).toLowerCase()];
  if (!type || !/^[\w-]+\.\w+$/.test(params.file)) return new Response("Not found", { status: 404 });
  try {
    const photo = await readFile(path.join(process.cwd(), "public", "uploads", "faculty", params.file));
    return new Response(new Uint8Array(photo), { headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
