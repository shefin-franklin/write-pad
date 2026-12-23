import { loadEnv } from "vite";

export default ({ mode }) => {
  const { PORT } = loadEnv(mode, process.cwd(), "PORT");
  return {
    server: { proxy: { "/api": `http://127.0.0.1:${PORT || 4000}` } },
  };
};
