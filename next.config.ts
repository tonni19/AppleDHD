import type { NextConfig } from "next";

/**
 * The website has one small thing to do on a server: the errand to Google when
 * somebody signs in to have the same planner on several devices. Everywhere else
 * (the packaged app, a copy on a disk) it is plain files and has no syncing.
 */
const server = Boolean(process.env.VERCEL || process.env.DHD_SERVER);

const nextConfig: NextConfig = {
  // The packaged iOS/Android app loads these files from the device, so every route
  // has to be a plain static asset — no server at runtime.
  output: server ? undefined : "export",

  // The routes for signing in end in `.server.ts`, and are only looked at where there is a server.
  pageExtensions: server ? ["tsx", "ts", "server.ts"] : ["tsx", "ts"],

  env: {
    SYNC: server && process.env.GOOGLE_CLIENT_ID ? "yes" : "",
    // Tests bring a Google of their own.
    DRIVE: (!process.env.VERCEL && process.env.DHD_GOOGLE) || "https://www.googleapis.com",
  },

  images: {
    // There is no image optimiser in a static export.
    unoptimized: true,
  },

  // Emit `/x/index.html` rather than `/x.html`, which is what a webview's file
  // server resolves correctly.
  trailingSlash: true,
};

export default nextConfig;
