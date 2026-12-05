import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 試用のときに、スマホで確かめるための一時公開(Cloudflare のトンネル)から開けるようにする
  allowedDevOrigins: ["127.0.0.1", "*.trycloudflare.com"],
};

export default nextConfig;
