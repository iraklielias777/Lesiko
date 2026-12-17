export type AssistantSurface = "recall-chat" | "sales-adviser";

/** Callers that hide the Recall discovery bubble while they are open. */
export type DiscoverySuppressor = "sales-adviser" | "welcome-offer" | "cart";

export const ASSISTANT_SURFACE_STATE_EVENT =
  "lesiko:assistant-surface-state";

const activeSurfaces = new Set<AssistantSurface>();
const discoverySuppressors = new Set<DiscoverySuppressor>();

const isRecallChatOpen = () => activeSurfaces.has("recall-chat");

const dispatchDiscovery = (suppressed: boolean) => {
  // Never hide an open chat — whisperr-discovery:open steps the surface aside.
  if (suppressed && isRecallChatOpen()) return;
  window.dispatchEvent(
    new Event(
      suppressed ? "whisperr-discovery:open" : "whisperr-discovery:close",
    ),
  );
};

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

/**
 * Hide or show the Recall discovery bubble. Ref-counted: the first suppressor
 * dispatches open, and close fires only when the last one releases.
 */
export const setDiscoverySuppressed = (
  owner: DiscoverySuppressor,
  suppressed: boolean,
) => {
  const before = discoverySuppressors.size;
  if (suppressed) {
    discoverySuppressors.add(owner);
  } else {
    discoverySuppressors.delete(owner);
  }
  const after = discoverySuppressors.size;
  if (before === 0 && after > 0) {
    dispatchDiscovery(true);
  } else if (before > 0 && after === 0) {
    dispatchDiscovery(false);
  }
};

/** Always show the discovery surface so the chat panel is not invisible. */
export const revealRecallDiscovery = () => {
  dispatchDiscovery(false);
};

/** Re-hide the bubble if another suppressor is still open. */
export const restoreDiscoverySuppression = () => {
  if (discoverySuppressors.size > 0) {
    dispatchDiscovery(true);
  }
};
