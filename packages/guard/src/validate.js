// Small input validator for the JSON Schema subset the rules ask for (REQ-11):
// type, enum, minimum/maximum, minLength/maxLength, pattern, format (email, date),
// minItems/maxItems, required, additionalProperties:false, and oneOf and null for output schemas.
// Returns a list of short, specific problems (REQ-14). Empty list means valid.

export function validate(schema, value, path = "input") {
  const errors = [];
  if (!schema || typeof schema !== "object") return errors;

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${path} must be one of: ${schema.enum.join(", ")}`);
    return errors;
  }

  if (schema.oneOf) {
    const results = schema.oneOf.map((branch) => validate(branch, value, path));
    const matches = results.filter((r) => !r.length).length;
    if (matches !== 1) errors.push(matches ? `${path} matches more than one allowed shape` : `${path} matches no allowed shape: ${results.map((r) => r[0]).join("; ")}`);
    return errors;
  }

  switch (schema.type) {
    case "null":
      if (value !== null) errors.push(`${path} must be null`);
      break;
    case "object": {
      if (value === null || typeof value !== "object" || Array.isArray(value)) {
        errors.push(`${path} must be an object`);
        return errors;
      }
      const props = schema.properties || {};
      for (const key of schema.required || []) {
        if (value[key] === undefined) errors.push(`${path}.${key} is required`);
      }
      for (const [key, v] of Object.entries(value)) {
        if (v === undefined) continue;
        if (props[key]) errors.push(...validate(props[key], v, `${path}.${key}`));
        else if (schema.additionalProperties === false) errors.push(`${path}.${key} is not a known field`);
      }
      break;
    }
    case "array": {
      if (!Array.isArray(value)) { errors.push(`${path} must be a list`); return errors; }
      if (schema.minItems != null && value.length < schema.minItems) errors.push(`${path} needs at least ${schema.minItems} items`);
      if (schema.maxItems != null && value.length > schema.maxItems) errors.push(`${path} allows at most ${schema.maxItems} items`);
      if (schema.items) value.forEach((v, i) => errors.push(...validate(schema.items, v, `${path}[${i}]`)));
      break;
    }
    case "string":
      if (typeof value !== "string") { errors.push(`${path} must be text`); return errors; }
      // JSON Schema counts characters, not UTF-16 units.
      if (schema.minLength != null && [...value].length < schema.minLength) errors.push(`${path} needs at least ${schema.minLength} characters`);
      if (schema.maxLength != null && [...value].length > schema.maxLength) errors.push(`${path} allows at most ${schema.maxLength} characters`);
      else if (schema.pattern != null && !new RegExp(schema.pattern, "u").test(value)) errors.push(`${path} is not in the expected format`);
      if (schema.format === "email" && !/^[^\s@]+@[^\s@]+$/.test(value)) errors.push(`${path} must be an email address`);
      if (schema.format === "date" && !isDate(value)) errors.push(`${path} must be a date like 2026-01-31`);
      break;
    case "number":
    case "integer": {
      if (typeof value !== "number" || Number.isNaN(value)) { errors.push(`${path} must be a number`); return errors; }
      if (schema.type === "integer" && !Number.isInteger(value)) errors.push(`${path} must be a whole number`);
      if (schema.minimum != null && value < schema.minimum) errors.push(`${path} must be at least ${schema.minimum}`);
      if (schema.maximum != null && value > schema.maximum) errors.push(`${path} must be at most ${schema.maximum}`);
      break;
    }
    case "boolean":
      if (typeof value !== "boolean") errors.push(`${path} must be true or false`);
      break;
  }
  return errors;
}

// A real calendar date in YYYY-MM-DD form.
function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}
