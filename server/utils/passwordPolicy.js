import ApiError from "./ApiError.js";

export const PASSWORD_POLICY_MESSAGE = "Password must be 8–128 characters and include an uppercase letter, a number, and a special character";
const PASSWORD_POLICY_PATTERN = /^(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).+$/;

export const getPasswordPolicyError = (password) => {
  if (typeof password !== "string" || password.length < 8 || password.length > 128 || !PASSWORD_POLICY_PATTERN.test(password)) {
    return PASSWORD_POLICY_MESSAGE;
  }
  return null;
};

export const assertPasswordPolicy = (password) => {
  const message = getPasswordPolicyError(password);
  if (message) throw new ApiError(400, message);
};
