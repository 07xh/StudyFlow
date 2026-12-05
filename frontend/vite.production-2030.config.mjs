import {defineConfig} from "vite";
import {resolve} from "node:path";
export default defineConfig({
  build:{outDir:"dist",emptyOutDir:true,rollupOptions:{input:{production:resolve(process.cwd(),"production-2030.html")}}}
});
