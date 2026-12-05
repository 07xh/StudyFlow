import {defineConfig} from "vite";
import {resolve} from "node:path";
export default defineConfig({
  build:{outDir:"dist-prototype-2030",emptyOutDir:true,rollupOptions:{input:{prototype:resolve(process.cwd(),"prototype-2030.html"),directory:resolve(process.cwd(),"directory-2030.html"),live:resolve(process.cwd(),"live-2030.html"),production:resolve(process.cwd(),"production-2030.html")}}}
});