const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const data = require("./data.json");
const IMAGES_DIR = path.join(__dirname, "..", "src", "assets", "images");

const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp"]);

function extOf(url) {
  return (url.split(".").pop() || "").toLowerCase().split("?")[0];
}

function download(url, destPath, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https") ? https : http;
    const req = client.get(url, { headers: { "User-Agent": "Mozilla/5.0 (migration script)" } }, (res) => {
      if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && redirectsLeft > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).toString();
        resolve(download(nextUrl, destPath, redirectsLeft - 1));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        return;
      }
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const fileStream = fs.createWriteStream(destPath);
      res.pipe(fileStream);
      fileStream.on("finish", () => fileStream.close(() => resolve()));
      fileStream.on("error", reject);
    });
    req.on("error", reject);
    req.setTimeout(30000, () => req.destroy(new Error(`Timeout fetching ${url}`)));
  });
}

async function run() {
  const attachments = Object.values(data.attachments).filter((a) => {
    if (!/tararuask\.com\/wp-content\/uploads/.test(a.url)) return false;
    return IMAGE_EXT.has(extOf(a.url));
  });

  console.log(`Downloading ${attachments.length} images...`);

  const CONCURRENCY = 8;
  let idx = 0;
  let ok = 0;
  let failed = [];

  async function worker() {
    while (idx < attachments.length) {
      const a = attachments[idx++];
      const relPath = a.attachedFile || a.url.split("/wp-content/uploads/")[1].split("?")[0];
      const destPath = path.join(IMAGES_DIR, relPath);
      if (fs.existsSync(destPath) && fs.statSync(destPath).size > 0) {
        ok++;
        continue;
      }
      try {
        await download(a.url, destPath);
        ok++;
        if (ok % 50 === 0) console.log(`  ${ok}/${attachments.length}`);
      } catch (err) {
        failed.push({ id: a.id, url: a.url, error: err.message });
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  console.log(`Done. Success: ${ok}, Failed: ${failed.length}`);
  if (failed.length) {
    fs.writeFileSync(path.join(__dirname, "failed-downloads.json"), JSON.stringify(failed, null, 2));
    console.log("Failed downloads written to scripts/failed-downloads.json");
  }
}

run();
