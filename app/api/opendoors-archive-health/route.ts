// Publik hälsa för arkiveringen av Open Doors-jobb till arkivdisken (UptimeRobot). 200 om senaste lyckade
// arkiveringskörning är yngre än 27 h och arkivdisken är monterad med skrivbar arkivmapp, annars 503. Inga detaljer ut.
// Statusfilen skrivs av backend/opendoors_local_cleanup.py --apply (launchd studio.saltwaves.opendoors-local-cleanup, 05:30).
import { accessSync, constants, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const noStore = { "Cache-Control": "no-store, max-age=0" };
const MAX_AGE_S = 27 * 3600;

const statusFile = () => process.env.OPENDOORS_ARCHIVE_STATUS_FILE || `${homedir()}/opendoors-test/.opendoors-archive-last.json`;
const archiveDir = () => process.env.OPENDOORS_ARCHIVE_ROOT || "/Volumes/Skywalker/MacMini-offload/opendoors-jobs";

function mounted(dir: string) {
  const parts = dir.split("/").filter(Boolean);
  if (parts[0] !== "Volumes" || parts.length < 2) return true; // bara /Volumes/<disk> kräver monteringskoll
  const vol = `/Volumes/${parts[1]}`;
  return statSync(/*turbopackIgnore: true*/ vol).dev !== statSync("/Volumes").dev; // avmonterad: samma enhet som /Volumes (eller saknas → kastar)
}

export async function GET() {
  try {
    const st = JSON.parse(readFileSync(/*turbopackIgnore: true*/ statusFile(), "utf8")) as { last_ok_ts?: unknown };
    const last = Number(st.last_ok_ts);
    const dir = archiveDir();
    const fresh = Number.isFinite(last) && Date.now() / 1000 - last < MAX_AGE_S;
    if (!fresh || !mounted(dir) || !statSync(/*turbopackIgnore: true*/ dir).isDirectory()) throw new Error("down");
    accessSync(/*turbopackIgnore: true*/ dir, constants.W_OK);
    return Response.json({ ok: true }, { headers: noStore });
  } catch { return Response.json({ ok: false }, { status: 503, headers: noStore }); }
}
