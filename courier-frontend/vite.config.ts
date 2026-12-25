import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react()],
    // shared/* lives outside this app: hooks and renderer must share one React.
    resolve: { dedupe: ["react", "react-dom"] },
    server: {
      host: true,
      port: 5175,
      strictPort: true,
      allowedHosts: true,
      proxy: {
        "/api": {
          target:
            process.env.API_PROXY_TARGET ||
            env.API_PROXY_TARGET ||
            "http://127.0.0.1:4000",
          changeOrigin: true,
        },
      },
    },
  };
});
