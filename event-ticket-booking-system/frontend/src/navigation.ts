export function navigate(path: string): void {
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function consumeReturnDestination(): string | null {
  const destination = sessionStorage.getItem('auth_return_to');
  sessionStorage.removeItem('auth_return_to');
  if (!destination || !/^\/[a-zA-Z0-9/?#=&._-]*$/.test(destination)) return null;
  if (destination === '/login' || destination === '/register') return null;
  return destination;
}
