import { getSessionTokens } from "@/lib/auth";
import { HomeEntry } from "./components/home-entry";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function getFirst(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function getErrorCopy(error: string | undefined) {
  switch (error) {
    case "missing_credentials":
      return "Enter both your email and password.";
    case "invalid_credentials":
      return "That email or password didn’t match.";
    case "user_not_confirmed":
      return "Your account is not confirmed yet.";
    case "sign_in_failed":
      return "Sign in failed. Try again.";
    case "missing_signup_fields":
      return "Fill out email, password, and password confirmation.";
    case "password_mismatch":
      return "Those passwords didn’t match.";
    case "user_exists":
      return "An account with that email already exists.";
    case "weak_password":
      return "Use at least 12 characters with upper, lower, and number.";
    case "signup_failed":
      return "Sign up failed. Try again.";
    case "missing_confirmation_fields":
      return "Enter the confirmation code from your email.";
    case "invalid_confirmation_code":
      return "That confirmation code didn’t match.";
    case "expired_confirmation_code":
      return "That confirmation code expired.";
    case "confirmation_failed":
      return "Confirmation failed. Try again.";
    case "missing_email_for_resend":
      return "Enter your email before requesting a new code.";
    case "user_not_found_for_resend":
      return "We couldn't find that account. Create it again.";
    case "resend_rate_limited":
      return "You requested too many codes. Wait a bit and try again.";
    case "resend_failed":
      return "We couldn't resend the code. Try again.";
    default:
      return null;
  }
}

function getNoticeCopy(notice: string | undefined) {
  switch (notice) {
    case "signup_created":
      return "Check your email for a confirmation code.";
    case "confirmed":
      return "Account confirmed. You can sign in now.";
    case "confirmation_resent":
      return "A fresh confirmation code is on its way.";
    default:
      return null;
  }
}

export default async function Page({ searchParams }: PageProps) {
  const session = await getSessionTokens();
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const mode = getFirst(resolvedSearchParams.mode) ?? "signin";
  const email = getFirst(resolvedSearchParams.email) ?? "";
  const error = getErrorCopy(getFirst(resolvedSearchParams.error));
  const notice = getNoticeCopy(getFirst(resolvedSearchParams.notice));

  if (!session.idToken || !session.accessToken) {
    const isSignUp = mode === "signup";
    const isConfirm = mode === "confirm";

    return (
      <div className="landing">
        <div className="landing-grid">
          <main className="landing-main">
            <div className="landing-copy">
              <span className="eyebrow">Worldly</span>
              <h1>Turn loose thought into grounded movement.</h1>
            </div>
          </main>

          <aside className="landing-panel">
            <div className="signin-card">
              <div className="signin-body">
                {isConfirm ? (
                  <h2 className="signin-title">Confirm your account.</h2>
                ) : isSignUp ? (
                  <h2 className="signin-title">Create your account.</h2>
                ) : null}
                {isConfirm ? (
                  <p className="signin-copy">Enter the code we sent to your email.</p>
                ) : isSignUp ? (
                  <p className="signin-copy">Use your email to create a Worldly account.</p>
                ) : null}
                <form
                  className="signin-form"
                  action={isConfirm ? "/api/auth/confirm" : isSignUp ? "/api/auth/signup" : "/api/auth/login"}
                  method="post"
                >
                  <input
                    className="signin-field"
                    type="email"
                    name="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    defaultValue={email}
                    aria-label="Email"
                    required
                  />
                  {isConfirm ? (
                    <input
                      className="signin-field"
                      type="text"
                      name="code"
                      placeholder="Confirmation code"
                      autoComplete="one-time-code"
                      aria-label="Confirmation code"
                      required
                    />
                  ) : (
                    <>
                      <input
                        className="signin-field"
                        type="password"
                        name="password"
                        placeholder="Password"
                        autoComplete={isSignUp ? "new-password" : "current-password"}
                        aria-label="Password"
                        required
                      />
                      {isSignUp ? (
                        <input
                          className="signin-field"
                          type="password"
                          name="confirmPassword"
                          placeholder="Confirm password"
                          autoComplete="new-password"
                          aria-label="Confirm password"
                          required
                        />
                      ) : null}
                    </>
                  )}
                  {notice ? <p className="signin-notice">{notice}</p> : null}
                  {error ? <p className="signin-error">{error}</p> : null}
                  <button className="landing-button" type="submit">
                    {isConfirm ? "Confirm account" : isSignUp ? "Create account" : "Continue"}
                  </button>
                </form>
                <div className="signin-switch">
                  {isConfirm ? (
                    <>
                      <a href={`/?email=${encodeURIComponent(email)}`}>Back to sign in</a>
                      <a href={`/?mode=signup&email=${encodeURIComponent(email)}`}>Use a different email</a>
                      <form className="signin-inline-form" action="/api/auth/resend" method="post">
                        <input type="hidden" name="email" value={email} />
                        <button className="signin-inline-button" type="submit">
                          Resend code
                        </button>
                      </form>
                    </>
                  ) : isSignUp ? (
                    <>
                      <span>Already have an account?</span>
                      <a href={`/?email=${encodeURIComponent(email)}`}>Sign in</a>
                    </>
                  ) : (
                    <>
                      <span>New here?</span>
                      <a href={`/?mode=signup&email=${encodeURIComponent(email)}`}>Create an account</a>
                    </>
                  )}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  return <HomeEntry />;
}
