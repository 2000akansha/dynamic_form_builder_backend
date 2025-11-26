import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import http from "http";
import https from "https";
import fs from "fs";
import path from "path";
import app from "./app.js";
import { fileURLToPath } from "url";
import { dbConnection } from "./src/database/dbConnection.js";
import { errorMiddleware } from "./src/middleware/error.js";
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HTTPS_PORT = process.env.HTTPS_PORT;
const HTTP_PORT = process.env.HTTP_PORT;

const IS_SSL = process.env.IS_SSL;

const httpServer = http.createServer(app);
let httpsServer;

const startServers = async () => {
  try {
    await dbConnection();

    if (IS_SSL) {
      try {
        const privateKey = fs.readFileSync(process.env.SSL_SERVER_KEY, "utf8");
        const certificate = fs.readFileSync(
          process.env.SSL_SERVER_CERT,
          "utf8"
        );
        const credentials = { key: privateKey, cert: certificate };

        httpsServer = https.createServer(credentials, app);
        httpsServer.listen(HTTPS_PORT, () => {});

        httpsServer.on("error", (err) => {
          if (err.code === "EADDRINUSE") {
            httpServer.listen(HTTP_PORT, () => {});
          } else {
            process.exit(1);
          }
        });
      } catch (sslError) {
        httpServer.listen(HTTP_PORT, () => {});
      }
    } else {
      httpServer.listen(HTTP_PORT, () => {});
    }
  } catch (dbError) {
    process.exit(1);
  }
};

startServers();
