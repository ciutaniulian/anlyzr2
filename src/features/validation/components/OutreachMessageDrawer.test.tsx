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

it("uses safe fallback copy without Finance Operations, undefined, or Target audience and passes defaultCampaignId on save", async () => {
  const project = mockProjects[1];
  const baseProspect = project.prospects[0];
  const sparseProspect = {
    ...baseProspect,
    industry: "",
    suggestedBuyer: "",
    contacts: [],
  };
  const onSave = vi.fn().mockResolvedValue(undefined);
  const onClose = vi.fn();

  render(
    <OutreachMessageDrawer
      isOpen
      prospect={sparseProspect}
      defaultCampaignId="camp-default-123"
      resolvedAudience="B2B RevOps leaders"
      projectName={project.name}
      hypothesisStatement={project.currentHypothesis.statement}
      onSave={onSave}
      onClose={onClose}
    />
  );

  const body = screen.getByRole("textbox", { name: "Message Body" }) as HTMLTextAreaElement;
  expect(body.value).not.toContain("Finance Operations");
  expect(body.value).not.toContain("undefined");
  expect(body.value).not.toContain("Target audience");
  expect(body.value).toContain("B2B RevOps leaders");

  await userEvent.click(screen.getByRole("button", { name: /Save/i }));
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        prospectId: sparseProspect.id,
        campaignId: "camp-default-123",
      })
    )
  );
  expect(onClose).toHaveBeenCalled();
});

it("generates an AI draft using the selected tone and populates editable subject and body", async () => {
  const project = mockProjects[1];
  const onDraftWithAi = vi.fn().mockResolvedValue({
    subject: "AI Direct Subject",
    body: "AI Direct Body",
  });
  const onSave = vi.fn().mockResolvedValue(undefined);

  render(
    <OutreachMessageDrawer
      isOpen
      prospect={project.prospects[0]}
      defaultCampaignId="camp-1"
      projectName={project.name}
      hypothesisStatement={project.currentHypothesis.statement}
      onDraftWithAi={onDraftWithAi}
      onSave={onSave}
      onClose={vi.fn()}
    />
  );

  await userEvent.selectOptions(screen.getByLabelText("AI Tone"), "direct");
  await userEvent.click(screen.getByRole("button", { name: /Generate with AI/i }));

  await waitFor(() =>
    expect(onDraftWithAi).toHaveBeenCalledWith({
      tone: "direct",
      campaignId: "camp-1",
    })
  );

  const subject = screen.getByRole("textbox", { name: "Subject Line" });
  const body = screen.getByRole("textbox", { name: "Message Body" });
  expect(subject).toHaveValue("AI Direct Subject");
  expect(body).toHaveValue("AI Direct Body");

  await userEvent.type(subject, " (edited)");
  expect(subject).toHaveValue("AI Direct Subject (edited)");
});
