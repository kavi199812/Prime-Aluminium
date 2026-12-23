import type { NextConfig } from "next";

/**
 * Static export build (`frontend/out/`) so the entire Prime Aluminium monorepo
 * deploys cleanly on a single Hostinger hPanel `public_html` alongside Laravel 11
 * (`/api/*` & `/sanctum/*` -> Laravel PHP; `/` -> `frontend/out/`).
 * Security headers are enforced in root `.htaccess` (Hostinger) & `deploy/nginx.conf` (VPS).
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
