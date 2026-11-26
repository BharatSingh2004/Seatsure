// Validates req.body / req.params / req.query with zod schemas.
// Parsed (typed, coerced, unknown keys stripped) values go to req.valid.
// A failure becomes a ZodError, which the error handler turns into a 400.
function validate({ body, params, query } = {}) {
  return (req, _res, next) => {
    req.valid = {
      body: body ? body.parse(req.body ?? {}) : req.body,
      params: params ? params.parse(req.params) : req.params,
      query: query ? query.parse(req.query) : req.query,
    };
    next();
  };
}

module.exports = validate;
