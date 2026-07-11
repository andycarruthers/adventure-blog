const { DateTime } = require("luxon");

module.exports = function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("src/assets");

  eleventyConfig.addFilter("postDate", (dateObj) => {
    return DateTime.fromJSDate(dateObj, { zone: "utc" }).toFormat("d LLLL yyyy");
  });

  eleventyConfig.addFilter("htmlDate", (dateObj) => {
    return DateTime.fromJSDate(dateObj, { zone: "utc" }).toFormat("yyyy-LL-dd");
  });

  eleventyConfig.addCollection("posts", (collectionApi) => {
    return collectionApi.getFilteredByGlob("src/posts/*.html").sort((a, b) => b.date - a.date);
  });

  eleventyConfig.addCollection("sitePages", (collectionApi) => {
    return collectionApi.getFilteredByGlob("src/pages/*.html").sort((a, b) => a.data.title.localeCompare(b.data.title));
  });

  eleventyConfig.addCollection("categoryList", (collectionApi) => {
    const posts = collectionApi.getFilteredByGlob("src/posts/*.html");
    const categories = new Set();
    posts.forEach((post) => {
      (post.data.categories || []).forEach((c) => categories.add(c));
    });
    return [...categories].sort();
  });

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
    },
  };
};
