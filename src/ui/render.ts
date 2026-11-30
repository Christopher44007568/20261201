import type { AppState } from "../store";
import { renderShell } from "./base";
import { renderAlignView } from "./editor";
import { renderHistoryView } from "./history";
import { renderModal, type ModalState } from "./modals";
import { renderSourcesView } from "./sources";
import { renderSpeakersView } from "./speakers";

export function renderView(state: AppState): string {
  switch (state.view) {
    case "align":
      return renderAlignView(state);
    case "sources":
      return renderSourcesView(state);
    case "history":
      return renderHistoryView(state);
    case "speakers":
      return renderSpeakersView(state);
  }
}

export function renderApplication(state: AppState, modal: ModalState | null): string {
  const shell = renderShell(state, renderView(state));
  const modalMarkup = modal ? renderModal(state, modal) : "";
  return `${shell}<div id="modal-host">${modalMarkup}</div>`;
}
