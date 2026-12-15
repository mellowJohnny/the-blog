/*
 *  saveMoneyWax Lambda Function - creates or edits one MoneyWax item, a card or a whole set (cms/newMoneyWax.html,
 *  cms/moneyWaxEdit.html), or a set's intro (the dialog on cms/pickMoneyWax.html). Source of truth is this repo - don't edit it only in the AWS Console.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "us-east-2" }));

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://www.junkwaxhockey.com",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "POST,OPTIONS"
};

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SET_ID_PATTERN = /^[a-z0-9]{1,30}$/;
const MAX_PRICE = 1000000;
// A set's intro (What's It Worth?'s text under the set's heading) is its own item under this reserved key.
const SET_KEY = "_set";
const MAX_INTRO = 2000;

const reply = (statusCode, body) => ({ statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) });

const text = (value, max) => (typeof value === "string" && value.trim() && value.trim().length <= max ? value.trim() : null);

const slugify = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// undefined when left blank, null when not a usable price, else the dollars rounded to the cent.
function price(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0 || number > MAX_PRICE) return null;
  return Math.round(number * 100) / 100;
}

// A range is both ends or neither, low first. Returns a problem, or "" when the pair is fine.
function rangeProblem(low, high, label) {
  if (low === null || high === null) return `${label} prices must be numbers from 0 to ${MAX_PRICE}`;
  if ((low === undefined) !== (high === undefined)) return `${label} needs both a low and a high price`;
  if (low !== undefined && low > high) return `${label} low price is above its high price`;
  return "";
}

// A set's intro: plain text, paragraphs split by blank lines. Created or replaced, so isEdit stays false.
function parseSetIntro(body, setID) {
  const intro = typeof body.intro === "string" ? body.intro.replace(/\r\n?/g, "\n").trim() : "";
  if (!SET_ID_PATTERN.test(setID)) return { problem: "setID is invalid" };
  if (!intro || intro.length > MAX_INTRO) return { problem: `intro is required (up to ${MAX_INTRO} characters)` };
  return { item: { setID, itemKey: SET_KEY, intro }, isEdit: false, isIntro: true };
}

// { problem } or { item } (without updatedAt). Exported so the rules can be run locally.
export function parseMoneyWax(body) {
  const setID = typeof body.setID === "string" ? body.setID.trim() : "";
  if (body.itemKey === SET_KEY) return parseSetIntro(body, setID);
  const title = text(body.title, 100);
  const cardNumber = body.cardNumber ? text(body.cardNumber, 20) : "";
  const notes = body.notes ? text(body.notes, 200) : "";
  const image = body.image ? text(body.image, 200) : ""; // a file name under img/money-wax/
  const isEdit = body.itemKey !== undefined;
  const [ungradedLow, ungradedHigh, gradedLow, gradedHigh] =
    [body.ungradedLow, body.ungradedHigh, body.gradedLow, body.gradedHigh].map(price);

  const problem =
    !SET_ID_PATTERN.test(setID) ? "setID is invalid" :
    !title ? "title is required (up to 100 characters)" :
    cardNumber === null ? "cardNumber is too long" :
    notes === null ? "notes is too long" :
    image === null ? "image is too long" :
    isEdit && (typeof body.itemKey !== "string" || !SLUG_PATTERN.test(body.itemKey)) ? "itemKey is invalid" :
    rangeProblem(ungradedLow, ungradedHigh, "Ungraded") ||
    rangeProblem(gradedLow, gradedHigh, "Graded 9+") ||
    (ungradedLow === undefined && gradedLow === undefined ? "Give an ungraded or a graded 9+ range" : "");

  if (problem) return { problem };

  // The key is made once, from card number + title at creation, and kept when those are edited later.
  const itemKey = isEdit ? body.itemKey : slugify(`${cardNumber} ${title}`);
  if (!itemKey) return { problem: "title must contain letters or numbers" };

  const item = { setID, itemKey, title };
  if (cardNumber) item.cardNumber = cardNumber;
  if (notes) item.notes = notes;
  if (image) item.image = image;
  if (ungradedLow !== undefined) Object.assign(item, { ungradedLow, ungradedHigh });
  if (gradedLow !== undefined) Object.assign(item, { gradedLow, gradedHigh });
  return { item, isEdit };
}

export const handler = async (event) => {
  let isEdit = false;
  try {
    const parsed = parseMoneyWax(JSON.parse(event.body || "{}"));
    if (parsed.problem) return reply(400, { error: parsed.problem });
    isEdit = parsed.isEdit;

    // A create must not overwrite another item; an edit must not invent one; an intro is simply written.
    // updatedAt is the page's "Updated On" date.
    await ddb.send(new PutCommand({
      TableName: "MoneyWax",
      Item: { ...parsed.item, updatedAt: new Date().toISOString() },
      ...(parsed.isIntro ? {} : { ConditionExpression: isEdit ? "attribute_exists(itemKey)" : "attribute_not_exists(itemKey)" })
    }));

    return reply(200, { message: "Item saved.", setID: parsed.item.setID, itemKey: parsed.item.itemKey });
  } catch (err) {
    console.error("Error in saveMoneyWax:", err);

    if (err.name === "ConditionalCheckFailedException") {
      return isEdit
        ? reply(404, { error: "Item not found" })
        : reply(409, { error: "That set already lists an item with that card number and title" });
    }
    if (err instanceof SyntaxError) return reply(400, { error: "The request body is not JSON" });
    return reply(500, { error: "Internal error" });
  }
};
