/*
 *  getCmsTodos Lambda Function - the CMS Dashboard's To Do list (cms/wlcms.html, scripts/cmsTodo.js).
 *  One CmsTodos item, listId "dashboard". Behind the Cognito authorizer. Source of truth is this repo.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "us-east-2" }));

const HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "https://www.junkwaxhockey.com",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Cache-Control": "no-store"
};

const reply = (statusCode, body) => ({ statusCode, headers: HEADERS, body: JSON.stringify(body) });

export const handler = async () => {
  try {
    const { Item } = await ddb.send(new GetCommand({ TableName: "CmsTodos", Key: { listId: "dashboard" } }));
    return reply(200, { todos: Item?.todos || [], updatedAt: Item?.updatedAt || null });
  } catch (err) {
    console.error("Error in getCmsTodos:", err);
    return reply(500, { error: "Internal error" });
  }
};
