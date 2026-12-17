import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ["react", "react-dom"] },
  server: { host: true, port: 5176, strictPort: true, allowedHosts: true, proxy: { "/api": { target: process.env.API_PROXY_TARGET || "http://127.0.0.1:4000", changeOrigin: true } } },
});
