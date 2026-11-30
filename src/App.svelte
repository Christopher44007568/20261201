<script lang="ts">
  import { onMount } from "svelte";
  import CompareEditor from "./components/CompareEditor.svelte";
  import DocumentLibrary from "./components/DocumentLibrary.svelte";
  import {
    loadWorkspace,
    persistWorkspace,
  } from "./lib/storage";
  import type {
    PersistedWorkspace,
    Side,
    WorkspaceUIState,
  } from "./lib/types";

  type SaveState = "saved" | "saving" | "error";

  const firstLoad = loadWorkspace();
  let workspace = $state<PersistedWorkspace>(firstLoad);
  let view = $state<"editor" | "library">(
    firstLoad.closed ? "library" : "editor",
  );
  let saveState = $state<SaveState>("saved");
  let savedAt = $state(firstLoad.savedAt);
  let saveTimer: ReturnType<typeof setTimeout> | undefined;

  function flush() {
    clearTimeout(saveTimer);
    try {
      workspace.savedAt = new Date().toISOString();
      workspace.closed = view === "library";
      persistWorkspace(workspace);
      savedAt = workspace.savedAt;
      saveState = "saved";
    } catch {
      saveState = "error";
    }
  }

  function scheduleSave() {
    saveState = "saving";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 350);
  }

  function handleUpdate(pairId: string, side: Side, text: string) {
    const index = workspace.document.paragraphs.findIndex(
      (pair) => pair.id === pairId,
    );
    if (index < 0) return;
    const pair = workspace.document.paragraphs[index];
    if (pair[side] === text) return;
    workspace.document.paragraphs[index] = { ...pair, [side]: text };
    scheduleSave();
  }

  function handleUI(ui: WorkspaceUIState, persist: boolean) {
    workspace.ui = ui;
    if (persist) scheduleSave();
  }

  function handleClose() {
    view = "library";
    workspace.closed = true;
    flush();
  }

  function handleReopen() {
    const restored = loadWorkspace();
    workspace = restored;
    workspace.closed = false;
    view = "editor";
    savedAt = workspace.savedAt;
    saveState = "saved";
    persistWorkspace(workspace);
  }

  onMount(() => {
    const onPageHide = () => flush();
    window.addEventListener("pagehide", onPageHide);
    if (!localStorage.getItem("hengwen-policy-compare:v1")) flush();
    return () => window.removeEventListener("pagehide", onPageHide);
  });
</script>

{#if view === "editor"}
  <CompareEditor
    document={workspace.document}
    initialUI={workspace.ui}
    {savedAt}
    {saveState}
    onupdate={handleUpdate}
    onui={handleUI}
    onclose={handleClose}
  />
{:else}
  <DocumentLibrary
    document={workspace.document}
    savedAt={workspace.savedAt}
    onopen={handleReopen}
  />
{/if}
