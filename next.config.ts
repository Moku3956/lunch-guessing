import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // モデルファイルは fs で実行時に読むため、ビルドの成果物に明示的に含める。
  outputFileTracingIncludes: {
    "/api/game/step": ["./src/data/model.json"],
  },
};

export default nextConfig;
