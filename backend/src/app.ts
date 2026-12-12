import express, { Application } from "express";
import cors from "cors";
import matches from "./matches.js";

const allowedOrigins = [
  "http://localhost:5173", // Local frontend development
  "https://danieldyn.github.io"
];

/**
 * Builds the Express app with CORS, JSON parsing, and the /matches router.
 * Does not start listening, so tests can use the app without opening a port.
 */
export function createApp(): Application {
  const app: Application = express();

  app.use(cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps) or part of the allowed list
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true
  }));
  app.use(express.json());

  // Endpoints
  app.use("/matches", matches);

  return app;
}

export default createApp;
