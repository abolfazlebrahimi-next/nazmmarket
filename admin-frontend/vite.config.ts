import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL(".", import.meta.url)), "");
  const php = (
    env.VITE_WAITLIST_API_BASE_URL?.trim() || "https://nazarabadshop.ir/api"
  ).replace(/\/+$/, "");
  return {
    plugins: [react()],
    server: {
      host: true,
      port: 5176,
      strictPort: true,
      allowedHosts: true,
      proxy: {
        // Keep PHP waitlist credentials/tokens isolated from the Node API.
        "/waitlist-api": {
          target: php.startsWith("http") ? php : "https://nazarabadshop.ir/api",
          changeOrigin: true,
          secure: true,
          followRedirects: false,
          proxyTimeout: 15000,
          timeout: 20000,
          rewrite: (path) => path.replace(/^\/waitlist-api(?=\/|$)/, ""),
          configure(proxy) {
            // PHP auth is bearer-based. Do not leak local cookies/origin or
            // install upstream cookies on the admin origin.
            proxy.on("proxyReq", (req) => {
              req.removeHeader("origin");
              req.removeHeader("referer");
              req.removeHeader("cookie");
            });
            proxy.on("proxyRes", (res) => {
              delete res.headers["set-cookie"];
            });
            proxy.on("error", (_error, _req, res) => {
              if ("writeHead" in res && !res.headersSent) {
                res.writeHead(502, {
                  "Content-Type": "application/json; charset=utf-8",
                });
                res.end(
                  JSON.stringify({
                    success: false,
                    error: {
                      code: "waitlist_upstream_unavailable",
                      message:
                        "پراکسی پنل به هاست PHP دسترسی ندارد. آدرس VITE_WAITLIST_API_BASE_URL، اتصال شبکه و گواهی HTTPS هاست را بررسی کنید؛ این خطا مربوط به رمز ورود نیست.",
                    },
                  }),
                );
              }
            });
          },
        },
        "/api": {
          target: env.API_PROXY_TARGET || "http://127.0.0.1:4000",
          changeOrigin: true,
        },
      },
    },
  };
});
