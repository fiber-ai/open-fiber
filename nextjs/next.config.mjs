/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@fiberai/sdk"],
  async headers() {
    return [
      {
        // HSTS for HTTPS deployments (pentest PF-62 / FIB-23423): after the
        // first HTTPS visit the browser refuses to downgrade to plain HTTP
        // for a year. Browsers ignore this header when it arrives over
        // plain HTTP, so HTTP-only localhost runs are unaffected.
        // includeSubDomains is deliberately left out — an operator may serve
        // other subdomains of their host over HTTP.
        source: "/:path*",
        headers: [{ key: "Strict-Transport-Security", value: "max-age=31536000" }],
      },
    ];
  },
};

export default nextConfig;
