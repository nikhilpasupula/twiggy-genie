export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INVALID_CREDENTIALS"
  | "EMAIL_EXISTS"
  | "RESTAURANT_NOT_FOUND"
  | "DISH_NOT_FOUND"
  | "ALLERGEN_BLOCKED"
  | "DIET_VIOLATION"
  | "RESTAURANT_CLOSED"
  | "MULTI_RESTAURANT_CONFLICT"
  | "EMPTY_CART"
  | "CONFIRMATION_REQUIRED"
  | "INVALID_CONFIRMATION"
  | "CONFIRMATION_EXPIRED"
  | "CONFIRMATION_ALREADY_USED"
  | "CART_MODIFIED_AFTER_PREVIEW"
  | "HIGH_VALUE_CONFIRMATION_REQUIRED"
  | "ORDER_NOT_FOUND"
  | "ORDER_CANNOT_CANCEL"
  | "SESSION_NOT_FOUND"
  | "RATE_LIMITED"
  | "PAYLOAD_TOO_LARGE"
  | "GEMINI_API_KEY_MISSING"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  toJSON() {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details ? { details: this.details } : {}),
      },
    };
  }
}
