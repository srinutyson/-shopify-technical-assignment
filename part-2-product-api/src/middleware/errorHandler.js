
export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      message: `Route not found: ${req.method} ${req.originalUrl}`
    }
  });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode =
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : 500;

  if (statusCode >= 500) {
    req.log?.error(
      { err: error },
      'Unhandled API error'
    );
  } else {
    req.log?.warn(
      { message: error.message },
      'API request rejected'
    );
  }

  return res.status(statusCode).json({
    success: false,
    error: {
      message: statusCode >= 500
        ? 'An internal server error occurred.'
        : error.message,

      ...(error.details !== undefined
        ? { details: error.details }
        : {})
    }
  });
}
