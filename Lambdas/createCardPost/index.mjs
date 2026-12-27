/*
*  createCardPost Lambda Function
*  Used by the CMS page to create a new card set
*/

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { PutCommand, QueryCommand, DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

// Step 1: Create DynamoDB Document Client - provides better formatted JSON
const client = new DynamoDBClient({ region: "us-east-2" });
const documentClient = DynamoDBDocumentClient.from(client);

// A Wax Museum pack: its 4-digit year, a hyphen, then its packKey slug (saveWaxPack's SLUG_PATTERN).
const WAX_PACK_PATTERN = /^\d{4}-[a-z0-9]+(-[a-z0-9]+)*$/;

// Does the Checklists table hold any card for this setName? (Its partition key, so one cheap Query.)
async function checklistExists(setName) {
    const data = await documentClient.send(new QueryCommand({
        TableName: "Checklists",
        KeyConditionExpression: "setName = :s",
        ExpressionAttributeValues: { ":s": setName },
        ProjectionExpression: "cardNumber",
        Limit: 1
    }));
    return (data.Items || []).length > 0;
}

// checklistSetName lets a set use another set's checklist (e.g. a Collector's Edition). Returns
// { link, hasChecklist } - hasChecklist from the truth: linked, or the set's own rows - or { error }.
async function resolveChecklistLink(rawLink, setName) {
    const link = typeof rawLink === "string" ? rawLink.trim() : "";
    const own = await checklistExists(setName);
    if (!link) return { link, hasChecklist: own };
    if (link === setName) return { error: "A set can't link to its own checklist" };
    if (own) return { error: `"${setName}" has its own checklist, so it can't use another set's` };
    if (!(await checklistExists(link))) return { error: `There's no checklist named "${link}"` };
    return { link, hasChecklist: true };
}

// A live set's slug is its page address (/reviews/<slug>/), so two live sets
// can't share one - the site build would refuse. Returns the name of the live
// set (other than this one) already using the slug, or null.
async function liveSetUsingSlug(slug, setName, year) {
    let lastKey;
    do {
        const data = await documentClient.send(new QueryCommand({
            TableName: "Cards",
            IndexName: "blogStatus-year-index",
            KeyConditionExpression: "blogStatus = :ok",
            ProjectionExpression: "setName, #yr, seoURLSlug",
            ExpressionAttributeNames: { "#yr": "year" },
            ExpressionAttributeValues: { ":ok": "OK" },
            ExclusiveStartKey: lastKey
        }));
        const other = data.Items.find((item) => item.seoURLSlug === slug && !(item.setName === setName && item.year === year));
        if (other) return other.setName;
        lastKey = data.LastEvaluatedKey;
    } while (lastKey);
    return null;
}

// Define handler function, the entry point to our code for the Lambda service
// We receive the object that triggers the function as a parameter from the web page submit
export const handler = async (event) => {

    // Handle CORS preflight
    if (event.httpMethod === "OPTIONS") {
        return {
            statusCode: 200,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "Content-Type",
                "Access-Control-Allow-Methods": "OPTIONS,POST"
            },
            body: JSON.stringify({ message: "CORS preflight OK" })
        };
    }

    // Parse JSON body for proxy integration
    let payload = event;
    if (event.body) {
        try {
            payload = JSON.parse(event.body);
        } catch (e) {
            console.log("Body parse error:", e);
        }
    }

    // Extract values from the Event object
    // The Event object's properties were populated when we made the API call from our html page
    let blogStatus = payload.blogStatus;
    let seoPageTitle = payload.seoPageTitle;
    let seoMetaDesc = payload.seoMetaDesc;
    let seoURLSlug = payload.seoURLSlug;
    let seoTags = payload.seoTags;
    let author = payload.author;
    // Trimmed: setName is half the key and must match its checklist's name exactly
    let setName = typeof payload.setName === "string" ? payload.setName.trim() : payload.setName;
    let postBody = payload.postBody;
    let mfg = payload.mfg;
    let size = payload.size;
    let subsets = payload.subsets;
    let stars = payload.stars;
    let formats = payload.formats;
    let headerImgName = payload.headerImgName;
    let footerImgName = payload.footerImgName;
    let blogCat = payload.blogCat;
    // Optional (only some sets have one) - stored only when non-blank.
    const printRun = typeof payload.printRun === "string" ? payload.printRun.trim() : "";
    const keyRookies = typeof payload.keyRookies === "string" ? payload.keyRookies.trim() : "";
    const retailPrice = typeof payload.retailPrice === "string" ? payload.retailPrice.trim() : "";
    // Optional links to the set's packs in The Wax Museum (a second for Series 1/2 or low/high series):
    // "<year>-<packKey>", each stored only when set.
    const waxPack = typeof payload.waxPack === "string" ? payload.waxPack.trim() : "";
    const waxPack2 = typeof payload.waxPack2 === "string" ? payload.waxPack2.trim() : "";
    if ([waxPack, waxPack2].some((key) => key && !WAX_PACK_PATTERN.test(key))) {
        return {
            statusCode: 400,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "Content-Type",
                "Access-Control-Allow-Methods": "OPTIONS,POST"
            },
            body: JSON.stringify({ error: "A wax pack must be a pack's year and key, like 1990-o-pee-chee" })
        };
    }

    // Fix the Year - needs to be converted to a Number
    let year = parseInt(payload.year);

    // Generate a random, unique-ish ID
    // We have indexed this field in DynamoDB to be able to potentially query on it later
    let rawID = Math.random().toString(36).slice(2);
    const setId = rawID;

    // Creation Date
    const now = new Date().toISOString();

    // Pre-Fill some fields the CMS does not have...
    let imageSlug = "https://s3.us-east-2.amazonaws.com/mellowjohnny.cc.files/img/cards/";
    const headerImg = imageSlug;
    const footerImg = imageSlug;

    // The slug is the review's public address (/reviews/<slug>/): required, URL-safe.
    if (typeof seoURLSlug !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(seoURLSlug.trim())) {
        return {
            statusCode: 400,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "Content-Type",
                "Access-Control-Allow-Methods": "OPTIONS,POST"
            },
            body: JSON.stringify({ error: "seoURLSlug is required: lowercase letters, numbers and single hyphens" })
        };
    }

    if (blogStatus === "OK") {
        let owner;
        try {
            owner = await liveSetUsingSlug(seoURLSlug.trim(), setName, year);
        } catch (err) {
            console.error("SLUG CHECK ERROR:", err);
            return {
                statusCode: 500,
                headers: {
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Headers": "Content-Type",
                    "Access-Control-Allow-Methods": "OPTIONS,POST"
                },
                body: JSON.stringify({ error: "Could not check the SEO Friendly URL is unique", details: err.message })
            };
        }
        if (owner) {
            return {
                statusCode: 400,
                headers: {
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Headers": "Content-Type",
                    "Access-Control-Allow-Methods": "OPTIONS,POST"
                },
                body: JSON.stringify({ error: `SEO Friendly URL "${seoURLSlug.trim()}" is already used by the live set "${owner}"` })
            };
        }
    }

    // Only a payload that carries checklistSetName sets the link and hasChecklist (an older CMS script doesn't).
    let checklist = null;
    if (Object.prototype.hasOwnProperty.call(payload, "checklistSetName")) {
        try {
            checklist = await resolveChecklistLink(payload.checklistSetName, setName);
        } catch (err) {
            console.error("CHECKLIST CHECK ERROR:", err);
            return {
                statusCode: 500,
                headers: {
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Headers": "Content-Type",
                    "Access-Control-Allow-Methods": "OPTIONS,POST"
                },
                body: JSON.stringify({ error: "Could not check the set's checklist", details: err.message })
            };
        }
        if (checklist.error) {
            return {
                statusCode: 400,
                headers: {
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Headers": "Content-Type",
                    "Access-Control-Allow-Methods": "OPTIONS,POST"
                },
                body: JSON.stringify({ error: checklist.error })
            };
        }
    }

    // Create JSON object with parameters for DynamoDB and store in a variable
    let params = {
        TableName: "Cards",
        Item: {
            setName,
            setID: setId,
            now,
            size,
            subsets,
            mfg,
            year,
            headerImg,
            headerImgName,
            footerImg,
            footerImgName,
            blogStatus,
            stars,
            formats,
            seoPageTitle,
            seoMetaDesc,
            seoURLSlug,
            seoTags,
            author,
            postBody,
            blogCat,
            ...(printRun && { printRun }),
            ...(keyRookies && { keyRookies }),
            ...(retailPrice && { retailPrice }),
            ...(waxPack && { waxPack }),
            ...(waxPack2 && { waxPack2 }),
            ...(checklist && { hasChecklist: checklist.hasChecklist }),
            ...(checklist?.link && { checklistSetName: checklist.link })
        },
        ConditionExpression: "attribute_not_exists(setName) AND attribute_not_exists(#yr)",
        ExpressionAttributeNames: {
            "#yr": "year"
        }
    };

    // Using await, make sure object writes to DynamoDB table before continuing execution
    try {
        await documentClient.send(new PutCommand(params));
    } catch (err) {
        console.error("CREATE ERROR:", err);
        return {
            statusCode: 500,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "Content-Type",
                "Access-Control-Allow-Methods": "OPTIONS,POST"
            },
            body: JSON.stringify({
                error: "Failed to create card set",
                details: err.message
            })
        };
    }

    // Create a JSON object with our response and store it in a constant
    if (blogStatus === "OK") {
        const response = {
            statusCode: 200,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "Content-Type",
                "Access-Control-Allow-Methods": "OPTIONS,POST"
            },
            body: JSON.stringify({
                message: "The Card Set Review is now LIVE! Have a lovely day!"
            })
        };
        return response;
    } else {
        const response = {
            statusCode: 200,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "Content-Type",
                "Access-Control-Allow-Methods": "OPTIONS,POST"
            },
            body: JSON.stringify({
                message: "The Card Set Review was STAGED successfully. Have a lovely day!"
            })
        };
        return response;
    }
};
