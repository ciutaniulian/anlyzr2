import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { mockProjects } from "../../../mocks/mockProjects";
import { OutreachMessageDrawer } from "./OutreachMessageDrawer";

it("keeps edited content open and explains a refused pending-delivery save", async () => {
  const project = mockProjects[1];
  const onClose = vi.fn();
  const onNotice = vi.fn();
  const onSave = vi.fn().mockRejectedValue(new Error("Finish or reconcile pending delivery before editing this message."));
  render(<OutreachMessageDrawer isOpen prospect={project.prospects[0]}
    message={project.outreachMessages[0]} projectName={project.name}
    hypothesisStatement={project.currentHypothesis.statement} onSave={onSave}
    onClose={onClose} onNotice={onNotice} />);
  const subject = screen.getByRole("textbox", { name: "Subject Line" });
  await userEvent.clear(subject);
  await userEvent.type(subject, "My revised subject");
  await userEvent.click(screen.getByRole("button", { name: /Save/i }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Finish or reconcile pending delivery"));
  expect(subject).toHaveValue("My revised subject");
  expect(onClose).not.toHaveBeenCalled();
  expect(onNotice).not.toHaveBeenCalled();
});
