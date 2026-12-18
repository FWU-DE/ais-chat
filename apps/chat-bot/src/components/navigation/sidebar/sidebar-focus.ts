/**
 * Returns true when the keyboard focus got lost, e.g. because the focused toggle button was
 * removed from the DOM or the sidebar it was in became inert.
 */
export function isSidebarFocusLost() {
  const activeElement = document.activeElement;
  return (
    activeElement === null ||
    activeElement === document.body ||
    activeElement.closest('[data-slot="sidebar-container"][inert]') !== null
  );
}
