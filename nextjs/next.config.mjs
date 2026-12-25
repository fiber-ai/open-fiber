/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@fiberai/sdk"],
  async headers() {
    // Production only: over local HTTPS (next dev --experimental-https) the
    // browser would remember this for localhost and break other plain-HTTP
    // projects there.
    if (process.env.NODE_ENV !== "production") return [];
    return [
      {
        // HSTS for HTTPS deployments (pentest PF-62 / FIB-23423): after the
        // first HTTPS visit the browser refuses to downgrade to plain HTTP
        // for two years. Browsers ignore this header when it arrives over
        // plain HTTP, so HTTP-only localhost runs are unaffected.
        // includeSubDomains is deliberately left out — an operator may serve
        // other subdomains of their host over HTTP.
        source: "/:path*",
        headers: [{ key: "Strict-Transport-Security", value: "max-age=63072000" }],
      },
    ];
  },
};

export default nextConfig;
