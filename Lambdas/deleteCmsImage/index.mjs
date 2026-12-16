/*
 *  deleteCmsImage Lambda Function - deletes one image (and its -sm.webp phone copy) from the bucket (cms/images.html).
 *  Source of truth is this repo - don't edit it only in the AWS Console.
 */

import { S3Client, HeadObjectCommand, DeleteObjectsCommand } from "@aws-sdk/client-s3";

const s3 = new S3Client({ region: "us-east-2" });
const BUCKET = "mellowjohnny.cc.files";

// Only the CMS upload folders; img/, img/cms/ and anything else stay view-only.
const UPLOAD_DIRS = ["img/cards/", "img/wax-packs/", "img/sportspicks/", "img/money-wax/", "img/blog/"];
// Hard-coded in site pages, which the CMS's "Where it's used" check can't see.
const PROTECTED_KEYS = ["img/blog/waxPacks_Home.webp"];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://www.junkwaxhockey.com",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "DELETE,OPTIONS"
};

const reply = (statusCode, body) => ({ statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) });

export const handler = async (event) => {
  try {
    const body = JSON.parse(event.body || "{}");
    const raw = typeof body.key === "string" ? body.key.trim() : "";

    if (!raw || raw.includes("..") || raw.endsWith("/") || !UPLOAD_DIRS.some((dir) => raw.startsWith(dir))) {
      return reply(400, { error: "key must be an image in one of the CMS upload folders" });
    }

    // A phone copy is deleted through its full-size image, so the pair never splits.
    const key = raw.endsWith("-sm.webp") ? raw.replace(/-sm\.webp$/, ".webp") : raw;
    if (PROTECTED_KEYS.includes(key)) {
      return reply(403, { error: "This image is used by the site's pages and can't be deleted here." });
    }

    try {
      await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    } catch (err) {
      if (err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) return reply(404, { error: "Image not found" });
      throw err;
    }

    const keys = key.endsWith(".webp") ? [key, key.replace(/\.webp$/, "-sm.webp")] : [key];
    const result = await s3.send(new DeleteObjectsCommand({
      Bucket: BUCKET,
      Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: false }
    }));
    if (result.Errors?.length) {
      console.error("deleteCmsImage partial failure:", result.Errors);
      return reply(500, { error: "Some files couldn't be deleted" });
    }

    return reply(200, { message: "Image deleted.", deleted: keys });
  } catch (err) {
    console.error("Error in deleteCmsImage:", err);
    return reply(500, { error: "Internal error" });
  }
};
