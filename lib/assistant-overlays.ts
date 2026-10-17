export type AssistantSurface = "recall-chat" | "sales-adviser";

export const ASSISTANT_SURFACE_STATE_EVENT =
  "lesiko:assistant-surface-state";

const activeSurfaces = new Set<AssistantSurface>();

export const setAssistantSurfaceOpen = (
  surface: AssistantSurface,
  open: boolean,
) => {
  if (open) {
    activeSurfaces.add(surface);
  } else {
    activeSurfaces.delete(surface);
  }

  window.dispatchEvent(
    new CustomEvent(ASSISTANT_SURFACE_STATE_EVENT, {
      detail: {
        active: activeSurfaces.size > 0,
        surface,
        open,
      },
    }),
  );
};

export const suppressRecallSurface = (suppressed: boolean) => {
  window.dispatchEvent(
    new Event(
      suppressed ? "whisperr-discovery:open" : "whisperr-discovery:close",
    ),
  );
};
