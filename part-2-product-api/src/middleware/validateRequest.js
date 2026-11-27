
export function validateRequest(schema, property = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[property]);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Request validation failed.',
          details: result.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message
          }))
        }
      });
    }

    req.validated ??= {};
    req.validated[property] = result.data;

    next();
  };
}
