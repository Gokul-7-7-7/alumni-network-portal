import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RoleSelect, type SelectOption } from "../components/RoleSelect";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  clearAuthError,
  loginWithApi,
  registerWithApi,
  setAuthError,
} from "../store/portalSlice";
import type { UserRole } from "../store/types";

const ROLE_DEFAULT_EMAILS: Record<UserRole, string> = {
  student: "student@college.edu",
  alumni: "alumni@college.edu",
  admin: "admin@college.edu",
};

const LOGIN_ROLE_OPTIONS: SelectOption<UserRole>[] = [
  { value: "student", label: "Student" },
  { value: "alumni", label: "Alumni" },
  { value: "admin", label: "Admin" },
];

const REGISTER_ROLE_OPTIONS: SelectOption<"student" | "alumni">[] = [
  { value: "student", label: "Student" },
  { value: "alumni", label: "Alumni" },
];

const INPUT_CLASS =
  "w-full h-[38px] bg-gray-50 border border-gray-200 rounded-[6px] px-3 text-[13px] font-normal leading-[18px] text-gray-600 placeholder:text-gray-600/75 outline-none transition-colors focus:bg-white focus:border-blue-600 focus:text-gray-900 focus:ring-3 focus:ring-blue-600/12";

export function LoginPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const authError = useAppSelector((state) => state.portal.authError);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [submitting, setSubmitting] = useState(false);

  const [loginEmail, setLoginEmail] = useState("student@college.edu");
  const [loginPassword, setLoginPassword] = useState("password123");
  const [loginRole, setLoginRole] = useState<UserRole>("student");

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regRole, setRegRole] = useState<"student" | "alumni">("student");
  const [regBatch, setRegBatch] = useState("");

  useEffect(() => {
    document.title = "Login — Alumni Portal";
  }, []);

  function switchMode(nextMode: "login" | "register") {
    dispatch(clearAuthError());
    setMode(nextMode);
  }

  function handleLoginRoleChange(nextRole: UserRole) {
    setLoginRole(nextRole);
    const trimmed = loginEmail.trim().toLowerCase();
    const isDemoEmail = Object.values(ROLE_DEFAULT_EMAILS).includes(trimmed) || trimmed === "";
    if (isDemoEmail) {
      setLoginEmail(ROLE_DEFAULT_EMAILS[nextRole]);
    }
  }

  async function handleLoginSubmit(event: React.FormEvent) {
    event.preventDefault();
    const cleanEmail = loginEmail.trim();
    const cleanPass = loginPassword.trim();

    if (!cleanEmail || !cleanEmail.includes("@")) {
      dispatch(setAuthError("Please enter a valid college email address."));
      return;
    }
    if (!cleanPass || cleanPass.length < 4) {
      dispatch(setAuthError("Please enter your password (at least 4 characters)."));
      return;
    }

    setSubmitting(true);
    try {
      const result = await dispatch(
        loginWithApi({ email: cleanEmail, password: cleanPass, role: loginRole })
      );
      if (loginWithApi.fulfilled.match(result)) {
        navigate(`/${result.payload.session.role}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(event: React.FormEvent) {
    event.preventDefault();
    const cleanName = regName.trim();
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanPass = regPassword.trim();

    if (!cleanName) {
      dispatch(setAuthError("Please enter your full name."));
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      dispatch(setAuthError("Please enter a valid email address."));
      return;
    }
    if (!cleanPass || cleanPass.length < 4) {
      dispatch(setAuthError("Please create a password with at least 4 characters."));
      return;
    }

    setSubmitting(true);
    try {
      const result = await dispatch(
        registerWithApi({
          name: cleanName,
          email: cleanEmail,
          password: cleanPass,
          role: regRole,
          batch: regBatch.trim(),
        })
      );
      if (registerWithApi.fulfilled.match(result)) {
        navigate(`/${result.payload.session.role}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-6 bg-gray-100">
      <section
        aria-labelledby="auth-heading"
        className="w-full max-w-[380px] bg-white border border-gray-200 rounded-[8px] p-[28px] flex flex-col gap-4"
      >
        <header className="flex flex-col gap-1">
          <h1 id="auth-heading" className="m-0 text-[20px] font-bold leading-[27px] text-gray-900">
            Alumni Portal
          </h1>
          <p className="m-0 text-[12px] font-normal leading-4 text-gray-500">
            {mode === "register" ? "Create your portal account" : "Login to your account"}
          </p>
        </header>

        {authError && (
          <div
            role="alert"
            className="text-[12px] leading-4 text-red-600 bg-red-50 border border-red-200 rounded-[6px] px-2.5 py-2"
          >
            {authError}
          </div>
        )}

        {mode === "login" ? (
          <form onSubmit={handleLoginSubmit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-[6px]">
              <label htmlFor="login-email" className="text-[12px] font-semibold leading-4 text-gray-900">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="student@college.edu"
                autoComplete="email"
                required
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-col gap-[6px]">
              <label htmlFor="login-password" className="text-[12px] font-semibold leading-4 text-gray-900">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
                className={INPUT_CLASS}
              />
            </div>

            <RoleSelect
              label="Role"
              buttonId="login-role-btn"
              value={loginRole}
              options={LOGIN_ROLE_OPTIONS}
              onChange={handleLoginRoleChange}
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-[38px] px-4 rounded-[6px] bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[12px] font-semibold leading-4 cursor-pointer transition-colors"
            >
              {submitting ? "Logging in..." : "Login"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-[6px]">
              <label htmlFor="reg-name" className="text-[12px] font-semibold leading-4 text-gray-900">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="e.g., Priya Dharshini"
                autoComplete="name"
                required
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-col gap-[6px]">
              <label htmlFor="reg-email" className="text-[12px] font-semibold leading-4 text-gray-900">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="you@college.edu"
                autoComplete="email"
                required
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-col gap-[6px]">
              <label htmlFor="reg-password" className="text-[12px] font-semibold leading-4 text-gray-900">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Create a password"
                autoComplete="new-password"
                required
                className={INPUT_CLASS}
              />
            </div>

            <RoleSelect
              label="Role"
              buttonId="reg-role-btn"
              value={regRole}
              options={REGISTER_ROLE_OPTIONS}
              onChange={setRegRole}
            />

            <div className="flex flex-col gap-[6px]">
              <label htmlFor="reg-batch" className="text-[12px] font-semibold leading-4 text-gray-900">
                Department / Batch
              </label>
              <input
                id="reg-batch"
                type="text"
                value={regBatch}
                onChange={(e) => setRegBatch(e.target.value)}
                placeholder="CSE '26 or Batch 2020"
                className={INPUT_CLASS}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-[38px] px-4 rounded-[6px] bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[12px] font-semibold leading-4 cursor-pointer transition-colors"
            >
              {submitting ? "Creating Account..." : "Create Account"}
            </button>
          </form>
        )}

        <footer className="flex items-center justify-center gap-[6px] text-[12px] leading-4 text-gray-500">
          {mode === "login" ? (
            <>
              <span>New user?</span>
              <button
                type="button"
                onClick={() => switchMode("register")}
                className="text-[12px] font-semibold leading-4 text-blue-700 hover:underline cursor-pointer"
              >
                Register
              </button>
            </>
          ) : (
            <>
              <span>Already have an account?</span>
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="text-[12px] font-semibold leading-4 text-blue-700 hover:underline cursor-pointer"
              >
                Login
              </button>
            </>
          )}
        </footer>
      </section>
    </main>
  );
}
