import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthView } from "./AuthView";

afterEach(() => window.history.replaceState({}, "", "/"));

describe("AuthView founder access", () => {
  it("preserves the invite route without exposing the token when switching to registration", async () => {
    const onNavigate = vi.fn();
    render(<AuthView mode="login" returnTo="/team/invite" onLogin={vi.fn()} onRegister={vi.fn()} onNavigate={onNavigate} />);

    await userEvent.click(screen.getByRole("button", { name: /Create account/i }));
    expect(onNavigate).toHaveBeenCalledWith(`/register?returnTo=${encodeURIComponent("/team/invite")}`);
    expect(onNavigate.mock.calls[0][0]).not.toContain("secret-invite");
  });
  it("registers with the backend-supported name, email, and password flow", async () => {
    const onRegister = vi.fn().mockResolvedValue(undefined);
    render(<AuthView mode="register" onLogin={vi.fn()} onRegister={onRegister} onNavigate={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/Full name/i), "Alex Founder");
    await userEvent.type(screen.getByLabelText(/Email address/i), "alex@example.com");
    await userEvent.type(screen.getByLabelText(/Password/i), "StrongPassword123!");
    await userEvent.click(screen.getByRole("button", { name: /Create account/i }));
    await waitFor(() => expect(onRegister).toHaveBeenCalledWith("Alex Founder", "alex@example.com", "StrongPassword123!"));
    expect(screen.queryByRole("button", { name: /Continue with Google/i })).not.toBeInTheDocument();
  });

  it("signs in using an actual password", async () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);
    render(<AuthView mode="login" onLogin={onLogin} onRegister={vi.fn()} onNavigate={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/Email address/i), "alex@example.com");
    await userEvent.type(screen.getByLabelText(/Password/i), "StrongPassword123!");
    await userEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));
    await waitFor(() => expect(onLogin).toHaveBeenCalledWith("alex@example.com", "StrongPassword123!"));
  });

  it("offers account recovery, including a reset token delivered by email", async () => {
    const onForgotPassword = vi.fn().mockResolvedValue({ message: "Reset link sent" });
    const onResetPassword = vi.fn().mockResolvedValue({ message: "Password updated" });
    const onNavigate = vi.fn();
    const { unmount } = render(<AuthView mode="forgot_password" onLogin={vi.fn()} onRegister={vi.fn()} onForgotPassword={onForgotPassword} onNavigate={onNavigate} />);
    await userEvent.type(screen.getByLabelText(/Email address/i), "alex@example.com");
    await userEvent.click(screen.getByRole("button", { name: /Send reset link/i }));
    await waitFor(() => expect(onForgotPassword).toHaveBeenCalledWith("alex@example.com"));
    unmount();

    window.history.replaceState({}, "", "/forgot-password?token=secure-token");
    render(<AuthView mode="forgot_password" onLogin={vi.fn()} onRegister={vi.fn()} onResetPassword={onResetPassword} onNavigate={onNavigate} />);
    await userEvent.type(screen.getByLabelText(/Password/i), "NewPassword123!");
    await userEvent.click(screen.getByRole("button", { name: /Set new password/i }));
    await waitFor(() => expect(onResetPassword).toHaveBeenCalledWith("secure-token", "NewPassword123!"));
    expect(onNavigate).toHaveBeenCalledWith("/login");
  });
});
