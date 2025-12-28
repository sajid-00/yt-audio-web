import express from "express";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static("public"));

let currentProcess = null;
let wasCancelled = false;

const DOWNLOAD_DIR = path.join(process.cwd(), "downloads");
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR);

app.post("/download", (req, res) => {
  const { url, type, format } = req.body;

  if (currentProcess) {
    return res.status(400).send("Another download is running\n");
  }

  wasCancelled = false;

  const outputTemplate = path.join(DOWNLOAD_DIR, "%(title)s.%(ext)s");

  let args;

  if (type === "audio") {
    args = [
      "-x",
      "--audio-format", format,
      "--newline",
      "--progress",
      "-o", outputTemplate,
      url
    ];
  } else {
    args = [
      "-f",
      "bestvideo[height<=2160]+bestaudio/best[height<=2160]",
      "--merge-output-format", format,
      "--newline",
      "--progress",
      "-o", outputTemplate,
      url
    ];
  }

  currentProcess = spawn("yt-dlp", args);
  res.setHeader("Content-Type", "text/plain");

  currentProcess.stdout.on("data", data => {
    res.write(data.toString());
  });

  currentProcess.stderr.on("data", data => {
    res.write(data.toString());
  });

  currentProcess.on("close", () => {
    if (!wasCancelled) {
      res.write("\nDownload finished\n");
    }
    res.end();
    currentProcess = null;
    wasCancelled = false;
  });
});

app.post("/cancel", (req, res) => {
  if (!currentProcess) {
    return res.status(400).send("No active download\n");
  }

  wasCancelled = true;
  currentProcess.kill("SIGKILL");
  currentProcess = null;

  fs.readdir(DOWNLOAD_DIR, (_, files) => {
    files.forEach(file => {
      if (
        file.endsWith(".part") ||
        file.endsWith(".mp4") ||
        file.endsWith(".mp3") ||
        file.endsWith(".m4a") ||
        file.endsWith(".webm")
      ) {
        fs.unlink(path.join(DOWNLOAD_DIR, file), () => {});
      }
    });
  });

  res.send("Download cancelled and files deleted\n");
});

app.listen(PORT, () => {
  console.log(`Server running → http://localhost:${PORT}`);
});
