/*
 *  saveCmsTodos Lambda Function - saves the CMS Dashboard's whole To Do list (cms/wlcms.html, scripts/cmsTodo.js).
 *  Refuses (409) a save made from a stale copy, so one window can't overwrite another's changes. Source of truth is this repo.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "us-east-2" }));

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://www.junkwaxhockey.com",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "POST,OPTIONS"
};

const MAX_ITEMS = 200;
const MAX_TEXT = 300;
const ID_PATTERN = /^[a-z0-9-]{1,40}$/;

const reply = (statusCode, body) => ({ statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) });

const isIsoDate = (value) => typeof value === "string" && value.length <= 40 && !Number.isNaN(Date.parse(value));

/** The cleaned list, or a string saying what's wrong with it. */
function cleanTodos(todos) {
  if (!Array.isArray(todos)) return "todos must be a list";
  if (todos.length > MAX_ITEMS) return `at most ${MAX_ITEMS} to-dos`;
  const ids = new Set();
  const clean = [];
  for (const todo of todos) {
    const text = typeof todo?.text === "string" ? todo.text.trim() : "";
    if (typeof todo?.id !== "string" || !ID_PATTERN.test(todo.id)) return "a to-do has an invalid id";
    if (ids.has(todo.id)) return "two to-dos share an id";
    if (!text || text.length > MAX_TEXT) return `a to-do's text must be 1 to ${MAX_TEXT} characters`;
    if (typeof todo.done !== "boolean") return "a to-do's done must be true or false";
    if (todo.done && !isIsoDate(todo.doneAt)) return "a done to-do needs a doneAt date";
    ids.add(todo.id);
    clean.push(todo.done ? { id: todo.id, text, done: true, doneAt: todo.doneAt } : { id: todo.id, text, done: false });
  }
  return clean;
}

export const handler = async (event) => {
  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return reply(400, { error: "body must be JSON" });
  }
  const todos = cleanTodos(body.todos);
  if (typeof todos === "string") return reply(400, { error: todos });
  const expected = body.expectedUpdatedAt ?? null;
  if (expected !== null && !isIsoDate(expected)) return reply(400, { error: "expectedUpdatedAt is invalid" });

  const updatedAt = new Date().toISOString();
  try {
    // A first save needs no list yet; any later one must be based on the list as last saved.
    const put = { TableName: "CmsTodos", Item: { listId: "dashboard", todos, updatedAt } };
    if (expected === null) {
      put.ConditionExpression = "attribute_not_exists(listId)";
    } else {
      put.ConditionExpression = "updatedAt = :expected";
      put.ExpressionAttributeValues = { ":expected": expected };
    }
    await ddb.send(new PutCommand(put));
    return reply(200, { updatedAt });
  } catch (err) {
    if (err.name === "ConditionalCheckFailedException") {
      return reply(409, { error: "The list was changed in another window. Reload to see the latest." });
    }
    console.error("Error in saveCmsTodos:", err);
    return reply(500, { error: "Internal error" });
  }
};
