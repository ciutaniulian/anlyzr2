import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EditIcpModal } from "./EditIcpModal";

describe("EditIcpModal", () => {
  it("keeps unknown buyer facts blank when saving a single known field", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<EditIcpModal isOpen isWorking={false} onClose={vi.fn()} onSubmit={onSubmit} />);

    expect(screen.getByRole("textbox", { name: /Company size/i })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: /Revenue/i })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: /Core pain/i })).toHaveValue("");
    await userEvent.type(screen.getByRole("textbox", { name: /Region/i }), "Bucharest");
    await userEvent.click(screen.getByRole("button", { name: /Save ICP/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      companySize: "",
      geography: "Bucharest",
      buyerRole: "",
      revenueRange: "",
      likelyPain: "",
    });
    expect(screen.queryByDisplayValue(/50-500 employees|VP of Finance|\$10M-\$150M/i)).not.toBeInTheDocument();
  });
});
