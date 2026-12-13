/*
 *  deleteMoneyWax Lambda Function - deletes one MoneyWax item by setID + itemKey (cms/moneyWaxEdit.html).
 *  Source of truth is this repo - don't edit it only in the AWS Console.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand } from "@aws-sdk/lib-dynamodb";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "us-east-2" }));

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://www.junkwaxhockey.com",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "DELETE,OPTIONS"
};

const reply = (statusCode, body) => ({ statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) });

export const handler = async (event) => {
  try {
    const body = JSON.parse(event.body || "{}");
    const setID = typeof body.setID === "string" ? body.setID.trim() : "";
    const itemKey = typeof body.itemKey === "string" ? body.itemKey.trim() : "";

    if (!setID || !itemKey) return reply(400, { error: "setID and itemKey are required" });

    // The condition makes a stale key a 404 instead of a silent no-op.
    await ddb.send(new DeleteCommand({
      TableName: "MoneyWax",
      Key: { setID, itemKey },
      ConditionExpression: "attribute_exists(itemKey)"
    }));

    return reply(200, { message: "Item deleted." });
  } catch (err) {
    console.error("Error in deleteMoneyWax:", err);

    if (err.name === "ConditionalCheckFailedException") return reply(404, { error: "Item not found" });
    return reply(500, { error: "Internal error" });
  }
};
