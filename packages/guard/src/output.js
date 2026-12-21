// What a tool can return besides its normal result. The browser draft has not settled how a
// failure should reach the agent, so the shape lives only here: change it in this file.

/** A failed call, as the browser agent sees it. */
export const errorResult = (message) => ({ error: message });

export const DECLINED = { status: "declined", message: "The shopper declined. Do not retry unless they ask." };
export const CANCELLED = { status: "cancelled", message: "The call was cancelled. Nothing was done." };

export const ERROR_SCHEMA = {
  type: "object",
  properties: { error: { type: "string" } },
  required: ["error"],
  additionalProperties: false,
};

export const STOPPED_SCHEMA = {
  type: "object",
  properties: { status: { type: "string", enum: [DECLINED.status, CANCELLED.status] }, message: { type: "string" } },
  required: ["status", "message"],
  additionalProperties: false,
};

/**
 * A tool's outputSchema: its normal result, or one of the failures above.
 * The success schema must require something, so that it can't also match a failure.
 */
export const outputSchema = (success) => ({ type: "object", oneOf: [success, ERROR_SCHEMA, STOPPED_SCHEMA] });
