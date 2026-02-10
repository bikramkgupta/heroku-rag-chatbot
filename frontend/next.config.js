/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  // Remove heroku-ai-provider transpile since we replaced it with openai
  // transpilePackages: ["heroku-ai-provider"],
};

module.exports = nextConfig;