import type { NextConfig } from "next";

const FONT_DIR = "./public/assets/ygocarder/asset/font";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    // Frames, icons and the fonts the card renderer reads from disk.
    "/api/card-image": [
      "./public/assets/ygocarder/asset/image/**/*",
      `${FONT_DIR}/MatrixRegularSmallCaps.ttf`,
      `${FONT_DIR}/Matrix Book.ttf`,
      `${FONT_DIR}/StoneSerif-Italic.otf`,
      `${FONT_DIR}/StoneSerifBoldSmallCaps.ttf`,
      `${FONT_DIR}/MatrixBoldSmallCaps.ttf`,
    ],
  },
};

export default nextConfig;
