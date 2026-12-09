// Build a static site. The only published setting is the school web app's sign-in URL.
import { cp, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "dist");
const schoolAppUrl = (process.env.SCHOOL_APP_URL || "").trim();
if (schoolAppUrl) {
  const url = new URL(schoolAppUrl);
  if (url.origin !== "https://script.google.com" || url.username || url.password ||
      !/\/s\/[\w-]+\/exec$/.test(url.pathname) || url.search || url.hash) {
    throw new Error("SCHOOL_APP_URL must be the Google Apps Script Web app URL ending in /exec.");
  }
}
await mkdir(output, { recursive:true });
await cp(path.join(root, "web"), output, { recursive:true });
await writeFile(path.join(output, "config.json"), JSON.stringify({schoolAppUrl}));
console.log("Built the student site in dist/." + (schoolAppUrl ? "" : " Add SCHOOL_APP_URL in Vercel and redeploy to enable sign-in."));
