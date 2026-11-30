import { FormEvent, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Menu,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

type FormValues = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  agreed: boolean;
};

type FormErrors = Partial<Record<keyof FormValues, string>>;

const initialValues: FormValues = {
  fullName: "",
  email: "",
  password: "",
  confirmPassword: "",
  agreed: false,
};

const passwordRules = [
  { label: "8+ characters", test: (value: string) => value.length >= 8 },
  { label: "Upper & lowercase", test: (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value) },
  { label: "A number", test: (value: string) => /\d/.test(value) },
  { label: "A symbol", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

function BrandMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <a href="#" className="inline-flex items-center gap-2.5" aria-label="Verity home">
      <span
        className={`grid size-9 place-items-center rounded-lg ${
          inverse ? "bg-[#818CF8] text-[#0F172A]" : "bg-primary text-primary-foreground"
        }`}
      >
        <BadgeCheck className="size-5" strokeWidth={2.2} />
      </span>
      <span
        className={`text-[22px] font-bold tracking-[-0.04em] ${
          inverse ? "text-[#F1F5F9]" : "text-foreground"
        }`}
      >
        verity
      </span>
    </a>
  );
}

function TextField({
  id,
  label,
  value,
  placeholder,
  type = "text",
  autoComplete,
  error,
  help,
  onChange,
  trailing,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  type?: string;
  autoComplete?: string;
  error?: string;
  help?: string;
  onChange: (value: string) => void;
  trailing?: React.ReactNode;
}) {
  const messageId = `${id}-message`;

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-foreground">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          value={value}
          type={type}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error || help ? messageId : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={`h-12 w-full rounded-lg border bg-white px-4 text-[15px] text-foreground shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-offset-1 ${
            trailing ? "pr-12" : ""
          } ${
            error
              ? "border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/25"
              : "border-[#CBD5E1] hover:border-[#94A3B8] focus:border-primary focus:ring-primary/20"
          }`}
        />
        {trailing}
      </div>
      <div id={messageId} className="mt-1.5 min-h-5 text-xs leading-5">
        {error ? (
          <p className="flex items-start gap-1.5 text-[#B91C1C]" role="alert">
            <span aria-hidden="true">●</span>
            {error}
          </p>
        ) : help ? (
          <p className="text-muted-foreground">{help}</p>
        ) : null}
      </div>
    </div>
  );
}

function PasswordButton({
  shown,
  onClick,
  label,
}: {
  shown: boolean;
  onClick: () => void;
  label: string;
}) {
  const Icon = shown ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="absolute right-1 top-1 grid size-10 place-items-center rounded-md text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
    >
      <Icon className="size-5" />
    </button>
  );
}

