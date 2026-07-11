const fs = require("fs");
const path = require("path");
const { XMLParser } = require("fast-xml-parser");

const XML_PATH = "C:\\Users\\andyc\\Downloads\\mountainadventures.WordPress.2026-07-10.xml";
const OUT_PATH = path.join(__dirname, "data.json");

const xml = fs.readFileSync(XML_PATH, "utf8");

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  cdataPropName: "__cdata",
  parseTagValue: false,
  trimValues: true,
  isArray: (name) => ["item", "category", "wp:postmeta", "wp:comment"].includes(name),
});

const doc = parser.parse(xml);
const items = doc.rss.channel.item || [];

function text(node) {
  if (node == null) return "";
  if (typeof node === "string") return node;
  if (typeof node === "object" && "__cdata" in node) return node.__cdata;
  return String(node);
}

function metaValue(item, key) {
  const metas = item["wp:postmeta"] || [];
  const found = metas.find((m) => text(m["wp:meta_key"]) === key);
  return found ? text(found["wp:meta_value"]) : null;
}

const attachments = {};
const posts = [];
const pages = [];

for (const item of items) {
  const postType = text(item["wp:post_type"]);
  const status = text(item["wp:status"]);
  const postId = text(item["wp:post_id"]);

  if (postType === "attachment") {
    attachments[postId] = {
      id: postId,
      url: text(item["wp:attachment_url"]),
      attachedFile: metaValue(item, "_wp_attached_file"),
      title: text(item.title),
    };
    continue;
  }

  if (status !== "publish") continue;

  const categories = [];
  const tags = [];
  for (const cat of item.category || []) {
    const domain = cat["@_domain"];
    const name = text(cat);
    if (domain === "category") categories.push(name);
    else if (domain === "post_tag") tags.push(name);
  }

  const record = {
    postId,
    title: text(item.title),
    link: text(item.link),
    postName: text(item["wp:post_name"]),
    postDateGmt: text(item["wp:post_date_gmt"]),
    content: text(item["content:encoded"]),
    categories,
    tags,
    thumbnailId: metaValue(item, "_thumbnail_id"),
    postParent: text(item["wp:post_parent"]),
    menuOrder: text(item["wp:menu_order"]),
  };

  if (postType === "post") posts.push(record);
  else if (postType === "page") pages.push(record);
}

fs.writeFileSync(
  OUT_PATH,
  JSON.stringify({ attachments, posts, pages }, null, 2)
);

console.log("Attachments:", Object.keys(attachments).length);
console.log("Published posts:", posts.length);
console.log("Published pages:", pages.length);
console.log("Wrote", OUT_PATH);
