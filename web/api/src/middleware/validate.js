/**
 * Wraps a Zod schema into Express middleware. Parsed/coerced values replace
 * the raw input so downstream handlers can trust req.body/query/params.
 * Validation failures are thrown as ZodError and caught by the centralized
 * errorHandler.
 */
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    req[source] = schema.parse(req[source]);
    next();
  };
}

export default validate;
