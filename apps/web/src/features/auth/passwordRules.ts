export interface PasswordRule {
  id: string;
  label: string;
  test: (password: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  { id: "length", label: "At least 8 characters", test: (password) => password.length >= 8 },
  { id: "upper", label: "One uppercase letter", test: (password) => /[A-Z]/.test(password) },
  { id: "lower", label: "One lowercase letter", test: (password) => /[a-z]/.test(password) },
  { id: "number", label: "One number", test: (password) => /\d/.test(password) },
];

export function passwordStrength(password: string) {
  const rules = PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(password) }));
  const score = rules.filter((rule) => rule.passed).length;
  return { rules, score, valid: score === rules.length };
}
