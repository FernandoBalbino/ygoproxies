import type { NextConfig } from "next";

const FONT_DIR = "./public/assets/ygocarder/asset/font";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Public read-only API: other sites (the "Qual deck combina com você?" print button)
  // fetch cards and HD images from here and build the PDF in the browser.
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, OPTIONS" },
        ],
      },
    ];
  },
  outputFileTracingIncludes: {
    // Frames, icons and the fonts the card renderer reads from disk.
    "/api/card-image": [
      "./public/assets/ygocarder/asset/image/**/*",
      // HD frames of the generated cards (kooriookami layers upscaled with Real-ESRGAN).
      "./public/assets/hq/**/*",
      `${FONT_DIR}/MatrixRegularSmallCaps.ttf`,
      `${FONT_DIR}/Matrix Book.ttf`,
      `${FONT_DIR}/StoneSerif-Italic.otf`,
      `${FONT_DIR}/StoneSerifBoldSmallCaps.ttf`,
      `${FONT_DIR}/MatrixBoldSmallCaps.ttf`,
    ],
  },
};

export default nextConfig;
