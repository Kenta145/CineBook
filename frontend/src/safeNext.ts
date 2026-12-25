/** Where to go after logging in. Never another website, whatever the link says. */
export function safeNext(next: string | null, fallback = "/"): string {
  return next && /^\/(?![/\\])/.test(next) ? next : fallback;
}
