import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Hide the floating Next.js badge: it covers the bottom navigation on phones
  devIndicators: false,
  // The peptide calculator was removed: old links and bookmarks land on the tools page
  async redirects() {
    return [
      { source: "/:locale(fr|en|es|pt|ru|zh-CN|ar)/tools/peptide-calculator", destination: "/:locale/tools", permanent: true },
      { source: "/tools/peptide-calculator", destination: "/tools", permanent: true },
    ];
  },
  // Lets phones and other devices on the local network use the dev server (http://<PC address>:3000)
  allowedDevOrigins: ["192.168.1.22", "192.168.*.*", "10.*.*.*", "*.local"],
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "cdn.jsdelivr.net" },
      { protocol: "https", hostname: "img.youtube.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "http", hostname: "192.168.1.12" },
      { protocol: "http", hostname: "localhost" },
      { protocol: "https", hostname: "www.facebook.com" },
      { protocol: "https", hostname: "api.dicebear.com" },
      { protocol: "https", hostname: "**.vercel.app" },
      // Media added by the administrator (GIF, photos) can live on any HTTPS host, e.g. media.saha-fit.com
      { protocol: "https", hostname: "**" },
    ],
  },
};

export default nextConfig;
