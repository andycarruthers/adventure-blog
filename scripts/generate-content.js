const fs = require("fs");
const path = require("path");
const autop = require("wordpress-autop");

const data = require("./data.json");

const POSTS_DIR = path.join(__dirname, "..", "src", "posts");
const PAGES_DIR = path.join(__dirname, "..", "src", "pages");
fs.mkdirSync(POSTS_DIR, { recursive: true });
fs.mkdirSync(PAGES_DIR, { recursive: true });

const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp"]);
const SELF_HOST_RE = /https?:\/\/tararuask\.com\/wp-content\/uploads\/([^\s"'<>)]+)/gi;

function decodeEntities(str) {
  return str
    .replace(/&amp;amp;/g, "&")
    .replace(/&amp;/g, "&")
    .replace(/&#8217;/g, "’")
    .replace(/&#8216;/g, "‘")
    .replace(/&#8220;/g, "“")
    .replace(/&#8221;/g, "”")
    .replace(/&#8211;/g, "–")
    .replace(/&#8212;/g, "—");
}

function youtubeIdFromUrl(url) {
  const m = decodeEntities(url).match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{6,})/);
  return m ? m[1] : null;
}

function attachmentLocalPath(attachment) {
  if (!attachment) return null;
  const ext = (attachment.url.split(".").pop() || "").toLowerCase().split("?")[0];
  if (!IMAGE_EXT.has(ext)) return null;
  if (!/tararuask\.com\/wp-content\/uploads/.test(attachment.url)) return null;
  const rel = (attachment.attachedFile || attachment.url.split("/wp-content/uploads/")[1].split("?")[0]).replace(/\\/g, "/");
  return "/assets/images/" + rel;
}

function rewriteImages(html) {
  return html.replace(SELF_HOST_RE, (match, rel) => {
    const clean = rel.split("?")[0].split("#")[0];
    return "/assets/images/" + clean;
  });
}

function rewriteGallery(html) {
  return html.replace(/\[gallery ids="([\d,]+)"[^\]]*\]/g, (match, ids) => {
    const imgs = ids
      .split(",")
      .map((id) => data.attachments[id.trim()])
      .map(attachmentLocalPath)
      .filter(Boolean)
      .map((src) => `<img src="${src}" alt="" loading="lazy">`)
      .join("");
    return `<div class="gallery">${imgs}</div>`;
  });
}

function rewriteVideoShortcode(html) {
  return html.replace(/\[video[^\]]*\ssrc="([^"]+)"[^\]]*\]/g, (match, src) => {
    const url = decodeEntities(src);
    return `<div class="video-embed"><video controls src="${url}"></video></div>`;
  });
}

function rewriteWpVideoShortcode(html) {
  return html.replace(/\[wpvideo\s+([a-zA-Z0-9]+)[^\]]*\]/g, (match, guid) => {
    return `<div class="video-embed"><iframe src="https://videopress.com/embed/${guid}" frameborder="0" allowfullscreen></iframe></div>`;
  });
}

function rewriteYoutubeShortcode(html) {
  return html.replace(/\[youtube\s+([^\]]+)\]/g, (match, inner) => {
    const urlPart = inner.split(/\s+/)[0];
    const id = youtubeIdFromUrl(urlPart);
    if (!id) return match;
    return `<div class="video-embed"><iframe src="https://www.youtube.com/embed/${id}" frameborder="0" allowfullscreen></iframe></div>`;
  });
}

function rewriteEmbedShortcode(html) {
  return html.replace(/\[embed\]([\s\S]*?)\[\/embed\]/g, (match, url) => {
    const clean = decodeEntities(url.trim());
    const id = youtubeIdFromUrl(clean);
    if (id) {
      return `<div class="video-embed"><iframe src="https://www.youtube.com/embed/${id}" frameborder="0" allowfullscreen></iframe></div>`;
    }
    return `<p><a href="${clean}">${clean}</a></p>`;
  });
}

function processContent(html) {
  let out = html;
  out = rewriteGallery(out);
  out = rewriteVideoShortcode(out);
  out = rewriteWpVideoShortcode(out);
  out = rewriteYoutubeShortcode(out);
  out = rewriteEmbedShortcode(out);
  out = rewriteImages(out);
  out = autop(out);
  return out;
}

function permalinkFromLink(link) {
  try {
    const u = new URL(link);
    let p = u.pathname;
    if (!p.endsWith("/")) p += "/";
    return p;
  } catch (e) {
    return null;
  }
}

function yamlString(value) {
  return JSON.stringify(value);
}

function buildFrontMatter(fields) {
  const lines = ["---"];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      lines.push(`${key}: ${JSON.stringify(value)}`);
    } else {
      lines.push(`${key}: ${yamlString(value)}`);
    }
  }
  lines.push("templateEngineOverride: false");
  lines.push("---");
  return lines.join("\n");
}

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

let postCount = 0;
for (const post of data.posts) {
  const permalink = permalinkFromLink(post.link) || `/${post.postDateGmt.slice(0, 10).replace(/-/g, "/")}/${post.postName}/`;
  const thumb = post.thumbnailId ? attachmentLocalPath(data.attachments[post.thumbnailId]) : null;
  const content = processContent(post.content);

  const frontMatter = buildFrontMatter({
    title: post.title,
    date: post.postDateGmt.replace(" ", "T") + ".000Z",
    permalink,
    categories: post.categories,
    tags: post.tags,
    image: thumb || undefined,
    layout: "post.njk",
  });

  const slug = post.postName || slugify(post.title) || `post-${post.postId}`;
  const filePath = path.join(POSTS_DIR, `${slug}.html`);
  fs.writeFileSync(filePath, `${frontMatter}\n${content}\n`);
  postCount++;
}

let pageCount = 0;
for (const pg of data.pages) {
  let permalink = permalinkFromLink(pg.link) || `/${pg.postName}/`;
  if (permalink === "/") permalink = `/${pg.postName}/`;
  const content = processContent(pg.content);

  const frontMatter = buildFrontMatter({
    title: pg.title,
    permalink,
    layout: "page.njk",
  });

  const slug = pg.postName || slugify(pg.title) || `page-${pg.postId}`;
  const filePath = path.join(PAGES_DIR, `${slug}.html`);
  fs.writeFileSync(filePath, `${frontMatter}\n${content}\n`);
  pageCount++;
}

console.log(`Generated ${postCount} posts and ${pageCount} pages.`);
