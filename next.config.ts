import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Phones on the same Wi-Fi open the dev server via the laptop's LAN IP. Next blocks dev assets
// from other origins by default, which silently broke uploads from phones during testing.
const lanHosts = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i && i.family === "IPv4" && !i.internal)
  .map((i) => i!.address);

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: [...lanHosts, "*.local"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
