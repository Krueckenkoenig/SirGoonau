import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Falls du auf GitHub Pages deployst (Unterverzeichnis), hier den Repo-Namen
  // eintragen, z. B. base: "/corps-planer/". Bei Vercel/Netlify so lassen:
  base: "/",
});
