/**
 * Base application error mapped cleanly to HTTP responses by src/lib/api.js.
 */
export class AppError extends Error {
  /**
   * @param {string} message
   * @param {object} [options]
   * @param {number} [options.status=500]
   * @param {string} [options.code="INTERNAL_ERROR"]
   * @param {unknown} [options.details]
   */
  constructor(message, { status = 500, code = "INTERNAL_ERROR", details } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Invalid request", details) {
    super(message, { status: 400, code: "BAD_REQUEST", details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, { status: 401, code: "UNAUTHORIZED" });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(message, { status: 403, code: "FORBIDDEN" });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, { status: 404, code: "NOT_FOUND" });
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict", details) {
    super(message, { status: 409, code: "CONFLICT", details });
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Rate limit exceeded. Please try again shortly.") {
    super(message, { status: 429, code: "RATE_LIMITED" });
  }
}
