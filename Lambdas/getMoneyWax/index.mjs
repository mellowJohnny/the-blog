/*
 *  getMoneyWax Lambda Function - public list of MoneyWax items (cards and sets worth money), for whatsItWorth.html
 *  (pre-rendered by tools/generateReviewPages) and the CMS Money Wax pages. Source of truth is this repo.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "us-east-2" }));

const HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, max-age=1800"
};

// A set's intro is stored as its own item under this reserved key (saveMoneyWax can't make it from a title).
const SET_KEY = "_set";

export const handler = async (event) => {
  try {
    const items = [];
    let lastKey;

    // A Scan returns at most 1 MB a page; follow LastEvaluatedKey so the list is never cut short.
    do {
      const data = await ddb.send(new ScanCommand({ TableName: "MoneyWax", ExclusiveStartKey: lastKey }));
      items.push(...data.Items);
      lastKey = data.LastEvaluatedKey;
    } while (lastKey);

    // Set intros only with ?intros=1 (the site build and the CMS), so every other reader gets just the entries.
    const withIntros = event?.queryStringParameters?.intros === "1";
    const listed = withIntros ? items : items.filter((item) => item.itemKey !== SET_KEY);
    listed.sort((a, b) => a.setID.localeCompare(b.setID) || a.itemKey.localeCompare(b.itemKey));

    return { statusCode: 200, headers: HEADERS, body: JSON.stringify(listed) };
  } catch (err) {
    console.error("Error in getMoneyWax:", err);
    return { statusCode: 500, headers: HEADERS, body: JSON.stringify({ error: "Failed to fetch the Money Wax list" }) };
  }
};
