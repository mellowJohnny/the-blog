// BLOG Pagination Global Variables
let allBlogs = []; // Used in pagination - holds all the Blogs so we can paginate through it
let currentBlogPage = 1; // Which Blog to start with
const blogPageSize = 1; // how many blogs to display at a time

/************************** fetchBlogs() Function, also orders the results via getSortOrder ****************/

/**
 * Fetches a blog type's posts (getBlogs end-point), newest first. Called from about.html.
 */

function fetchBlogs(blogType) {
  const hideSpinner = showSpinner(); // helper.js
  fetch(`https://qeb63ean2e.execute-api.us-east-2.amazonaws.com/dev?blogType=${blogType}`)
    .then(res => res.json())
    .finally(hideSpinner)
    .then(blogArray => {

      if (!Array.isArray(blogArray)) {
        throw new Error("API did not return an array");
      }

      blogArray.sort(getSortOrder("time", "first")); // Most recent first. Function lives in helper.js

      // Store full dataset for pagination
      allBlogs = blogArray;
      currentBlogPage = 1;

      renderBlogPage();
    })
    .catch(err => console.error("FETCH ERROR:", err));
}


/**
 * Pagination Renderer
 * This is where we call displayBlog
 */

function renderBlogPage() {
  const blogDiv = document.getElementById("blogsDiv");
  blogDiv.innerHTML = "";

  const start = (currentBlogPage - 1) * blogPageSize;
  const end = start + blogPageSize;
  const pageItems = allBlogs.slice(start, end);

  pageItems.forEach(blog => {
    displayBlog(
      blog.postBody,
      blog.author,
      blog.time,
      blog.title,
      blog.img,
      blog.imgCap
    );
  });
}

// ****************************************** displayBlog Function *****************************

/**
 * Formats and renders one blog post. Broken images fail gracefully
 * via onerror handling rather than a visibly broken <img>.
 */

function displayBlog(postBody, author, date, title, img, imgCap) {
  const cleanTitle = title;
  const cleanAuthor = author;
  const cleanPostBody = postBody;
  const cleanImg = img;
  const cleanImgCap = imgCap;

  const blogBody = document.getElementById("blogsDiv");

  // Let's estimate how long it will take to read this Blog based on its length.
  const readingStats = estimateReadingTime(cleanPostBody); // Lives in helper.js


  // Structured data for this post (stripHtmlTags() lives in helper.js).
  // Fixed id, not derived from title - only one post shows at a time
  // (blogPageSize is 1), so each render replaces this block.
  const jsonLdData = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": cleanTitle,
    "author": { "@type": "Person", "name": cleanAuthor },
    "datePublished": date,
    "articleBody": stripHtmlTags(cleanPostBody).trim().slice(0, 300)
  };

  // If no image was provided at all. NOTE: fixDate() lives in helper.js
  if (cleanImg === "none") {
    blogBody.innerHTML +=
      `<h2 class="blog-title">${cleanTitle}</h2>
       <div class="byline">${cleanAuthor}<br>
       ${fixDate(date)}<br>
       ${readingStats.minutes} minute read</div>
       ${cleanPostBody}
       <hr/><br>`;
    setJsonLd("jsonld-blogpost", jsonLdData);
    return;
  }

  jsonLdData.image = cleanImg;

  // Otherwise include the image with an onerror handler
  blogBody.innerHTML +=
    `<h2 class="blog-title">${cleanTitle}</h2>
     <div class="byline">${cleanAuthor}<br>
     ${fixDate(date)}<br>
     ${readingStats.minutes} minute read</div>
     ${cleanPostBody}
     <img src="${cleanImg}" class="blog-img"
          onerror="this.style.display='none'; this.nextElementSibling.style.display='none';"
          alt="${cleanImgCap}">
     <br>
     <em>${cleanImgCap}</em>
     <hr/><br>`;

  setJsonLd("jsonld-blogpost", jsonLdData);
}
