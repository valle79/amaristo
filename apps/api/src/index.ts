import "dotenv/config";
import express from "express";
import cors from "cors";
import fs from "node:fs";
import { whatsappRouter } from "./routes/whatsapp.js";
import { alertsRouter } from "./routes/alerts.js";
import { getDocumentPath } from "./services/pdf.js";

export function createApp() {
  const app = express();
  app.use(cors({ origin: true }));
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    const { token, phoneNumberId, adminNumber } = getWhatsAppConfigForHealth();
    res.json({
      ok: true,
      service: "amaristo-api",
      whatsappConfigured: Boolean(token && phoneNumberId),
      adminConfigured: Boolean(adminNumber),
    });
  });

  app.get("/api/documents/:id", (req, res) => {
    const p = getDocumentPath(req.params.id);
    if (!p) return res.sendStatus(404);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Cache-Control", "private, max-age=3600");
    fs.createReadStream(p).pipe(res);
  });

  app.use("/api/whatsapp", whatsappRouter);
  app.use("/api/alerts", alertsRouter);
  return app;
}

function getWhatsAppConfigForHealth() {
  return {
    token: process.env.WHATSAPP_TOKEN ?? "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
    adminNumber: process.env.ADMIN_WHATSAPP_NUMBER ?? "",
  };
}

const isDirectRun = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("src/index.ts") ||
  process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("dist/index.js");
if (isDirectRun) {
  const app = createApp();
  const port = Number(process.env.PORT ?? 8787);
  app.listen(port, () => console.log(`[amaristo-api] listening on http://localhost:${port}`));
}
