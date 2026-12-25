import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ["react", "react-dom"] },
  server: { host: true, port: 5176, strictPort: true, allowedHosts: true, proxy: { "/api": { target: process.env.API_PROXY_TARGET || "https://37.152.188.177", changeOrigin: true } } },
});
