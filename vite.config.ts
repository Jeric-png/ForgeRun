import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { adaptApiPlugin } from "./server/adaptApi";
import { generateAssetsPlugin } from "./server/generateAssets";
import { calibrateApiPlugin } from "./server/calibrateApi";
import { sessionExportApiPlugin } from "./server/sessionExportApi";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [
      react(),
      adaptApiPlugin({
        OPENAI_API_KEY: env.OPENAI_API_KEY,
        GEMINI_API_KEY: env.GEMINI_API_KEY,
        ADAPTION_LABS_PROVIDER: env.ADAPTION_LABS_PROVIDER,
        ADAPTION_API_KEY: env.ADAPTION_API_KEY,
      }),
      generateAssetsPlugin(
        { OPENAI_API_KEY: env.OPENAI_API_KEY },
        process.cwd() + "/public"
      ),
      calibrateApiPlugin({
        OPENAI_API_KEY: env.OPENAI_API_KEY,
        GEMINI_API_KEY: env.GEMINI_API_KEY,
      }),
      sessionExportApiPlugin({
        ADAPTION_API_KEY: env.ADAPTION_API_KEY,
      }),
    ],
    server: {
      port: 5180,
      strictPort: true,
    },
  };
});