function PasswordStrength({ password }: { password: string }) {
  const passed = passwordRules.filter((rule) => rule.test(password)).length;
  const strength =
    passed === 0 ? "Add a secure password" : passed <= 2 ? "Keep going" : passed === 3 ? "Almost there" : "Strong";

  return (
    <div className="mt-1">
      <div className="grid grid-cols-4 gap-1.5" aria-label={`Password strength: ${strength}`}>
        {passwordRules.map((rule, index) => (
          <span
            key={rule.label}
            className={`h-1 rounded-full transition-colors ${
              index < passed ? (passed === 4 ? "bg-[#047857]" : "bg-primary") : "bg-[#E2E8F0]"
            }`}
          />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
        {passwordRules.map((rule) => {
          const complete = rule.test(password);
          return (
            <div
              key={rule.label}
              className={`flex items-center gap-2 text-xs ${
                complete ? "font-medium text-[#047857]" : "text-muted-foreground"
              }`}
            >
              <span
                className={`grid size-4 shrink-0 place-items-center rounded-full border ${
                  complete ? "border-[#047857] bg-[#047857] text-white" : "border-[#CBD5E1]"
                }`}
              >
                {complete && <Check className="size-2.5" strokeWidth={3} />}
              </span>
              {rule.label}
            </div>
          );
        })}
      </div>
      <p className="mt-2.5 text-xs text-muted-foreground">
        <span className={passed === 4 ? "font-semibold text-[#047857]" : "font-semibold text-foreground"}>
          {strength}
        </span>
        {" · "}Use a password unique to Verity
      </p>
    </div>
  );
}

function BrandPanel() {
  const values = [
    ["01", "Create your account", "A simple, secure start"],
    ["02", "Verify your identity", "An ID card and a quick face check"],
    ["03", "Explore your intelligence", "AI-powered insights by region"],
  ];

  return (
    <aside className="relative hidden min-h-[calc(100vh-96px)] overflow-hidden bg-[#0F172A] p-12 text-[#F1F5F9] lg:flex lg:flex-col xl:p-16">
      <div className="absolute -right-32 -top-32 size-[420px] rounded-full border border-white/10" />
      <div className="absolute -right-16 -top-16 size-[260px] rounded-full border border-white/10" />
      <div className="absolute inset-y-0 left-[72%] w-px bg-white/[0.06]" />
      <div className="relative z-10 flex h-full flex-1 flex-col">
        <p className="text-xs font-semibold tracking-[0.14em] text-[#818CF8]">
          VERITY / SECURE BY DESIGN
        </p>
        <h2 className="mt-8 max-w-[520px] text-[48px] font-bold leading-[1.08] tracking-[-0.045em] xl:text-[56px]">
          Clarity starts
          <br />
          with trust.
        </h2>
        <p className="mt-7 max-w-[480px] text-base leading-7 text-[#94A3B8]">
          From secure verification to smarter decisions, all in one workspace.
        </p>

        <div className="mt-14 space-y-8">
          {values.map(([number, title, body]) => (
            <div key={number} className="grid grid-cols-[40px_1fr] gap-4">
              <span className="pt-0.5 text-xs font-semibold text-[#818CF8]">{number}</span>
              <div>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm text-[#94A3B8]">{body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-14">
          <div className="flex items-start gap-3 rounded-xl border border-[#31507B] bg-[#1E3A5F] p-4">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#60A5FA]" />
            <div>
              <p className="text-sm font-semibold text-[#BFDBFE]">Your data is protected</p>
              <p className="mt-1 text-xs leading-5 text-[#93C5FD]">
                Encrypted and only used for identity verification.
              </p>
            </div>
          </div>
          <div className="mt-7 flex items-center justify-between text-[10px] font-medium tracking-[0.1em] text-[#64748B]">
            <span>VERITY / IDENTITY INTELLIGENCE</span>
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-[#34D399]" />
              SYSTEMS SECURE
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default function App() {
  const [values, setValues] = useState<FormValues>(initialValues);
  const [errors, setErrors] = useState<FormErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const updateValue = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    if (errors[key]) {
      setErrors((current) => ({ ...current, [key]: undefined }));
    }
  };

  const validate = () => {
    const nextErrors: FormErrors = {};
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (values.fullName.trim().split(/\s+/).length < 2) {
      nextErrors.fullName = "Enter your first and last name";
    }
    if (!emailPattern.test(values.email)) {
      nextErrors.email = "Enter a valid work email address";
    }
    if (!passwordRules.every((rule) => rule.test(values.password))) {
      nextErrors.password = "Complete all four password requirements";
    }
    if (!values.confirmPassword) {
      nextErrors.confirmPassword = "Confirm your password";
    } else if (values.confirmPassword !== values.password) {
      nextErrors.confirmPassword = "Passwords do not match";
    }
    if (!values.agreed) {
      nextErrors.agreed = "You must accept the Terms and Privacy Policy";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    window.setTimeout(() => {
      if (values.email.trim().toLowerCase() === "existing@verity.com") {
        setErrors({ email: "An account already exists for this email. Log in instead." });
        setIsLoading(false);
        return;
      }
      setIsLoading(false);
      setIsSuccess(true);
    }, 1400);
  };

  const resetForm = () => {
    setValues(initialValues);
    setErrors({});
    setIsSuccess(false);
  };

  return (
    <div className="min-h-screen bg-background font-['Inter'] text-foreground">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between px-6 sm:px-10 lg:h-24 lg:px-12">
          <div className="hidden lg:block">
            <BrandMark />
          </div>
          <div className="flex items-center gap-3 lg:hidden">
            <Menu className="size-6" aria-hidden="true" />
            <p className="text-sm font-semibold sm:text-base">Verity / Identity intelligence</p>
          </div>
          <div className="hidden items-center gap-2 text-xs font-medium text-muted-foreground lg:flex">
            <LockKeyhole className="size-4 text-[#047857]" />
            Encrypted registration
          </div>
          <a
            href="#login"
            className="text-sm font-semibold text-primary transition-colors hover:text-[#3730A3] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary lg:hidden"
          >
            Login
          </a>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1440px] lg:grid-cols-[1.04fr_.96fr]">
        <section className="min-h-[calc(100vh-80px)] px-6 py-12 sm:px-10 lg:min-h-[calc(100vh-96px)] lg:px-16 lg:py-14 xl:px-24">
          <div className="mx-auto w-full max-w-[520px]">
            <AnimatePresence mode="wait">
              {!isSuccess ? (
                <motion.div
                  key="form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                >
                  <p className="text-xs font-semibold tracking-[0.12em] text-primary">
                    VERITY / IDENTITY INTELLIGENCE
                  </p>
                  <h1 className="mt-5 text-[36px] font-bold leading-[1.15] tracking-[-0.04em] sm:text-[42px]">
                    Start with confidence.
                  </h1>
                  <p className="mt-4 max-w-[470px] text-base leading-7 text-muted-foreground">
                    Create your account for secure analytics and a clearer view of your business.
                  </p>

                  <form className="mt-9 space-y-4" onSubmit={handleSubmit} noValidate>
                    <TextField
                      id="fullName"
                      label="Full name"
                      value={values.fullName}
                      placeholder="Your full name"
                      autoComplete="name"
                      help="As it appears on your ID"
                      error={errors.fullName}
                      onChange={(value) => updateValue("fullName", value)}
                    />

                    <TextField
                      id="email"
                      label="Work email"
                      value={values.email}
                      placeholder="name@company.com"
                      type="email"
                      autoComplete="email"
                      help="We’ll send a verification code here"
                      error={errors.email}
                      onChange={(value) => updateValue("email", value)}
                    />

                    <div>
                      <TextField
                        id="password"
                        label="Password"
                        value={values.password}
                        placeholder="Create a secure password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        error={errors.password}
                        onChange={(value) => updateValue("password", value)}
                        trailing={
                          <PasswordButton
                            shown={showPassword}
                            onClick={() => setShowPassword((shown) => !shown)}
                            label={showPassword ? "Hide password" : "Show password"}
                          />
                        }
                      />
                      <PasswordStrength password={values.password} />
                    </div>

                    <TextField
                      id="confirmPassword"
                      label="Confirm password"
                      value={values.confirmPassword}
                      placeholder="Enter your password again"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      error={errors.confirmPassword}
                      onChange={(value) => updateValue("confirmPassword", value)}
                      trailing={
                        <PasswordButton
                          shown={showConfirmPassword}
                          onClick={() => setShowConfirmPassword((shown) => !shown)}
                          label={showConfirmPassword ? "Hide confirmed password" : "Show confirmed password"}
                        />
                      }
                    />

                    <div className="pt-1">
                      <label className="flex cursor-pointer items-start gap-3 text-sm leading-6">
                        <input
                          type="checkbox"
                          checked={values.agreed}
                          onChange={(event) => updateValue("agreed", event.target.checked)}
                          className="mt-0.5 size-5 shrink-0 rounded border-[#CBD5E1] accent-[#4F46E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        />
                        <span>
                          I agree to the{" "}
                          <a href="#terms" className="font-semibold text-primary underline-offset-4 hover:underline">
                            Terms
                          </a>{" "}
                          and{" "}
                          <a href="#privacy" className="font-semibold text-primary underline-offset-4 hover:underline">
                            Privacy Policy
                          </a>
                        </span>
                      </label>
                      {errors.agreed && (
                        <p className="mt-1.5 text-xs text-[#B91C1C]" role="alert">
                          {errors.agreed}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:bg-[#4338CA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-80"
                    >
                      {isLoading ? (
                        <>
                          <LoaderCircle className="size-4 animate-spin" />
                          Creating your account…
                        </>
                      ) : (
                        <>
                          Create account
                          <ArrowRight className="size-4" />
                        </>
                      )}
                    </button>
                  </form>

                  <p id="login" className="mt-6 text-sm text-muted-foreground">
                    Already have an account?{" "}
                    <a href="#login" className="font-semibold text-primary hover:underline">
                      Login
                    </a>
                  </p>
                  <p className="mt-8 flex items-center gap-2 text-xs text-muted-foreground">
                    <LockKeyhole className="size-3.5 text-[#047857]" />
                    Encrypted by design. Your data stays yours.
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, y: 18, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                  className="flex min-h-[620px] flex-col justify-center"
                  role="status"
                >
                  <motion.div
                    initial={{ scale: 0.65, rotate: -12 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.12, type: "spring", stiffness: 260, damping: 18 }}
                    className="grid size-16 place-items-center rounded-full bg-[#D1FAE5] text-[#047857]"
                  >
                    <CheckCircle2 className="size-8" />
                  </motion.div>
                  <p className="mt-8 text-xs font-semibold tracking-[0.12em] text-[#047857]">
                    ACCOUNT CREATED
                  </p>
                  <h1 className="mt-4 text-[38px] font-bold leading-[1.15] tracking-[-0.04em] sm:text-[46px]">
                    You’re ready to verify.
                  </h1>
                  <p className="mt-4 max-w-[470px] text-base leading-7 text-muted-foreground">
                    We sent a verification code to{" "}
                    <span className="font-semibold text-foreground">{values.email}</span>. Confirm your email to
                    continue to secure identity verification.
                  </p>
                  <button className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-[#4338CA]">
                    Continue to verification
                    <ArrowRight className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="mt-4 h-10 text-sm font-semibold text-muted-foreground hover:text-primary"
                  >
                    Register another account
                  </button>
                  <div className="mt-10 flex items-center gap-3 border-t border-border pt-6 text-xs text-muted-foreground">
                    <Sparkles className="size-4 text-primary" />
                    Your secure workspace is being prepared.
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        <BrandPanel />
      </main>
    </div>
  );
}
