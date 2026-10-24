import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DropdownSelect } from "./DropdownSelect";

const sampleOptions = [
  { value: "proj-1", label: "DocuSeal AI", badge: "82%" },
  { value: "proj-2", label: "ContractIQ", badge: "45%" },
  { value: "proj-3", label: "LawAutomate", badge: "60%" },
];

describe("DropdownSelect", () => {
  it.each([false, true])("reaches the footer with Tab, returns with Shift+Tab, and dismisses when leaving (searchable=%s)", async (searchable) => {
    const user = userEvent.setup();
    render(<><DropdownSelect options={sampleOptions} value="proj-1" onChange={() => {}} searchable={searchable} footerAction={{ label: "Create project", onClick: () => {} }} /><button type="button">After dropdown</button></>);
    await user.click(screen.getByRole("button", { name: "Dropdown selector" }));
    const keyboardOwner = searchable ? screen.getByRole("combobox", { name: "Filter options" }) : screen.getByRole("listbox");
    expect(keyboardOwner).toHaveFocus();
    await user.tab();
    const footer = screen.getByRole("button", { name: "Create project" });
    expect(footer).toHaveFocus();
    await user.tab({ shift: true });
    expect(keyboardOwner).toHaveFocus();
    await user.tab();
    expect(footer).toHaveFocus();
    await user.tab();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("activates listbox choices with Space and the footer with its native keyboard behavior", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onFooter = vi.fn();
    render(<DropdownSelect options={sampleOptions} value="proj-1" onChange={onChange} footerAction={{ label: "Create project", onClick: onFooter }} />);
    const trigger = screen.getByRole("button", { name: "Dropdown selector" });
    await user.click(trigger);
    await user.keyboard("{ArrowDown} ");
    expect(onChange).toHaveBeenCalledWith("proj-2");
    await user.click(trigger);
    const footer = screen.getByRole("button", { name: "Create project" });
    await user.tab();
    expect(footer).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onFooter).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledOnce();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it.each([false, true])("dismisses with Escape from the reachable footer (searchable=%s)", async (searchable) => {
    const user = userEvent.setup();
    render(<DropdownSelect options={sampleOptions} value="proj-1" onChange={() => {}} searchable={searchable} footerAction={{ label: "Create project", onClick: () => {} }} />);
    const trigger = screen.getByRole("button", { name: "Dropdown selector" });
    await user.click(trigger);
    await user.tab();
    expect(screen.getByRole("button", { name: "Create project" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it.each([false, true])("closes on Tab without a footer (searchable=%s)", async (searchable) => {
    const user = userEvent.setup();
    render(<DropdownSelect options={sampleOptions} value="proj-1" onChange={() => {}} searchable={searchable} />);
    await user.click(screen.getByRole("button", { name: "Dropdown selector" }));
    await user.tab();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
  it("announces keyboard focus through the listbox and returns focus after selection", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DropdownSelect options={sampleOptions} value="proj-1" onChange={onChange} ariaLabel="Switch project" />);
    const trigger = screen.getByRole("button", { name: "Switch project" });
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    const listbox = screen.getByRole("listbox");
    const firstOption = screen.getByRole("option", { name: /DocuSeal AI/ });
    expect(listbox).toHaveFocus();
    expect(listbox).toHaveAttribute("aria-activedescendant", firstOption.id);
    expect(firstOption).toHaveAttribute("aria-selected", "true");
    expect(firstOption).toHaveAttribute("tabindex", "-1");
    await user.keyboard("{ArrowUp}");
    expect(listbox).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: /LawAutomate/ }).id);
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith("proj-2");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("focuses the search combobox, announces filtered options, and dismisses with Escape", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DropdownSelect options={sampleOptions} value="proj-1" onChange={onChange} searchable ariaLabel="Switch project" />);
    const trigger = screen.getByRole("button", { name: "Switch project" });
    await user.click(trigger);
    const search = screen.getByRole("combobox", { name: "Filter options" });
    expect(search).toHaveFocus();
    expect(search).toHaveAttribute("aria-controls", screen.getByRole("listbox").id);
    await user.type(search, "Contract");
    const match = screen.getByRole("option", { name: /ContractIQ/ });
    expect(search).toHaveAttribute("aria-activedescendant", match.id);
    expect(match).toHaveAttribute("aria-selected", "false");
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("proj-2");
    expect(trigger).toHaveFocus();
    await user.keyboard("{ArrowDown}{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("does not announce a missing option when filtering produces no results", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DropdownSelect options={sampleOptions} value="proj-1" onChange={onChange} searchable />);
    await user.click(screen.getByRole("button", { name: "Dropdown selector" }));
    const search = screen.getByRole("combobox", { name: "Filter options" });
    await user.type(search, "missing");
    expect(search).not.toHaveAttribute("aria-activedescendant");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onChange).not.toHaveBeenCalled();
    await user.tab();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
  it("renders with the selected option label", () => {
    render(
      <DropdownSelect
        options={sampleOptions}
        value="proj-1"
        onChange={() => {}}
        ariaLabel="Switch project"
      />
    );

    expect(screen.getAllByText("DocuSeal AI").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("82%").length).toBeGreaterThanOrEqual(1);
  });

  it("opens the floating VisionOS menu when clicked", () => {
    render(
      <DropdownSelect
        options={sampleOptions}
        value="proj-1"
        onChange={() => {}}
        ariaLabel="Switch project"
      />
    );

    const triggerBtn = screen.getByRole("button", { name: "Switch project" });
    fireEvent.click(triggerBtn);

    // All options should now be visible in the listbox
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /ContractIQ/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /LawAutomate/ })).toBeInTheDocument();
  });

  it("calls onChange and closes when an option is chosen", () => {
    const handleChange = vi.fn();
    render(
      <DropdownSelect
        options={sampleOptions}
        value="proj-1"
        onChange={handleChange}
        ariaLabel="Switch project"
      />
    );

    const triggerBtn = screen.getByRole("button", { name: "Switch project" });
    fireEvent.click(triggerBtn);

    const secondOption = screen.getByRole("option", { name: /ContractIQ/ });
    fireEvent.click(secondOption);

    expect(handleChange).toHaveBeenCalledWith("proj-2");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("supports keyboard navigation with Escape and ArrowDown", () => {
    const handleChange = vi.fn();
    render(
      <DropdownSelect
        options={sampleOptions}
        value="proj-1"
        onChange={handleChange}
        ariaLabel="Switch project"
      />
    );

    const triggerBtn = screen.getByRole("button", { name: "Switch project" });
    fireEvent.click(triggerBtn);

    // Opened
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    // Escape closes
    fireEvent.keyDown(triggerBtn, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
