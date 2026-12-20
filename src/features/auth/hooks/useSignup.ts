import { useState } from "react";
import { useAuth } from "./useAuth";
import {
  buildSignupPayload,
  validateSignup,
  validateSetupToken,
} from "../utils/validation";
import { clearPendingAdminToken } from "../utils/pendingAdminToken";
import { useServerStore } from "@/features/server/store/serverStore";
import { useToast } from "@/features/Toast/hooks/useToast";

import { useRouter } from "expo-router";

export interface UseSignupOptions {
  /** Prefilled setup token (post-setup admin flow); opens the token field. */
  initialSetupToken?: string | null;
  /** Server the prefilled token was issued for; submit is blocked on mismatch. */
  initialSetupTokenServerUrl?: string | null;
}

export const useSignup = (options?: UseSignupOptions) => {
  const { signup, status, error, clearError } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const isLoading = status === "loading";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  // The token field is hidden by default; a prefilled admin token opens it.
  // The bound server is captured at mount: comparing the live prop instead
  // would always pass, since it changes together with the store.
  const [tokenVisible, setTokenVisible] = useState(
    () => (options?.initialSetupToken ?? "") !== "",
  );
  const [setupToken, setSetupToken] = useState(
    () => options?.initialSetupToken ?? "",
  );
  const [boundServerUrl] = useState(
    () => options?.initialSetupTokenServerUrl ?? null,
  );

  function clearFieldError() {
    setFieldError(null);
    clearError();
  }

  function toggleTokenField() {
    clearFieldError();
    if (tokenVisible) {
      // Hiding clears: a hidden token is never submitted.
      setSetupToken("");
    }
    setTokenVisible((visible) => !visible);
  }

  async function handleSignup() {
    clearError();
    const validationError = validateSignup(name, email, password);
    if (validationError) {
      setFieldError(validationError);
      return;
    }
    if (tokenVisible) {
      // Backstop: a server change clears the pending token, but the value
      // sitting in this form must never go to a different server either.
      const liveServerUrl = useServerStore.getState().serverUrl;
      if (boundServerUrl && boundServerUrl !== liveServerUrl) {
        // The stale value is dropped but the field stays open: retrying must
        // ask for the new token, never silently submit a normal signup.
        setSetupToken("");
        setFieldError(
          "The server changed. Enter the setup token for the current server.",
        );
        return;
      }
      const tokenError = validateSetupToken(setupToken);
      if (tokenError) {
        setFieldError(tokenError);
        return;
      }
    }
    setFieldError(null);
    try {
      const message = await signup(
        buildSignupPayload({
          name,
          email,
          password,
          tokenVisible,
          setupToken,
        }),
      );
      clearPendingAdminToken();
      // The interceptor skips the signup success toast, so this is the single
      // place the server's message is shown.
      toast.success(message || "Registration successful! Please login.");
      router.push("/login");
    } catch {
      // Error is in the store; the form values are kept.
    }
  }

  const displayError = fieldError ?? error;

  return {
    name,
    setName,
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    tokenVisible,
    toggleTokenField,
    setupToken,
    setSetupToken,
    clearFieldError,
    isLoading,
    handleSignup,
    displayError,
  };
};
