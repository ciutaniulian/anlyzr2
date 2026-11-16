import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { DropdownSelect } from "../../components/ui/DropdownSelect";
import type { BusinessProject } from "../../domain/project";
import {
  buildInitialSwotEntries,
  ensureInitialSwotEntries,
  SWOT_CATEGORIES,
  swotService,
  swotMarkdown,
  type SwotApi,
  type SwotCategory,
  type SwotDraft,
  type SwotEntry,
} from "../../services/swotService";

export function SwotSection({
  project,
  service = swotService,
  canEdit = true,
  autoSeedBaseline = false,
}: {
  project: BusinessProject;
  service?: SwotApi;
  canEdit?: boolean;
  autoSeedBaseline?: boolean;
}) {
  const [entries, setEntries] = useState<SwotEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<{ entry?: SwotEntry; deleting?: boolean } | null>(null);
  const [draft, setDraft] = useState<SwotDraft>({ category: "strength", statement: "", evidenceId: null });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let current = true;
    service.list(project.id)
      .then(async (value) => {
        if (value.length === 0 && autoSeedBaseline) {
          try {
            const seeded = await ensureInitialSwotEntries(project, service);
            if (current) setEntries(seeded);
          } catch {
            if (current) setEntries(buildInitialSwotEntries(project));
          }
          return;
        }
        if (current) setEntries(value);
      })
      .catch(cause => { if (current) setError(cause instanceof Error ? cause.message : "Could not load SWOT."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, service, autoSeedBaseline]);

  async function reload() {
    setLoading(true);
    setError("");
    try { setEntries(await service.list(project.id)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load SWOT."); }
    finally { setLoading(false); }
  }

  async function save() {
    if (!editor || saving || !canEdit) return;
    setSaving(true);
    setSaveError("");
    try {
      const updated = editor.entry
        ? editor.deleting ? await service.delete(project.id, editor.entry) : await service.update(project.id, editor.entry, draft)
        : await service.create(project.id, draft);
      setEntries(updated);
      setEditor(null);
    } catch (cause) { setSaveError(cause instanceof Error ? cause.message : "Could not save SWOT. Your draft is retained."); }
    finally { setSaving(false); }
  }

  function edit(entry?: SwotEntry, deleting = false) {
    setDraft(entry ? { category: entry.category, statement: entry.statement, evidenceId: entry.evidenceId } : { category: "strength", statement: "", evidenceId: null });
    setSaveError("");
    setEditor({ entry, deleting });
  }

  async function download() {
    setError("");
    try {
      const saved = await service.list(project.id);
      const url = URL.createObjectURL(new Blob([swotMarkdown(project.name, saved)], { type: "text/markdown;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "swot.md";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not export saved SWOT."); }
  }

  return <section className="panel" aria-label="SWOT analysis">
    <header className="panel-header" style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "space-between" }}>
      <div><h2>SWOT analysis</h2><p>Record your assessment and link supporting evidence. Entries do not change your validation verdict.</p></div>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        <Button variant="secondary" disabled={loading} onClick={() => void reload()}>Reload SWOT</Button>
        <Button variant="secondary" disabled={loading || Boolean(error)} onClick={() => void download()}>Export SWOT</Button>
        {canEdit && <Button variant="primary" disabled={loading || Boolean(error)} onClick={() => edit()}>Add SWOT entry</Button>}
      </div>
    </header>
    <div className="panel-body">
      {error && <p role="alert">{error}</p>}
      {loading ? <p role="status">Loading SWOT…</p> : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "20px" }}>
        {Object.entries(SWOT_CATEGORIES).map(([category, label]) => <section key={category} aria-label={label}>
          <h3>{label}</h3>
          {!entries.some(entry => entry.category === category) && <p>No entries yet.</p>}
          {entries.filter(entry => entry.category === category).map(entry => <article key={entry.id} style={{ marginBottom: "16px", overflowWrap: "anywhere" }}>
            <p style={{ whiteSpace: "pre-wrap" }}>{entry.statement}</p>
            <p style={{ color: "var(--muted)" }}>{entry.evidenceId
              ? `Linked evidence: ${project.evidence.find(evidence => evidence.id === entry.evidenceId)?.summary ?? "Unavailable"} · ${entry.evidenceStatus ?? "unavailable"}`
              : "User assessment · No linked evidence"}</p>
            {canEdit && <div style={{ display: "flex", gap: "8px" }}>
              <Button variant="secondary" onClick={() => edit(entry)} aria-label={`Edit SWOT: ${entry.statement}`}>Edit</Button>
              <Button variant="ghost" onClick={() => edit(entry, true)} aria-label={`Delete SWOT: ${entry.statement}`}>Delete</Button>
            </div>}
          </article>)}
        </section>)}
      </div>}
    </div>
    <Modal isOpen={Boolean(editor) && canEdit} title={editor?.deleting ? "Delete SWOT entry" : editor?.entry ? "Edit SWOT entry" : "Add SWOT entry"}
      maxWidth="560px" onClose={() => { if (!saving) setEditor(null); }}>
      <form className="form-grid" onSubmit={event => { event.preventDefault(); void save(); }}>
        {editor?.deleting ? <p>Delete this assessment? Its linked evidence will be kept.</p> : <>
          <div>
            <span style={{ display: "block", marginBottom: "4px", fontSize: "12px", fontWeight: 600 }}>Category</span>
            <DropdownSelect ariaLabel="SWOT category" disabled={saving} value={draft.category}
              options={Object.entries(SWOT_CATEGORIES).map(([value, label]) => ({ value, label }))}
              onChange={value => setDraft({ ...draft, category: value as SwotCategory })} />
          </div>
          <label htmlFor="swot-assessment-statement">
            Assessment
            <textarea id="swot-assessment-statement" required maxLength={2000} rows={4} disabled={saving} value={draft.statement}
              onChange={event => setDraft({ ...draft, statement: event.target.value })} />
          </label>
          <div>
            <span style={{ display: "block", marginBottom: "4px", fontSize: "12px", fontWeight: 600 }}>Evidence</span>
            <DropdownSelect ariaLabel="Linked SWOT evidence" searchable disabled={saving} value={draft.evidenceId ?? ""}
              options={[{ value: "", label: "No linked evidence" }, ...project.evidence.map(evidence => ({ value: evidence.id, label: `${evidence.summary} · ${evidence.status}` }))]}
              onChange={value => setDraft({ ...draft, evidenceId: value || null })} />
          </div>
        </>}
        {saveError && <p role="alert">{saveError}</p>}
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <Button type="button" variant="secondary" disabled={saving} onClick={() => setEditor(null)}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving || (!editor?.deleting && !draft.statement.trim())}>
            {saving ? "Saving…" : editor?.deleting ? "Delete entry" : "Save SWOT entry"}
          </Button>
        </div>
      </form>
    </Modal>
  </section>;
}
