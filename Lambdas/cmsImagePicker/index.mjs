// cmsImagePicker Lambda function - lists the site's S3 images for the CMS image browser

import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";

const s3 = new S3Client({ region: "us-east-2" });

export const handler = async (event) => {

  // CORS preflight
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "OPTIONS,GET"
      },
      body: ""
    };
  }

  try {
    // S3 returns at most 1,000 keys per call, so page on the continuation token until every key is listed.
    const files = [];
    let ContinuationToken;
    do {
      const result = await s3.send(new ListObjectsV2Command({ Bucket: "mellowjohnny.cc.files", ContinuationToken }));
      files.push(...(result.Contents || []).map(obj => obj.Key));
      ContinuationToken = result.IsTruncated ? result.NextContinuationToken : undefined;
    } while (ContinuationToken);

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "OPTIONS,GET"
      },
      body: JSON.stringify({ files })
    };

  } catch (err) {
    console.error("S3 LIST ERROR:", err);

    return {
      statusCode: 500,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "OPTIONS,GET"
      },
      body: JSON.stringify({ error: "Failed to list images" })
    };
  }
};
