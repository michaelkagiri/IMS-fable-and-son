import { badRequest } from '../utils/errors.js';

// validate({ body, query, params }) -> results on req.valid.{body,query,params}
// (Express 5 makes req.query read-only, so parsed values live on req.valid.)
export const validate = (schemas) => (req, _res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      return next(badRequest('Validation failed', details));
    }
    req.valid[part] = result.data;
  }
  next();
};
